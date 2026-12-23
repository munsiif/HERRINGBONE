from decimal import Decimal, ROUND_HALF_UP
from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from ..models import (
    Order,
    Product,
    ProductReview,
    ProductReviewImage,
    ReviewHelpfulVote,
    ReviewModerationLog,
    ReviewReport,
)


ALLOWED_IMAGE_TYPES = {'image/jpeg', 'image/png', 'image/webp'}
MAX_IMAGE_SIZE = 5 * 1024 * 1024
MAX_REVIEW_IMAGES = 4


def recalculate_product_rating(product_id):
    """
    Aggregates average_rating and total review_count using ONLY approved reviews.
    Updates Product.average_rating and Product.review_count atomically.
    """
    agg = ProductReview.objects.filter(
        product_id=product_id,
        status='approved',
    ).aggregate(
        avg=Avg('rating'),
        cnt=Count('id'),
    )
    avg_val = agg.get('avg')
    cnt = agg.get('cnt') or 0
    avg_decimal = (
        Decimal(str(avg_val)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        if avg_val is not None
        else Decimal('0.00')
    )
    Product.objects.filter(pk=product_id).update(
        average_rating=avg_decimal,
        review_count=cnt,
    )
    return avg_decimal, cnt


def get_product_rating_summary(product_id):
    """Returns approved rating summary + 1-5 star breakdown in a single query."""
    agg = ProductReview.objects.filter(
        product_id=product_id,
        status='approved',
    ).aggregate(
        avg=Avg('rating'),
        total=Count('id'),
        star_5=Count('id', filter=Q(rating=5)),
        star_4=Count('id', filter=Q(rating=4)),
        star_3=Count('id', filter=Q(rating=3)),
        star_2=Count('id', filter=Q(rating=2)),
        star_1=Count('id', filter=Q(rating=1)),
    )
    avg_val = agg.get('avg')
    return {
        'average_rating': str(
            Decimal(str(avg_val)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
            if avg_val is not None
            else Decimal('0.00')
        ),
        'total_reviews': agg.get('total') or 0,
        'distribution': {
            '5': agg.get('star_5') or 0,
            '4': agg.get('star_4') or 0,
            '3': agg.get('star_3') or 0,
            '2': agg.get('star_2') or 0,
            '1': agg.get('star_1') or 0,
        },
    }


def _resolve_verified_purchase_order(user, product, order_id=None):
    """
    Validates whether `user` has an eligible delivered order containing `product`
    that has not already been reviewed. Never trusts frontend verified_purchase flags.
    """
    eligible_orders = (
        Order.objects.filter(
            user=user,
            status='delivered',
            items__product=product,
        )
        .distinct()
        .order_by('-created_at')
    )

    if order_id is not None:
        order = eligible_orders.filter(pk=order_id).first()
        if not order:
            raise ValidationError(
                'Verified purchase could not be confirmed for the specified order.'
            )
        already_reviewed = ProductReview.objects.filter(
            user=user,
            product=product,
            order=order,
        ).exclude(status='archived').exists()
        if already_reviewed:
            raise ValidationError('You have already reviewed this product for this order.')
        return order, True

    for order in eligible_orders:
        already_reviewed = ProductReview.objects.filter(
            user=user,
            product=product,
            order=order,
        ).exclude(status='archived').exists()
        if not already_reviewed:
            return order, True

    return None, False


def _validate_review_fields(rating, title, description):
    try:
        rating_int = int(rating)
    except (TypeError, ValueError):
        raise ValidationError('Rating must be a whole number between 1 and 5.')
    if rating_int < 1 or rating_int > 5:
        raise ValidationError('Rating must be between 1 and 5.')

    cleaned_title = ' '.join((title or '').strip().split())
    if len(cleaned_title) < 3 or len(cleaned_title) > 140:
        raise ValidationError('Review title must be between 3 and 140 characters.')

    cleaned_desc = (description or '').strip()
    if len(cleaned_desc) < 10 or len(cleaned_desc) > 2000:
        raise ValidationError('Review description must be between 10 and 2000 characters.')

    return rating_int, cleaned_title, cleaned_desc


def submit_review(*, user, product_id, rating, title, description, order_id=None, images=None):
    """
    Submits a new customer review in `pending` status.
    Determines `is_verified_purchase` strictly on the backend.
    Prevents duplicate reviews for the same purchase or unverified duplicate per product.
    """
    try:
        product = Product.objects.get(pk=product_id, is_deleted=False, is_published=True)
    except Product.DoesNotExist:
        raise ValidationError('Product not found or unavailable.')

    rating_int, cleaned_title, cleaned_desc = _validate_review_fields(rating, title, description)

    images = images or []
    if len(images) > MAX_REVIEW_IMAGES:
        raise ValidationError(f'You can upload at most {MAX_REVIEW_IMAGES} images per review.')
    for f in images:
        if f.content_type not in ALLOWED_IMAGE_TYPES:
            raise ValidationError(f'{f.name}: Only JPEG, PNG, and WebP images are allowed.')
        if f.size > MAX_IMAGE_SIZE:
            raise ValidationError(f'{f.name}: Maximum image size is 5MB.')

    with transaction.atomic():
        order, is_verified = _resolve_verified_purchase_order(user, product, order_id=order_id)

        if not is_verified:
            # Check if user already has a delivered order that was already reviewed
            has_delivered = Order.objects.filter(
                user=user, status='delivered', items__product=product
            ).exists()
            if has_delivered:
                raise ValidationError('You have already submitted a review for your purchase of this product.')

            # Non-verified: allow at most 1 active non-verified review per user+product
            if ProductReview.objects.filter(
                user=user, product=product, order__isnull=True
            ).exclude(status='archived').exists():
                raise ValidationError('You have already submitted a review for this product.')

        review = ProductReview.objects.create(
            user=user,
            product=product,
            order=order,
            rating=rating_int,
            title=cleaned_title,
            description=cleaned_desc,
            is_verified_purchase=is_verified,
            status='pending',
        )
        for f in images:
            ProductReviewImage.objects.create(review=review, image=f)

        ReviewModerationLog.objects.create(
            review=review,
            from_status='',
            to_status='pending',
            actor=user,
            reason='Customer review submitted',
        )
        return review


def update_customer_review(*, review_id, user, rating=None, title=None, description=None):
    """Allows a customer to edit their own review; returns it to `pending` moderation if already reviewed."""
    with transaction.atomic():
        review = ProductReview.objects.select_for_update().get(pk=review_id, user=user)
        if review.status == 'archived':
            raise ValidationError('Archived reviews cannot be edited.')

        new_rating = rating if rating is not None else review.rating
        new_title = title if title is not None else review.title
        new_desc = description if description is not None else review.description
        rating_int, cleaned_title, cleaned_desc = _validate_review_fields(
            new_rating, new_title, new_desc
        )

        old_status = review.status
        review.rating = rating_int
        review.title = cleaned_title
        review.description = cleaned_desc
        if old_status in ('approved', 'rejected', 'flagged'):
            review.status = 'pending'
        review.save(update_fields=['rating', 'title', 'description', 'status', 'updated_at'])

        if old_status != review.status:
            ReviewModerationLog.objects.create(
                review=review,
                from_status=old_status,
                to_status='pending',
                actor=user,
                reason='Customer edited review; re-queued for moderation',
            )
            recalculate_product_rating(review.product_id)

        return review


def archive_customer_review(*, review_id, user):
    """Soft-archives a customer's own review and recalculates product rating."""
    with transaction.atomic():
        review = ProductReview.objects.select_for_update().get(pk=review_id, user=user)
        if review.status == 'archived':
            return review
        old_status = review.status
        review.status = 'archived'
        review.save(update_fields=['status', 'updated_at'])
        ReviewModerationLog.objects.create(
            review=review,
            from_status=old_status,
            to_status='archived',
            actor=user,
            reason='Archived by customer',
        )
        if old_status == 'approved':
            recalculate_product_rating(review.product_id)
        return review


def moderate_review(*, review_id, new_status, actor, reason=''):
    """Admin moderation transition: approved, rejected, flagged, archived, or pending (restore)."""
    allowed = {'pending', 'approved', 'rejected', 'flagged', 'archived'}
    target = (new_status or '').strip().lower()
    if target not in allowed:
        raise ValidationError(f'Invalid moderation status "{new_status}".')

    cleaned_reason = (reason or '').strip()
    if target in ('rejected', 'flagged') and len(cleaned_reason) < 3:
        raise ValidationError(f'Please provide a reason when marking a review as {target}.')

    with transaction.atomic():
        review = ProductReview.objects.select_for_update().get(pk=review_id)
        old_status = review.status
        if old_status == target:
            raise ValidationError(f'Review is already "{review.get_status_display()}".')

        review.status = target
        review.moderation_reason = cleaned_reason
        review.moderated_by = actor
        review.moderated_at = timezone.now()
        review.save(
            update_fields=[
                'status',
                'moderation_reason',
                'moderated_by',
                'moderated_at',
                'updated_at',
            ]
        )

        ReviewModerationLog.objects.create(
            review=review,
            from_status=old_status,
            to_status=target,
            actor=actor,
            reason=cleaned_reason,
        )

        if old_status == 'approved' or target == 'approved':
            recalculate_product_rating(review.product_id)

        return review


def respond_to_review(*, review_id, actor, response_text):
    """Admin adds or edits an official brand response on a review."""
    cleaned = (response_text or '').strip()
    if len(cleaned) < 2 or len(cleaned) > 1500:
        raise ValidationError('Admin response must be between 2 and 1500 characters.')

    with transaction.atomic():
        review = ProductReview.objects.select_for_update().get(pk=review_id)
        review.admin_response = cleaned
        review.admin_response_by = actor
        review.admin_response_at = timezone.now()
        review.save(
            update_fields=[
                'admin_response',
                'admin_response_by',
                'admin_response_at',
                'updated_at',
            ]
        )
        return review


def toggle_helpful_vote(*, review_id, user):
    """Toggles a helpful vote for an approved review (1 vote per user per review)."""
    with transaction.atomic():
        review = ProductReview.objects.select_for_update().get(pk=review_id, status='approved')
        if review.user_id == user.id:
            raise ValidationError('You cannot vote on your own review.')

        existing = ReviewHelpfulVote.objects.filter(review=review, user=user).first()
        if existing:
            existing.delete()
            voted = False
        else:
            ReviewHelpfulVote.objects.create(review=review, user=user)
            voted = True

        count = ReviewHelpfulVote.objects.filter(review=review).count()
        review.helpful_count = count
        review.save(update_fields=['helpful_count', 'updated_at'])
        return {'voted': voted, 'helpful_count': count}


def report_review(*, review_id, user, reason):
    """Records a customer report against an approved review (1 report per user per review)."""
    cleaned = (reason or '').strip()
    if len(cleaned) < 5 or len(cleaned) > 255:
        raise ValidationError('Please provide a clear report reason (5–255 characters).')

    with transaction.atomic():
        review = ProductReview.objects.select_for_update().get(pk=review_id, status='approved')
        if review.user_id == user.id:
            raise ValidationError('You cannot report your own review.')

        try:
            with transaction.atomic():
                ReviewReport.objects.create(review=review, user=user, reason=cleaned)
        except IntegrityError:
            raise ValidationError('You have already reported this review.')

        count = ReviewReport.objects.filter(review=review).count()
        review.report_count = count
        review.save(update_fields=['report_count', 'updated_at'])
        return {'report_count': count}
