"""
HERRINGBONE Admin Dashboard Analytics & Aggregation Views.

Calculation & Business Rules
----------------------------
1. Customers:
   - Registered customers = User.objects.filter(is_staff=False, is_superuser=False).
   - Active customers = registered customers with is_active=True.
   - Returning customers = registered customers with >= 2 eligible (non-cancelled,
     non-pending_payment, non-failed) orders.

2. Orders & Eligibility:
   - Excluded from sales/revenue: status in ('cancelled', 'pending_payment') or
     payment_status in ('failed', 'refunded') unless explicitly noted.
   - Pending Orders (requiring fulfillment) = status == 'placed'.
   - Processing Orders = status == 'confirmed'.
   - Completed / Delivered Orders = status == 'delivered'.
   - Returned Orders = return_status != 'none' (and ReturnRequest records).

3. Revenue Definitions:
   - Gross Sales: Sum of `total_amount` for orders that entered fulfillment
     (excludes `status='pending_payment'` and `payment_status='failed'`).
   - Successful Paid Sales / Net Revenue: Sum of `total_amount` where
     `payment_status='paid'` and `status != 'cancelled'`.
   - Refunded Amount: Sum of `total_amount` where `payment_status='refunded'`.
   - Refund Pending Amount: Sum of `total_amount` where `payment_status='refund_pending'`.
   - Average Order Value (AOV): `Net Revenue / Count(Paid & Non-Cancelled Orders)`.

4. Best-Selling Products:
   - Aggregated from `OrderItem` excluding `order__status__in=['cancelled', 'pending_payment']`
     and `order__payment_status__in=['failed', 'refunded']`.

5. Inventory:
   - Product-level counts use `Product.objects.filter(is_deleted=False)`.
   - Stock alerts use active `ProductVariant` records (`product__is_deleted=False`, `is_active=True`):
     * Out of Stock: `stock_quantity == 0`
     * Low Stock: `0 < stock_quantity <= low_stock_threshold`

6. Reviews:
   - Public Average Rating is calculated strictly from `ProductReview` with `status='approved'`.
"""

from datetime import datetime, time, timedelta
from decimal import Decimal, ROUND_HALF_UP

from django.db.models import Avg, Count, F, Q, Sum
from django.db.models.functions import Coalesce, TruncDay, TruncMonth, TruncWeek, TruncYear
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from accounts.models import User
from accounts.permissions import IsAdminUser
from .models import (
    Coupon,
    CouponRedemption,
    Order,
    OrderItem,
    OrderStatusHistory,
    Product,
    ProductReview,
    ProductVariant,
    ReviewModerationLog,
    StockMovement,
)


VALID_RANGES = {
    'today',
    '7d',
    '30d',
    '90d',
    'this_month',
    'last_month',
    'this_year',
    'custom',
}

RANGE_LABELS = {
    'today': 'Today',
    '7d': 'Last 7 Days',
    '30d': 'Last 30 Days',
    '90d': 'Last 90 Days',
    'this_month': 'This Month',
    'last_month': 'Last Month',
    'this_year': 'This Year',
    'custom': 'Custom Range',
}

ELIGIBLE_SALES_Q = ~Q(status__in=['cancelled', 'pending_payment']) & ~Q(
    payment_status__in=['failed', 'refunded']
)
PAID_NET_Q = Q(payment_status='paid') & ~Q(status='cancelled')
ELIGIBLE_ITEM_Q = ~Q(order__status__in=['cancelled', 'pending_payment']) & ~Q(
    order__payment_status__in=['failed', 'refunded']
)


def _quantize_money(value):
    if value is None:
        return '0.00'
    return str(Decimal(str(value)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))


def _pct_change(current, previous):
    cur = Decimal(str(current or 0))
    prev = Decimal(str(previous or 0))
    if prev == 0:
        return None
    change = ((cur - prev) / prev) * Decimal('100')
    return float(change.quantize(Decimal('0.1'), rounding=ROUND_HALF_UP))


def _resolve_date_range(request, default_range='30d'):
    range_key = (request.query_params.get('range') or default_range).strip().lower()
    if range_key not in VALID_RANGES:
        return None, f'Invalid range "{range_key}".'

    now = timezone.localtime(timezone.now())
    today = now.date()

    if range_key == 'today':
        start_date = today
        end_date = today
    elif range_key == '7d':
        start_date = today - timedelta(days=6)
        end_date = today
    elif range_key == '30d':
        start_date = today - timedelta(days=29)
        end_date = today
    elif range_key == '90d':
        start_date = today - timedelta(days=89)
        end_date = today
    elif range_key == 'this_month':
        start_date = today.replace(day=1)
        end_date = today
    elif range_key == 'last_month':
        first_this_month = today.replace(day=1)
        end_date = first_this_month - timedelta(days=1)
        start_date = end_date.replace(day=1)
    elif range_key == 'this_year':
        start_date = today.replace(month=1, day=1)
        end_date = today
    else:  # custom
        raw_start = (request.query_params.get('start_date') or '').strip()
        raw_end = (request.query_params.get('end_date') or '').strip()
        start_date = parse_date(raw_start) if raw_start else None
        end_date = parse_date(raw_end) if raw_end else None
        if not start_date or not end_date:
            return None, 'Custom range requires valid start_date and end_date (YYYY-MM-DD).'
        if start_date > end_date:
            return None, 'start_date cannot be after end_date.'

    tz = timezone.get_current_timezone()
    start_dt = timezone.make_aware(datetime.combine(start_date, time.min), tz)
    end_dt = timezone.make_aware(datetime.combine(end_date, time.max), tz)

    span_days = (end_date - start_date).days + 1
    prev_end_date = start_date - timedelta(days=1)
    prev_start_date = prev_end_date - timedelta(days=span_days - 1)
    prev_start_dt = timezone.make_aware(datetime.combine(prev_start_date, time.min), tz)
    prev_end_dt = timezone.make_aware(datetime.combine(prev_end_date, time.max), tz)

    return {
        'range': range_key,
        'label': RANGE_LABELS.get(range_key, 'Custom Range'),
        'start_date': start_date,
        'end_date': end_date,
        'start_dt': start_dt,
        'end_dt': end_dt,
        'prev_start_date': prev_start_date,
        'prev_end_date': prev_end_date,
        'prev_start_dt': prev_start_dt,
        'prev_end_dt': prev_end_dt,
        'span_days': span_days,
    }, None


def _build_period_metrics(start_dt, end_dt):
    orders_qs = Order.objects.filter(created_at__gte=start_dt, created_at__lte=end_dt)

    agg = orders_qs.aggregate(
        total_orders=Count('id'),
        eligible_orders=Count('id', filter=ELIGIBLE_SALES_Q),
        paid_orders=Count('id', filter=PAID_NET_Q),
        pending_orders=Count('id', filter=Q(status='placed')),
        completed_orders=Count('id', filter=Q(status='delivered')),
        cancelled_orders=Count('id', filter=Q(status='cancelled')),
        gross_sales=Coalesce(
            Sum(
                'total_amount',
                filter=~Q(status='pending_payment') & ~Q(payment_status='failed'),
            ),
            Decimal('0.00'),
        ),
        net_revenue=Coalesce(Sum('total_amount', filter=PAID_NET_Q), Decimal('0.00')),
        refunded_amount=Coalesce(
            Sum('total_amount', filter=Q(payment_status='refunded')),
            Decimal('0.00'),
        ),
        refund_pending_amount=Coalesce(
            Sum('total_amount', filter=Q(payment_status='refund_pending')),
            Decimal('0.00'),
        ),
    )

    paid_count = agg['paid_orders'] or 0
    net_rev = agg['net_revenue'] or Decimal('0.00')
    aov = (net_rev / paid_count) if paid_count > 0 else Decimal('0.00')

    new_customers = User.objects.filter(
        is_staff=False,
        is_superuser=False,
        date_joined__gte=start_dt,
        date_joined__lte=end_dt,
    ).count()

    return {
        'total_orders': agg['total_orders'] or 0,
        'eligible_orders': agg['eligible_orders'] or 0,
        'paid_orders': paid_count,
        'pending_orders': agg['pending_orders'] or 0,
        'completed_orders': agg['completed_orders'] or 0,
        'cancelled_orders': agg['cancelled_orders'] or 0,
        'gross_sales': net_rev if agg['gross_sales'] is None else agg['gross_sales'],
        'net_revenue': net_rev,
        'refunded_amount': agg['refunded_amount'] or Decimal('0.00'),
        'refund_pending_amount': agg['refund_pending_amount'] or Decimal('0.00'),
        'average_order_value': aov,
        'new_customers': new_customers,
    }


def _product_image_url(product, request):
    imgs = list(product.images.all())
    if not imgs:
        return None
    primary = next((img for img in imgs if img.is_primary), imgs[0])
    if primary and primary.image:
        return request.build_absolute_uri(primary.image.url)
    return None


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_dashboard_summary(request):
    period, err = _resolve_date_range(request, default_range='30d')
    if err:
        return Response({'error': err}, status=status.HTTP_400_BAD_REQUEST)

    now = timezone.now()
    cur = _build_period_metrics(period['start_dt'], period['end_dt'])
    prev = _build_period_metrics(period['prev_start_dt'], period['prev_end_dt'])

    # All-time totals for store-wide KPIs
    all_orders_agg = Order.objects.aggregate(
        total_orders=Count('id'),
        pending_orders=Count('id', filter=Q(status='placed')),
        processing_orders=Count('id', filter=Q(status='confirmed')),
        shipped_orders=Count('id', filter=Q(status='shipped')),
        out_for_delivery_orders=Count('id', filter=Q(status='out_for_delivery')),
        delivered_orders=Count('id', filter=Q(status='delivered')),
        cancelled_orders=Count('id', filter=Q(status='cancelled')),
        pending_payment_orders=Count('id', filter=Q(status='pending_payment')),
        returned_orders=Count('id', filter=~Q(return_status='none')),
        paid_orders=Count('id', filter=PAID_NET_Q),
        net_revenue=Coalesce(Sum('total_amount', filter=PAID_NET_Q), Decimal('0.00')),
        gross_sales=Coalesce(
            Sum(
                'total_amount',
                filter=~Q(status='pending_payment') & ~Q(payment_status='failed'),
            ),
            Decimal('0.00'),
        ),
        refunded_amount=Coalesce(
            Sum('total_amount', filter=Q(payment_status='refunded')),
            Decimal('0.00'),
        ),
    )

    customers_qs = User.objects.filter(is_staff=False, is_superuser=False)
    total_customers = customers_qs.count()
    active_customers = customers_qs.filter(is_active=True).count()
    returning_customers = (
        customers_qs.annotate(
            eligible_order_count=Count('orders', filter=Q(orders__status__in=['placed', 'confirmed', 'shipped', 'out_for_delivery', 'delivered']))
        )
        .filter(eligible_order_count__gte=2)
        .count()
    )

    # Products & Inventory
    products_qs = Product.objects.filter(is_deleted=False)
    product_agg = products_qs.aggregate(
        total=Count('id'),
        active=Count('id', filter=Q(is_published=True)),
        inactive=Count('id', filter=Q(is_published=False)),
    )

    variants_qs = ProductVariant.objects.filter(
        product__is_deleted=False,
        is_active=True,
    ).select_related('product', 'product__category')

    low_stock_qs = variants_qs.filter(
        stock_quantity__gt=0,
        stock_quantity__lte=F('low_stock_threshold'),
    )
    out_of_stock_qs = variants_qs.filter(stock_quantity=0)

    low_stock_products_count = low_stock_qs.values('product_id').distinct().count()
    out_of_stock_products_count = out_of_stock_qs.values('product_id').distinct().count()

    alert_variants = (
        variants_qs.filter(
            Q(stock_quantity=0)
            | Q(stock_quantity__gt=0, stock_quantity__lte=F('low_stock_threshold'))
        )
        .order_by('stock_quantity', 'product__name')[:8]
    )
    inventory_alerts = [
        {
            'id': v.id,
            'product_id': v.product_id,
            'product_name': v.product.name,
            'category': v.product.category.name if v.product.category else 'Uncategorized',
            'sku': v.sku,
            'variant': ' / '.join(filter(None, [v.size, v.color])) or 'Standard',
            'stock_quantity': v.stock_quantity,
            'low_stock_threshold': v.low_stock_threshold,
            'severity': 'out_of_stock' if v.stock_quantity == 0 else 'low_stock',
        }
        for v in alert_variants
    ]

    # Coupons
    coupons_qs = Coupon.objects.all()
    active_coupons_count = (
        coupons_qs.filter(is_active=True, valid_from__lte=now, valid_until__gte=now)
        .filter(Q(usage_limit__isnull=True) | Q(used_count__lt=F('usage_limit')))
        .count()
    )
    redemption_agg = CouponRedemption.objects.filter(
        status__in=['applied', 'confirmed']
    ).aggregate(
        total_redemptions=Count('id'),
        total_discount=Coalesce(Sum('discount_amount'), Decimal('0.00')),
    )
    most_used_coupons_qs = (
        Coupon.objects.annotate(
            redemption_count=Count(
                'redemptions',
                filter=Q(redemptions__status__in=['applied', 'confirmed']),
            ),
            discount_total=Coalesce(
                Sum(
                    'redemptions__discount_amount',
                    filter=Q(redemptions__status__in=['applied', 'confirmed']),
                ),
                Decimal('0.00'),
            ),
        )
        .filter(redemption_count__gt=0)
        .order_by('-redemption_count', '-discount_total')[:5]
    )
    most_used_coupons = [
        {
            'id': c.id,
            'code': c.code,
            'name': c.name,
            'discount_type': c.discount_type,
            'discount_value': _quantize_money(c.discount_value),
            'redemptions': c.redemption_count,
            'total_discount': _quantize_money(c.discount_total),
            'status': c.computed_status,
        }
        for c in most_used_coupons_qs
    ]

    # Reviews
    review_agg = ProductReview.objects.aggregate(
        total=Count('id'),
        pending=Count('id', filter=Q(status='pending')),
        approved=Count('id', filter=Q(status='approved')),
        flagged=Count('id', filter=Q(status='flagged')),
        avg_rating=Avg('rating', filter=Q(status='approved')),
    )
    recent_reviews_qs = (
        ProductReview.objects.select_related('user', 'product')
        .order_by('-created_at')[:5]
    )
    recent_reviews = [
        {
            'id': r.id,
            'product_id': r.product_id,
            'product_name': r.product.name,
            'customer_name': (
                f'{r.user.first_name} {r.user.last_name}'.strip() or r.user.email
            ),
            'rating': r.rating,
            'title': r.title,
            'status': r.status,
            'is_verified_purchase': r.is_verified_purchase,
            'created_at': r.created_at.isoformat(),
        }
        for r in recent_reviews_qs
    ]

    # Recent Orders
    recent_orders_qs = (
        Order.objects.select_related('user')
        .prefetch_related('items')
        .order_by('-created_at')[:8]
    )
    recent_orders = [
        {
            'id': o.id,
            'order_number': o.order_number,
            'customer_id': o.user_id,
            'customer_name': (
                f'{o.user.first_name} {o.user.last_name}'.strip()
                or o.shipping_full_name
                or o.user.email
            ),
            'customer_email': o.user.email,
            'total_amount': _quantize_money(o.total_amount),
            'payment_method': o.payment_method,
            'payment_status': o.payment_status,
            'status': o.status,
            'item_count': sum(item.quantity for item in o.items.all()),
            'created_at': o.created_at.isoformat(),
        }
        for o in recent_orders_qs
    ]

    # Recent Customers
    recent_customers_qs = customers_qs.order_by('-date_joined')[:6]
    recent_customers = [
        {
            'id': u.id,
            'name': f'{u.first_name} {u.last_name}'.strip() or '—',
            'email': u.email,
            'is_active': u.is_active,
            'date_joined': u.date_joined.isoformat(),
        }
        for u in recent_customers_qs
    ]

    # Recent Activity (real persisted events only — zero fabricated timestamps)
    activities = []

    for o in Order.objects.select_related('user').order_by('-created_at')[:5]:
        cust_name = f'{o.user.first_name} {o.user.last_name}'.strip() or o.user.email
        activities.append({
            'id': f'order-{o.id}',
            'type': 'order_created',
            'title': 'New order placed',
            'description': f'{o.order_number} by {cust_name} (₹{_quantize_money(o.total_amount)})',
            'entity_type': 'order',
            'entity_id': o.id,
            'timestamp': o.created_at.isoformat(),
        })

    for h in OrderStatusHistory.objects.select_related('order').order_by('-created_at')[:5]:
        activities.append({
            'id': f'order-status-{h.id}',
            'type': 'order_status',
            'title': f'Order {h.to_status.replace("_", " ")}',
            'description': f'{h.order.order_number}: {h.from_status or "new"} → {h.to_status}',
            'entity_type': 'order',
            'entity_id': h.order_id,
            'timestamp': h.created_at.isoformat(),
        })

    for u in customers_qs.order_by('-date_joined')[:4]:
        name = f'{u.first_name} {u.last_name}'.strip() or u.email
        activities.append({
            'id': f'customer-{u.id}',
            'type': 'customer_registered',
            'title': 'New customer registered',
            'description': f'{name} ({u.email})',
            'entity_type': 'customer',
            'entity_id': u.id,
            'timestamp': u.date_joined.isoformat(),
        })

    for m in StockMovement.objects.select_related('variant', 'variant__product').order_by('-created_at')[:4]:
        activities.append({
            'id': f'stock-{m.id}',
            'type': 'inventory_change',
            'title': 'Inventory movement',
            'description': f'{m.variant.product.name} ({m.variant.sku}): {m.quantity_delta:+d} units',
            'entity_type': 'inventory',
            'entity_id': m.variant_id,
            'timestamp': m.created_at.isoformat(),
        })

    for r in ProductReview.objects.select_related('product', 'user').order_by('-created_at')[:4]:
        activities.append({
            'id': f'review-{r.id}',
            'type': 'review_created',
            'title': f'{r.rating}★ Review submitted',
            'description': f'{r.product.name} — {r.title}',
            'entity_type': 'review',
            'entity_id': r.id,
            'timestamp': r.created_at.isoformat(),
        })

    for ml in ReviewModerationLog.objects.select_related('review', 'review__product').order_by('-created_at')[:4]:
        activities.append({
            'id': f'review-mod-{ml.id}',
            'type': 'review_moderated',
            'title': f'Review {ml.to_status}',
            'description': f'{ml.review.product.name} (Review #{ml.review_id})',
            'entity_type': 'review',
            'entity_id': ml.review_id,
            'timestamp': ml.created_at.isoformat(),
        })

    for c in Coupon.objects.order_by('-created_at')[:3]:
        activities.append({
            'id': f'coupon-{c.id}',
            'type': 'coupon_created',
            'title': 'Coupon created',
            'description': f'{c.code} ({c.name})',
            'entity_type': 'coupon',
            'entity_id': c.id,
            'timestamp': c.created_at.isoformat(),
        })

    for p in products_qs.order_by('-created_at')[:3]:
        activities.append({
            'id': f'product-{p.id}',
            'type': 'product_created',
            'title': 'Product added',
            'description': p.name,
            'entity_type': 'product',
            'entity_id': p.id,
            'timestamp': p.created_at.isoformat(),
        })

    activities.sort(key=lambda item: item['timestamp'], reverse=True)

    avg_rating_val = review_agg.get('avg_rating')
    all_time_paid_count = all_orders_agg['paid_orders'] or 0
    all_time_net_rev = all_orders_agg['net_revenue'] or Decimal('0.00')
    all_time_aov = (
        all_time_net_rev / all_time_paid_count
        if all_time_paid_count > 0
        else Decimal('0.00')
    )

    return Response({
        'currency': 'INR',
        'currency_symbol': '₹',
        'period': {
            'range': period['range'],
            'label': period['label'],
            'start_date': period['start_date'].isoformat(),
            'end_date': period['end_date'].isoformat(),
            'prev_start_date': period['prev_start_date'].isoformat(),
            'prev_end_date': period['prev_end_date'].isoformat(),
        },
        'kpis': {
            # Period-scoped primary metrics
            'period_net_revenue': _quantize_money(cur['net_revenue']),
            'period_gross_sales': _quantize_money(cur['gross_sales']),
            'period_refunded_amount': _quantize_money(cur['refunded_amount']),
            'period_orders': cur['total_orders'],
            'period_average_order_value': _quantize_money(cur['average_order_value']),
            'period_new_customers': cur['new_customers'],
            # Store-wide snapshot metrics
            'total_revenue': _quantize_money(all_time_net_rev),
            'gross_sales': _quantize_money(all_orders_agg['gross_sales']),
            'refunded_amount': _quantize_money(all_orders_agg['refunded_amount']),
            'average_order_value': _quantize_money(all_time_aov),
            'total_orders': all_orders_agg['total_orders'] or 0,
            'pending_orders': all_orders_agg['pending_orders'] or 0,
            'completed_orders': all_orders_agg['delivered_orders'] or 0,
            'cancelled_orders': all_orders_agg['cancelled_orders'] or 0,
            'total_customers': total_customers,
            'active_customers': active_customers,
            'returning_customers': returning_customers,
            'total_products': product_agg['total'] or 0,
            'active_products': product_agg['active'] or 0,
            'inactive_products': product_agg['inactive'] or 0,
            'low_stock_products': low_stock_products_count,
            'out_of_stock_products': out_of_stock_products_count,
            'low_stock_skus': low_stock_qs.count(),
            'out_of_stock_skus': out_of_stock_qs.count(),
            'pending_reviews': review_agg['pending'] or 0,
        },
        'comparisons': {
            'revenue_pct': _pct_change(cur['net_revenue'], prev['net_revenue']),
            'orders_pct': _pct_change(cur['total_orders'], prev['total_orders']),
            'aov_pct': _pct_change(cur['average_order_value'], prev['average_order_value']),
            'new_customers_pct': _pct_change(cur['new_customers'], prev['new_customers']),
        },
        'order_status_distribution': [
            {'key': 'placed', 'label': 'Pending', 'count': all_orders_agg['pending_orders'] or 0},
            {'key': 'confirmed', 'label': 'Processing', 'count': all_orders_agg['processing_orders'] or 0},
            {'key': 'shipped', 'label': 'Shipped', 'count': all_orders_agg['shipped_orders'] or 0},
            {'key': 'out_for_delivery', 'label': 'Out for Delivery', 'count': all_orders_agg['out_for_delivery_orders'] or 0},
            {'key': 'delivered', 'label': 'Delivered', 'count': all_orders_agg['delivered_orders'] or 0},
            {'key': 'cancelled', 'label': 'Cancelled', 'count': all_orders_agg['cancelled_orders'] or 0},
            {'key': 'returned', 'label': 'Returned', 'count': all_orders_agg['returned_orders'] or 0},
        ],
        'inventory_alerts': inventory_alerts,
        'coupon_overview': {
            'total_coupons': coupons_qs.count(),
            'active_coupons': active_coupons_count,
            'total_redemptions': redemption_agg['total_redemptions'] or 0,
            'total_discount_given': _quantize_money(redemption_agg['total_discount']),
            'most_used_coupons': most_used_coupons,
        },
        'review_overview': {
            'total_reviews': review_agg['total'] or 0,
            'pending_reviews': review_agg['pending'] or 0,
            'approved_reviews': review_agg['approved'] or 0,
            'flagged_reviews': review_agg['flagged'] or 0,
            'average_rating': str(
                Decimal(str(avg_rating_val)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
                if avg_rating_val is not None
                else Decimal('0.00')
            ),
            'recent_reviews': recent_reviews,
        },
        'recent_orders': recent_orders,
        'recent_customers': recent_customers,
        'recent_activity': activities[:12],
    })


def _generate_bucket_keys(start_date, end_date, granularity):
    buckets = []
    if granularity == 'daily':
        cur = start_date
        while cur <= end_date:
            buckets.append((cur, cur.strftime('%d %b')))
            cur += timedelta(days=1)
    elif granularity == 'weekly':
        cur = start_date - timedelta(days=start_date.weekday())
        while cur <= end_date:
            buckets.append((cur, f'Wk {cur.strftime("%d %b")}'))
            cur += timedelta(days=7)
    elif granularity == 'monthly':
        cur = start_date.replace(day=1)
        while cur <= end_date:
            buckets.append((cur, cur.strftime('%b %Y')))
            if cur.month == 12:
                cur = cur.replace(year=cur.year + 1, month=1)
            else:
                cur = cur.replace(month=cur.month + 1)
    else:  # yearly
        cur_year = start_date.year
        while cur_year <= end_date.year:
            d = datetime(cur_year, 1, 1).date()
            buckets.append((d, str(cur_year)))
            cur_year += 1
    return buckets


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_dashboard_revenue_analytics(request):
    granularity = (request.query_params.get('granularity') or 'daily').strip().lower()
    if granularity not in {'daily', 'weekly', 'monthly', 'yearly'}:
        return Response(
            {'error': 'granularity must be one of: daily, weekly, monthly, yearly.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    period, err = _resolve_date_range(request, default_range='30d')
    if err:
        return Response({'error': err}, status=status.HTTP_400_BAD_REQUEST)

    trunc_fn = {
        'daily': TruncDay,
        'weekly': TruncWeek,
        'monthly': TruncMonth,
        'yearly': TruncYear,
    }[granularity]

    orders_qs = Order.objects.filter(
        created_at__gte=period['start_dt'],
        created_at__lte=period['end_dt'],
    )

    rows = (
        orders_qs.annotate(bucket=trunc_fn('created_at'))
        .values('bucket')
        .annotate(
            net_revenue=Coalesce(Sum('total_amount', filter=PAID_NET_Q), Decimal('0.00')),
            gross_sales=Coalesce(
                Sum(
                    'total_amount',
                    filter=~Q(status='pending_payment') & ~Q(payment_status='failed'),
                ),
                Decimal('0.00'),
            ),
            refunded_amount=Coalesce(
                Sum('total_amount', filter=Q(payment_status='refunded')),
                Decimal('0.00'),
            ),
            orders=Count('id', filter=ELIGIBLE_SALES_Q),
        )
        .order_by('bucket')
    )

    tz = timezone.get_current_timezone()
    row_map = {}
    for row in rows:
        b = row['bucket']
        if timezone.is_aware(b):
            b = timezone.localtime(b, tz)
        row_map[b.date()] = row

    series = []
    for bucket_date, label in _generate_bucket_keys(
        period['start_date'], period['end_date'], granularity
    ):
        matched = row_map.get(bucket_date)
        series.append({
            'date': bucket_date.isoformat(),
            'label': label,
            'net_revenue': float(matched['net_revenue']) if matched else 0.0,
            'gross_sales': float(matched['gross_sales']) if matched else 0.0,
            'refunded_amount': float(matched['refunded_amount']) if matched else 0.0,
            'orders': matched['orders'] if matched else 0,
        })

    cur_totals = _build_period_metrics(period['start_dt'], period['end_dt'])
    prev_totals = _build_period_metrics(period['prev_start_dt'], period['prev_end_dt'])

    return Response({
        'granularity': granularity,
        'period': {
            'range': period['range'],
            'label': period['label'],
            'start_date': period['start_date'].isoformat(),
            'end_date': period['end_date'].isoformat(),
        },
        'totals': {
            'net_revenue': _quantize_money(cur_totals['net_revenue']),
            'gross_sales': _quantize_money(cur_totals['gross_sales']),
            'refunded_amount': _quantize_money(cur_totals['refunded_amount']),
            'orders': cur_totals['eligible_orders'],
        },
        'previous_totals': {
            'net_revenue': _quantize_money(prev_totals['net_revenue']),
            'gross_sales': _quantize_money(prev_totals['gross_sales']),
            'orders': prev_totals['eligible_orders'],
        },
        'comparison': {
            'net_revenue_pct': _pct_change(cur_totals['net_revenue'], prev_totals['net_revenue']),
            'gross_sales_pct': _pct_change(cur_totals['gross_sales'], prev_totals['gross_sales']),
            'orders_pct': _pct_change(cur_totals['eligible_orders'], prev_totals['eligible_orders']),
        },
        'series': series,
    })


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_dashboard_top_products(request):
    range_key = (request.query_params.get('range') or '30d').strip().lower()
    if range_key not in {'7d', '30d', '90d', 'this_year'}:
        range_key = '30d'

    try:
        limit = max(1, min(int(request.query_params.get('limit', 5)), 20))
    except (TypeError, ValueError):
        limit = 5

    now = timezone.localtime(timezone.now())
    today = now.date()
    if range_key == '7d':
        start_date = today - timedelta(days=6)
    elif range_key == '90d':
        start_date = today - timedelta(days=89)
    elif range_key == 'this_year':
        start_date = today.replace(month=1, day=1)
    else:
        start_date = today - timedelta(days=29)

    tz = timezone.get_current_timezone()
    start_dt = timezone.make_aware(datetime.combine(start_date, time.min), tz)
    end_dt = timezone.make_aware(datetime.combine(today, time.max), tz)

    aggregated = list(
        OrderItem.objects.filter(
            ELIGIBLE_ITEM_Q,
            order__created_at__gte=start_dt,
            order__created_at__lte=end_dt,
        )
        .values('product_id')
        .annotate(
            units_sold=Coalesce(Sum('quantity'), 0),
            revenue=Coalesce(Sum('line_total'), Decimal('0.00')),
        )
        .order_by('-units_sold', '-revenue')[:limit]
    )

    product_ids = [row['product_id'] for row in aggregated]
    products_map = {
        p.id: p
        for p in Product.objects.filter(id__in=product_ids)
        .select_related('category')
        .prefetch_related('images')
    }

    results = []
    for idx, row in enumerate(aggregated, start=1):
        product = products_map.get(row['product_id'])
        if not product:
            continue
        results.append({
            'rank': idx,
            'product_id': product.id,
            'name': product.name,
            'category': product.category.name if product.category else 'Uncategorized',
            'image': _product_image_url(product, request),
            'units_sold': row['units_sold'],
            'revenue': _quantize_money(row['revenue']),
        })

    return Response({
        'range': range_key,
        'results': results,
    })


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_dashboard_customer_analytics(request):
    period, err = _resolve_date_range(request, default_range='30d')
    if err:
        return Response({'error': err}, status=status.HTTP_400_BAD_REQUEST)

    search = (request.query_params.get('search') or '').strip()

    customers_qs = User.objects.filter(is_staff=False, is_superuser=False)
    total_customers = customers_qs.count()
    active_customers = customers_qs.filter(is_active=True).count()
    new_customers = customers_qs.filter(
        date_joined__gte=period['start_dt'],
        date_joined__lte=period['end_dt'],
    ).count()
    returning_customers = (
        customers_qs.annotate(
            eligible_order_count=Count(
                'orders',
                filter=Q(
                    orders__status__in=[
                        'placed',
                        'confirmed',
                        'shipped',
                        'out_for_delivery',
                        'delivered',
                    ]
                ),
            )
        )
        .filter(eligible_order_count__gte=2)
        .count()
    )

    use_monthly = period['span_days'] > 95
    trunc_fn = TruncMonth if use_monthly else TruncDay
    granularity = 'monthly' if use_monthly else 'daily'

    trend_rows = (
        customers_qs.filter(
            date_joined__gte=period['start_dt'],
            date_joined__lte=period['end_dt'],
        )
        .annotate(bucket=trunc_fn('date_joined'))
        .values('bucket')
        .annotate(registrations=Count('id'))
        .order_by('bucket')
    )

    tz = timezone.get_current_timezone()
    row_map = {}
    for row in trend_rows:
        b = row['bucket']
        if timezone.is_aware(b):
            b = timezone.localtime(b, tz)
        row_map[b.date()] = row['registrations']

    trend = []
    for bucket_date, label in _generate_bucket_keys(
        period['start_date'], period['end_date'], granularity
    ):
        trend.append({
            'date': bucket_date.isoformat(),
            'label': label,
            'registrations': row_map.get(bucket_date, 0),
        })

    recent_qs = customers_qs
    if search:
        recent_qs = recent_qs.filter(
            Q(first_name__icontains=search)
            | Q(last_name__icontains=search)
            | Q(email__icontains=search)
        )

    recent_customers = [
        {
            'id': u.id,
            'name': f'{u.first_name} {u.last_name}'.strip() or '—',
            'email': u.email,
            'is_active': u.is_active,
            'date_joined': u.date_joined.isoformat(),
        }
        for u in recent_qs.order_by('-date_joined')[:8]
    ]

    return Response({
        'summary': {
            'total_customers': total_customers,
            'active_customers': active_customers,
            'new_customers': new_customers,
            'returning_customers': returning_customers,
        },
        'trend': trend,
        'recent_customers': recent_customers,
    })


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_dashboard_orders(request):
    search = (request.query_params.get('search') or '').strip()
    status_filter = (request.query_params.get('status') or 'all').strip().lower()
    sort_key = (request.query_params.get('sort') or 'newest').strip().lower()

    try:
        limit = max(1, min(int(request.query_params.get('limit', 8)), 25))
    except (TypeError, ValueError):
        limit = 8

    orders = Order.objects.select_related('user').prefetch_related('items')

    if search:
        clean_num = search.upper().replace('HB-', '').lstrip('#')
        digits_only = ''.join(ch for ch in clean_num.split('-')[-1] if ch.isdigit())
        q = (
            Q(user__email__icontains=search)
            | Q(user__first_name__icontains=search)
            | Q(user__last_name__icontains=search)
            | Q(shipping_full_name__icontains=search)
        )
        if digits_only:
            q |= Q(id=int(digits_only))
        orders = orders.filter(q)

    if status_filter and status_filter != 'all':
        if status_filter == 'returned':
            orders = orders.filter(~Q(return_status='none'))
        else:
            orders = orders.filter(status=status_filter)

    order_by = {
        'newest': '-created_at',
        'oldest': 'created_at',
        'amount_desc': '-total_amount',
        'amount_asc': 'total_amount',
    }.get(sort_key, '-created_at')

    orders = orders.order_by(order_by)[:limit]

    results = [
        {
            'id': o.id,
            'order_number': o.order_number,
            'customer_id': o.user_id,
            'customer_name': (
                f'{o.user.first_name} {o.user.last_name}'.strip()
                or o.shipping_full_name
                or o.user.email
            ),
            'customer_email': o.user.email,
            'total_amount': _quantize_money(o.total_amount),
            'payment_method': o.payment_method,
            'payment_status': o.payment_status,
            'status': o.status,
            'item_count': sum(item.quantity for item in o.items.all()),
            'created_at': o.created_at.isoformat(),
        }
        for o in orders
    ]

    return Response({'results': results})
