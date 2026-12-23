from datetime import datetime, time
from decimal import Decimal, ROUND_HALF_UP
from django.db.models import Avg, Count, Q
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from accounts.permissions import IsAdminUser
from .models import ProductReview
from .serializers_admin import AdminReviewDetailSerializer, AdminReviewListSerializer
from .services import review_service
from .views_admin import CatalogPagination

REVIEW_SORT_MAP = {
    'newest': '-created_at',
    'oldest': 'created_at',
    'rating_desc': '-rating',
    'rating_asc': 'rating',
    'reports_desc': '-report_count',
}


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_review_list(request):
    search = (request.query_params.get('search') or '').strip()
    status_filter = (request.query_params.get('status') or 'all').strip().lower()
    rating_filter = (request.query_params.get('rating') or '').strip()
    verified_filter = (request.query_params.get('verified') or 'all').strip().lower()
    date_from = (request.query_params.get('date_from') or '').strip()
    date_to = (request.query_params.get('date_to') or '').strip()
    sort_key = (request.query_params.get('sort') or 'newest').strip()

    agg = ProductReview.objects.aggregate(
        total=Count('id'),
        pending=Count('id', filter=Q(status='pending')),
        approved=Count('id', filter=Q(status='approved')),
        rejected=Count('id', filter=Q(status='rejected')),
        flagged=Count('id', filter=Q(status='flagged')),
        verified=Count('id', filter=Q(is_verified_purchase=True)),
        avg_rating=Avg('rating', filter=Q(status='approved')),
        star_5=Count('id', filter=Q(status='approved', rating=5)),
        star_4=Count('id', filter=Q(status='approved', rating=4)),
        star_3=Count('id', filter=Q(status='approved', rating=3)),
        star_2=Count('id', filter=Q(status='approved', rating=2)),
        star_1=Count('id', filter=Q(status='approved', rating=1)),
    )
    avg_val = agg.get('avg_rating')
    summary = {
        'total_reviews': agg.get('total') or 0,
        'pending_reviews': agg.get('pending') or 0,
        'approved_reviews': agg.get('approved') or 0,
        'rejected_reviews': agg.get('rejected') or 0,
        'flagged_reviews': agg.get('flagged') or 0,
        'verified_reviews': agg.get('verified') or 0,
        'average_rating': str(
            Decimal(str(avg_val)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
            if avg_val is not None
            else Decimal('0.00')
        ),
        'distribution': {
            '5': agg.get('star_5') or 0,
            '4': agg.get('star_4') or 0,
            '3': agg.get('star_3') or 0,
            '2': agg.get('star_2') or 0,
            '1': agg.get('star_1') or 0,
        },
    }

    reviews = ProductReview.objects.select_related('user', 'product').prefetch_related('images')

    if status_filter and status_filter != 'all':
        reviews = reviews.filter(status=status_filter)

    if rating_filter and rating_filter.isdigit():
        reviews = reviews.filter(rating=int(rating_filter))

    if verified_filter == 'true':
        reviews = reviews.filter(is_verified_purchase=True)
    elif verified_filter == 'false':
        reviews = reviews.filter(is_verified_purchase=False)

    if date_from:
        parsed_from = parse_date(date_from)
        if parsed_from:
            reviews = reviews.filter(
                created_at__gte=timezone.make_aware(datetime.combine(parsed_from, time.min))
            )

    if date_to:
        parsed_to = parse_date(date_to)
        if parsed_to:
            reviews = reviews.filter(
                created_at__lte=timezone.make_aware(datetime.combine(parsed_to, time.max))
            )

    if search:
        reviews = reviews.filter(
            Q(user__email__icontains=search)
            | Q(user__first_name__icontains=search)
            | Q(user__last_name__icontains=search)
            | Q(product__name__icontains=search)
            | Q(title__icontains=search)
            | Q(description__icontains=search)
        )

    reviews = reviews.order_by(REVIEW_SORT_MAP.get(sort_key, '-created_at'))

    paginator = CatalogPagination()
    page = paginator.paginate_queryset(reviews, request)
    serializer = AdminReviewListSerializer(page, many=True, context={'request': request})
    resp = paginator.get_paginated_response(serializer.data)
    resp.data['summary'] = summary
    return resp


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_review_detail(request, review_id):
    try:
        review = (
            ProductReview.objects.select_related(
                'user', 'product', 'moderated_by', 'admin_response_by'
            )
            .prefetch_related(
                'images',
                'product__images',
                'moderation_logs__actor',
                'reports__user',
            )
            .get(pk=review_id)
        )
    except ProductReview.DoesNotExist:
        return Response({'error': 'Review not found.'}, status=status.HTTP_404_NOT_FOUND)

    return Response(AdminReviewDetailSerializer(review, context={'request': request}).data)


@api_view(['PATCH'])
@permission_classes([IsAdminUser])
def admin_review_moderate(request, review_id):
    new_status = request.data.get('status')
    reason = request.data.get('reason', '')

    try:
        review = review_service.moderate_review(
            review_id=review_id,
            new_status=new_status,
            actor=request.user,
            reason=reason,
        )
    except ProductReview.DoesNotExist:
        return Response({'error': 'Review not found.'}, status=status.HTTP_404_NOT_FOUND)
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

    review = (
        ProductReview.objects.select_related('user', 'product', 'moderated_by', 'admin_response_by')
        .prefetch_related('images', 'product__images', 'moderation_logs__actor', 'reports__user')
        .get(pk=review.pk)
    )
    return Response({
        'message': f'Review marked as {review.get_status_display()}.',
        'review': AdminReviewDetailSerializer(review, context={'request': request}).data,
    })


@api_view(['POST'])
@permission_classes([IsAdminUser])
def admin_review_respond(request, review_id):
    response_text = request.data.get('admin_response', '')
    try:
        review = review_service.respond_to_review(
            review_id=review_id,
            actor=request.user,
            response_text=response_text,
        )
    except ProductReview.DoesNotExist:
        return Response({'error': 'Review not found.'}, status=status.HTTP_404_NOT_FOUND)
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

    review = (
        ProductReview.objects.select_related('user', 'product', 'moderated_by', 'admin_response_by')
        .prefetch_related('images', 'product__images', 'moderation_logs__actor', 'reports__user')
        .get(pk=review.pk)
    )
    return Response({
        'message': 'Admin response saved.',
        'review': AdminReviewDetailSerializer(review, context={'request': request}).data,
    })
