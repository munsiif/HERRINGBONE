from rest_framework import serializers, status
from rest_framework.decorators import api_view, parser_classes, permission_classes, throttle_classes
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from accounts.permissions import IsCustomerUser
from .models import Product, ProductReview, ReviewHelpfulVote
from .serializers_admin import ReviewImageSerializer
from .services import review_service


class ReviewPagination(PageNumberPagination):
    page_size = 6
    page_size_query_param = 'page_size'
    max_page_size = 24


class ReviewSubmitThrottle(ScopedRateThrottle):
    scope = 'review'


class PublicReviewSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()
    images = ReviewImageSerializer(many=True, read_only=True)
    user_has_voted = serializers.SerializerMethodField()

    class Meta:
        model = ProductReview
        fields = [
            'id',
            'author_name',
            'rating',
            'title',
            'description',
            'is_verified_purchase',
            'helpful_count',
            'user_has_voted',
            'admin_response',
            'admin_response_at',
            'images',
            'created_at',
        ]

    def get_author_name(self, obj):
        first = (obj.user.first_name or '').strip()
        last = (obj.user.last_name or '').strip()
        if first and last:
            return f'{first} {last[0]}.'
        return first or 'Verified Patron'

    def get_user_has_voted(self, obj):
        voted_ids = self.context.get('voted_review_ids') or set()
        return obj.id in voted_ids


class CustomerOwnReviewSerializer(PublicReviewSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_slug = serializers.CharField(source='product.slug', read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)

    class Meta(PublicReviewSerializer.Meta):
        fields = PublicReviewSerializer.Meta.fields + [
            'product_id',
            'product_name',
            'product_slug',
            'status',
            'status_label',
            'updated_at',
        ]


PUBLIC_SORT_MAP = {
    'newest': '-created_at',
    'highest': '-rating',
    'lowest': 'rating',
    'helpful': '-helpful_count',
}


@api_view(['GET'])
@permission_classes([AllowAny])
def public_product_reviews(request, slug):
    try:
        product = Product.objects.get(slug=slug, is_deleted=False, is_published=True)
    except Product.DoesNotExist:
        return Response({'error': 'Product not found.'}, status=status.HTTP_404_NOT_FOUND)

    sort_key = (request.query_params.get('sort') or 'newest').strip()
    rating_filter = request.query_params.get('rating')

    reviews = (
        ProductReview.objects.filter(product=product, status='approved')
        .select_related('user')
        .prefetch_related('images')
    )
    if rating_filter and rating_filter.isdigit():
        reviews = reviews.filter(rating=int(rating_filter))

    reviews = reviews.order_by(PUBLIC_SORT_MAP.get(sort_key, '-created_at'), '-created_at')

    paginator = ReviewPagination()
    page = paginator.paginate_queryset(reviews, request)

    voted_ids = set()
    if request.user and request.user.is_authenticated and page:
        voted_ids = set(
            ReviewHelpfulVote.objects.filter(
                user=request.user, review_id__in=[r.id for r in page]
            ).values_list('review_id', flat=True)
        )

    serializer = PublicReviewSerializer(
        page, many=True, context={'request': request, 'voted_review_ids': voted_ids}
    )
    resp = paginator.get_paginated_response(serializer.data)
    resp.data['summary'] = review_service.get_product_rating_summary(product.id)
    return resp


@api_view(['GET', 'POST'])
@permission_classes([IsCustomerUser])
@parser_classes([MultiPartParser, FormParser, JSONParser])
@throttle_classes([ReviewSubmitThrottle])
def customer_reviews(request):
    if request.method == 'GET':
        reviews = (
            ProductReview.objects.filter(user=request.user)
            .exclude(status='archived')
            .select_related('product', 'user')
            .prefetch_related('images')
            .order_by('-created_at')
        )
        return Response(
            CustomerOwnReviewSerializer(reviews, many=True, context={'request': request}).data
        )

    product_id = request.data.get('product_id')
    order_id = request.data.get('order_id') or None
    images = request.FILES.getlist('images') if hasattr(request, 'FILES') else []

    try:
        review = review_service.submit_review(
            user=request.user,
            product_id=product_id,
            rating=request.data.get('rating'),
            title=request.data.get('title', ''),
            description=request.data.get('description', ''),
            order_id=order_id,
            images=images,
        )
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

    return Response(
        {
            'message': 'Thank you. Your review has been submitted and is pending moderation.',
            'review': CustomerOwnReviewSerializer(review, context={'request': request}).data,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(['PATCH', 'DELETE'])
@permission_classes([IsCustomerUser])
def customer_review_detail(request, review_id):
    if request.method == 'DELETE':
        try:
            review_service.archive_customer_review(review_id=review_id, user=request.user)
        except ProductReview.DoesNotExist:
            return Response({'error': 'Review not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response({'message': 'Review removed.'})

    try:
        review = review_service.update_customer_review(
            review_id=review_id,
            user=request.user,
            rating=request.data.get('rating'),
            title=request.data.get('title'),
            description=request.data.get('description'),
        )
    except ProductReview.DoesNotExist:
        return Response({'error': 'Review not found.'}, status=status.HTTP_404_NOT_FOUND)
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

    return Response({
        'message': 'Review updated and queued for moderation.',
        'review': CustomerOwnReviewSerializer(review, context={'request': request}).data,
    })


@api_view(['POST'])
@permission_classes([IsCustomerUser])
def review_toggle_helpful(request, review_id):
    try:
        result = review_service.toggle_helpful_vote(review_id=review_id, user=request.user)
    except ProductReview.DoesNotExist:
        return Response({'error': 'Review not found.'}, status=status.HTTP_404_NOT_FOUND)
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)
    return Response(result)


@api_view(['POST'])
@permission_classes([IsCustomerUser])
def review_report(request, review_id):
    try:
        result = review_service.report_review(
            review_id=review_id,
            user=request.user,
            reason=request.data.get('reason', ''),
        )
    except ProductReview.DoesNotExist:
        return Response({'error': 'Review not found.'}, status=status.HTTP_404_NOT_FOUND)
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)
    return Response({'message': 'Review reported for moderation.', **result})
