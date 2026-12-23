from datetime import timedelta
from django.db.models import F, Q, Sum
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from accounts.permissions import IsAdminUser
from .models import Coupon, CouponRedemption
from .serializers_admin import AdminCouponRedemptionSerializer, AdminCouponSerializer
from .views_admin import CatalogPagination

COUPON_SORT_MAP = {
    'newest': '-created_at',
    'oldest': 'created_at',
    'expiry_asc': 'valid_until',
    'expiry_desc': '-valid_until',
}


@api_view(['GET', 'POST'])
@permission_classes([IsAdminUser])
def admin_coupon_list_create(request):
    if request.method == 'GET':
        now = timezone.now()
        search = (request.query_params.get('search') or '').strip()
        status_filter = (request.query_params.get('status') or 'all').strip().lower()
        discount_type = (request.query_params.get('discount_type') or 'all').strip().lower()
        expiry_filter = (request.query_params.get('expiry') or 'all').strip().lower()
        sort_key = (request.query_params.get('sort') or 'newest').strip()

        base_qs = Coupon.objects.all()
        redemption_agg = CouponRedemption.objects.filter(
            status__in=['applied', 'confirmed']
        ).aggregate(
            total_redemptions=Sum('order__id') * 0,  # placeholder replaced below
            total_discount=Sum('discount_amount'),
        )
        total_redemptions_count = CouponRedemption.objects.filter(
            status__in=['applied', 'confirmed']
        ).count()

        summary = {
            'total_coupons': base_qs.count(),
            'active_coupons': base_qs.filter(
                is_active=True, valid_from__lte=now, valid_until__gte=now
            ).filter(Q(usage_limit__isnull=True) | Q(used_count__lt=F('usage_limit'))).count(),
            'scheduled_coupons': base_qs.filter(is_active=True, valid_from__gt=now).count(),
            'expired_coupons': base_qs.filter(is_active=True, valid_until__lt=now).count(),
            'disabled_coupons': base_qs.filter(is_active=False).count(),
            'total_redemptions': total_redemptions_count,
            'total_discount_given': str(redemption_agg.get('total_discount') or '0.00'),
        }

        coupons = base_qs.prefetch_related(
            'eligible_products',
            'eligible_categories',
            'excluded_products',
            'excluded_categories',
        )

        if search:
            coupons = coupons.filter(Q(code__icontains=search) | Q(name__icontains=search))

        if status_filter == 'active':
            coupons = coupons.filter(
                is_active=True, valid_from__lte=now, valid_until__gte=now
            ).filter(Q(usage_limit__isnull=True) | Q(used_count__lt=F('usage_limit')))
        elif status_filter == 'scheduled':
            coupons = coupons.filter(is_active=True, valid_from__gt=now)
        elif status_filter == 'expired':
            coupons = coupons.filter(is_active=True, valid_until__lt=now)
        elif status_filter == 'disabled':
            coupons = coupons.filter(is_active=False)
        elif status_filter == 'exhausted':
            coupons = coupons.filter(
                is_active=True, usage_limit__isnull=False, used_count__gte=F('usage_limit')
            )

        if discount_type and discount_type != 'all':
            coupons = coupons.filter(discount_type=discount_type)

        if expiry_filter == 'expiring_soon':
            coupons = coupons.filter(
                valid_until__gte=now, valid_until__lte=now + timedelta(days=7)
            )
        elif expiry_filter == 'expired':
            coupons = coupons.filter(valid_until__lt=now)

        coupons = coupons.order_by(COUPON_SORT_MAP.get(sort_key, '-created_at'))

        paginator = CatalogPagination()
        page = paginator.paginate_queryset(coupons, request)
        serializer = AdminCouponSerializer(page, many=True)
        resp = paginator.get_paginated_response(serializer.data)
        resp.data['summary'] = summary
        return resp

    serializer = AdminCouponSerializer(data=request.data)
    if serializer.is_valid():
        coupon = serializer.save()
        return Response(
            {'message': 'Coupon created.', 'coupon': AdminCouponSerializer(coupon).data},
            status=status.HTTP_201_CREATED,
        )
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET', 'PUT', 'PATCH', 'DELETE'])
@permission_classes([IsAdminUser])
def admin_coupon_detail(request, coupon_id):
    try:
        coupon = Coupon.objects.prefetch_related(
            'eligible_products',
            'eligible_categories',
            'excluded_products',
            'excluded_categories',
        ).get(pk=coupon_id)
    except Coupon.DoesNotExist:
        return Response({'error': 'Coupon not found.'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'GET':
        data = AdminCouponSerializer(coupon).data
        redemptions_qs = CouponRedemption.objects.filter(coupon=coupon)
        data['analytics'] = {
            'total_redemptions': redemptions_qs.filter(status__in=['applied', 'confirmed']).count(),
            'released_redemptions': redemptions_qs.filter(status='released').count(),
            'total_discount_given': str(
                redemptions_qs.filter(status__in=['applied', 'confirmed'])
                .aggregate(total=Sum('discount_amount'))
                .get('total')
                or '0.00'
            ),
        }
        return Response(data)

    if request.method in ('PUT', 'PATCH'):
        serializer = AdminCouponSerializer(coupon, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response({'message': 'Coupon updated.', 'coupon': serializer.data})
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    if CouponRedemption.objects.filter(coupon=coupon).exists():
        return Response(
            {
                'error': 'Cannot delete a coupon with redemption history. Disable it instead to preserve financial audit records.'
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    coupon.delete()
    return Response({'message': 'Coupon deleted.'})


@api_view(['POST'])
@permission_classes([IsAdminUser])
def admin_coupon_toggle(request, coupon_id):
    try:
        coupon = Coupon.objects.get(pk=coupon_id)
    except Coupon.DoesNotExist:
        return Response({'error': 'Coupon not found.'}, status=status.HTTP_404_NOT_FOUND)

    coupon.is_active = not coupon.is_active
    coupon.save(update_fields=['is_active', 'updated_at'])
    return Response({
        'message': f'Coupon "{coupon.code}" {"enabled" if coupon.is_active else "disabled"}.',
        'coupon': AdminCouponSerializer(coupon).data,
    })


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_coupon_redemptions(request, coupon_id):
    try:
        coupon = Coupon.objects.get(pk=coupon_id)
    except Coupon.DoesNotExist:
        return Response({'error': 'Coupon not found.'}, status=status.HTTP_404_NOT_FOUND)

    status_filter = (request.query_params.get('status') or 'all').strip().lower()
    qs = CouponRedemption.objects.filter(coupon=coupon).select_related('user', 'order')
    if status_filter and status_filter != 'all':
        qs = qs.filter(status=status_filter)

    paginator = CatalogPagination()
    page = paginator.paginate_queryset(qs, request)
    return paginator.get_paginated_response(AdminCouponRedemptionSerializer(page, many=True).data)
