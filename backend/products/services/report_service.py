"""
HERRINGBONE Admin Reports & Analytics Service.

Centralized, database-level aggregation service using Django ORM and Decimal-safe
financial calculations. Reuses existing order/payment/return status definitions
and business rules from `views_admin_dashboard.py`.
"""

from datetime import datetime, time, timedelta
from decimal import Decimal, ROUND_HALF_UP

from django.core.paginator import Paginator
from django.db.models import (
    Avg,
    Case,
    Count,
    DecimalField,
    ExpressionWrapper,
    F,
    Max,
    Q,
    Sum,
    Value,
    When,
)
from django.db.models.functions import Coalesce, TruncDay, TruncMonth, TruncWeek, TruncYear
from django.utils import timezone
from django.utils.dateparse import parse_date

from accounts.models import User
from products.models import (
    Category,
    Coupon,
    CouponRedemption,
    Order,
    OrderItem,
    Product,
    ProductReview,
    ProductVariant,
    ReturnRequest,
    StockMovement,
)

# ---------------------------------------------------------------------------
# Constants & Canonical Business Rules (aligned with views_admin_dashboard.py)
# ---------------------------------------------------------------------------

VALID_RANGES = {
    'today',
    'yesterday',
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
    'yesterday': 'Yesterday',
    '7d': 'Last 7 Days',
    '30d': 'Last 30 Days',
    '90d': 'Last 90 Days',
    'this_month': 'This Month',
    'last_month': 'Last Month',
    'this_year': 'This Year',
    'custom': 'Custom Range',
}

VALID_GRANULARITIES = {'daily', 'weekly', 'monthly', 'yearly'}
VALID_ORDER_STATUSES = {key for key, _ in Order.STATUS_CHOICES}
VALID_PAYMENT_METHODS = {key for key, _ in Order.PAYMENT_METHOD_CHOICES}
VALID_PAYMENT_STATUSES = {key for key, _ in Order.PAYMENT_STATUS_CHOICES}

# Orders that entered fulfillment and are not failed or refunded
ELIGIBLE_SALES_Q = ~Q(status__in=['cancelled', 'pending_payment']) & ~Q(
    payment_status__in=['failed', 'refunded']
)
# Recognized net revenue: paid and not cancelled
PAID_NET_Q = Q(payment_status='paid') & ~Q(status='cancelled')
# Gross order value before cancellation/refund adjustments
GROSS_ORDER_Q = ~Q(status='pending_payment') & ~Q(payment_status='failed')
# OrderItem counterparts
ELIGIBLE_ITEM_Q = ~Q(order__status__in=['cancelled', 'pending_payment']) & ~Q(
    order__payment_status__in=['failed', 'refunded']
)
PAID_ITEM_Q = Q(order__payment_status='paid') & ~Q(order__status='cancelled')

DECIMAL_ZERO = Decimal('0.00')
MONEY_FIELD = DecimalField(max_digits=14, decimal_places=2)

# Effective product price expression (uses discount_price only if lower than price)
EFFECTIVE_PRICE_EXPR = Case(
    When(
        product__discount_price__isnull=False,
        product__discount_price__lt=F('product__price'),
        then=F('product__discount_price'),
    ),
    default=F('product__price'),
    output_field=MONEY_FIELD,
)


def quantize_money(value):
    if value is None:
        return '0.00'
    return str(Decimal(str(value)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))


def to_decimal(value):
    if value is None:
        return DECIMAL_ZERO
    return Decimal(str(value)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)


def pct_change(current, previous):
    cur = Decimal(str(current or 0))
    prev = Decimal(str(previous or 0))
    if prev == 0:
        return None
    change = ((cur - prev) / prev) * Decimal('100')
    return float(change.quantize(Decimal('0.1'), rounding=ROUND_HALF_UP))


def parse_positive_int(value, default, min_val=1, max_val=10000):
    if value is None or str(value).strip() == '':
        return default, None
    try:
        num = int(value)
    except (TypeError, ValueError):
        return None, f'Expected an integer value, got "{value}".'
    if num < min_val or num > max_val:
        return None, f'Value must be between {min_val} and {max_val}.'
    return num, None


def parse_optional_int(value, field_name):
    if value is None or str(value).strip() == '':
        return None, None
    try:
        num = int(value)
    except (TypeError, ValueError):
        return None, f'Invalid {field_name} "{value}".'
    if num <= 0:
        return None, f'{field_name} must be a positive integer.'
    return num, None


def parse_decimal_param(value, default, field_name, min_val=Decimal('0.00')):
    if value is None or str(value).strip() == '':
        return default, None
    try:
        dec = Decimal(str(value))
    except Exception:
        return None, f'Invalid {field_name} "{value}".'
    if dec < min_val:
        return None, f'{field_name} must be at least {min_val}.'
    return dec, None


# ---------------------------------------------------------------------------
# Date Range & Filter Resolution
# ---------------------------------------------------------------------------

def resolve_date_range(params, default_range='30d'):
    range_key = (params.get('range') or default_range).strip().lower()
    if range_key not in VALID_RANGES:
        return None, f'Invalid range "{range_key}". Allowed: {", ".join(sorted(VALID_RANGES))}.'

    now = timezone.localtime(timezone.now())
    today = now.date()

    if range_key == 'today':
        start_date = end_date = today
    elif range_key == 'yesterday':
        start_date = end_date = today - timedelta(days=1)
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
        raw_start = (params.get('start_date') or '').strip()
        raw_end = (params.get('end_date') or '').strip()
        start_date = parse_date(raw_start) if raw_start else None
        end_date = parse_date(raw_end) if raw_end else None
        if not start_date or not end_date:
            return None, 'Custom range requires valid start_date and end_date (YYYY-MM-DD).'
        if start_date > end_date:
            return None, 'start_date cannot be after end_date.'
        if (end_date - start_date).days > 1826:
            return None, 'Custom date range cannot exceed 5 years.'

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


def serialize_period(period):
    return {
        'range': period['range'],
        'label': period['label'],
        'start_date': period['start_date'].isoformat(),
        'end_date': period['end_date'].isoformat(),
        'prev_start_date': period['prev_start_date'].isoformat(),
        'prev_end_date': period['prev_end_date'].isoformat(),
        'span_days': period['span_days'],
    }


def resolve_common_filters(params):
    filters = {}

    category_id, err = parse_optional_int(params.get('category_id'), 'category_id')
    if err:
        return None, err
    if category_id:
        filters['category_id'] = category_id

    product_id, err = parse_optional_int(params.get('product_id'), 'product_id')
    if err:
        return None, err
    if product_id:
        filters['product_id'] = product_id

    customer_id, err = parse_optional_int(params.get('customer_id'), 'customer_id')
    if err:
        return None, err
    if customer_id:
        filters['customer_id'] = customer_id

    coupon_id, err = parse_optional_int(params.get('coupon_id'), 'coupon_id')
    if err:
        return None, err
    if coupon_id:
        filters['coupon_id'] = coupon_id

    order_status = (params.get('status') or '').strip().lower()
    if order_status:
        if order_status not in VALID_ORDER_STATUSES:
            return None, f'Invalid order status "{order_status}".'
        filters['status'] = order_status

    payment_method = (params.get('payment_method') or '').strip().lower()
    if payment_method:
        if payment_method not in VALID_PAYMENT_METHODS:
            return None, f'Invalid payment_method "{payment_method}".'
        filters['payment_method'] = payment_method

    payment_status = (params.get('payment_status') or '').strip().lower()
    if payment_status:
        if payment_status not in VALID_PAYMENT_STATUSES:
            return None, f'Invalid payment_status "{payment_status}".'
        filters['payment_status'] = payment_status

    search = (params.get('search') or '').strip()
    if search:
        filters['search'] = search[:120]

    return filters, None


def apply_order_filters(qs, filters):
    if 'status' in filters:
        qs = qs.filter(status=filters['status'])
    if 'payment_method' in filters:
        qs = qs.filter(payment_method=filters['payment_method'])
    if 'payment_status' in filters:
        qs = qs.filter(payment_status=filters['payment_status'])
    if 'customer_id' in filters:
        qs = qs.filter(user_id=filters['customer_id'])
    if 'coupon_id' in filters:
        qs = qs.filter(coupon_redemptions__coupon_id=filters['coupon_id'])
    if 'product_id' in filters:
        qs = qs.filter(items__product_id=filters['product_id'])
    if 'category_id' in filters:
        qs = qs.filter(items__product__category_id=filters['category_id'])
    if any(k in filters for k in ('coupon_id', 'product_id', 'category_id')):
        qs = qs.distinct()
    return qs


def apply_order_item_filters(qs, filters):
    if 'status' in filters:
        qs = qs.filter(order__status=filters['status'])
    if 'payment_method' in filters:
        qs = qs.filter(order__payment_method=filters['payment_method'])
    if 'payment_status' in filters:
        qs = qs.filter(order__payment_status=filters['payment_status'])
    if 'customer_id' in filters:
        qs = qs.filter(order__user_id=filters['customer_id'])
    if 'coupon_id' in filters:
        qs = qs.filter(order__coupon_redemptions__coupon_id=filters['coupon_id']).distinct()
    if 'product_id' in filters:
        qs = qs.filter(product_id=filters['product_id'])
    if 'category_id' in filters:
        qs = qs.filter(product__category_id=filters['category_id'])
    return qs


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
            buckets.append((datetime(cur_year, 1, 1).date(), str(cur_year)))
            cur_year += 1
    return buckets


def _product_image_url(product, request=None):
    if product is None:
        return None
    imgs = list(product.images.all())
    if not imgs:
        return None
    primary = next((img for img in imgs if img.is_primary), imgs[0])
    if primary and primary.image:
        return request.build_absolute_uri(primary.image.url) if request else primary.image.url
    return None


def _paginate_list_or_qs(items, params, default_size=15, max_size=100):
    page_num, _ = parse_positive_int(params.get('page'), 1, 1, 10000)
    page_size, _ = parse_positive_int(params.get('page_size'), default_size, 1, max_size)
    paginator = Paginator(items, page_size)
    page_obj = paginator.get_page(page_num)
    return list(page_obj.object_list), {
        'page': page_obj.number,
        'page_size': page_size,
        'total_items': paginator.count,
        'total_pages': paginator.num_pages,
        'has_next': page_obj.has_next(),
        'has_previous': page_obj.has_previous(),
    }


def _safe_customer_name(user, fallback=''):
    full = f'{user.first_name} {user.last_name}'.strip()
    return full or fallback or user.email


# ---------------------------------------------------------------------------
# Filter Metadata Endpoint
# ---------------------------------------------------------------------------

def get_filter_options():
    categories = list(
        Category.objects.filter(is_deleted=False)
        .order_by('display_order', 'name')
        .values('id', 'name')
    )
    products = list(
        Product.objects.filter(is_deleted=False)
        .order_by('name')
        .values('id', 'name', 'category_id')[:300]
    )
    coupons = list(
        Coupon.objects.order_by('-created_at')
        .values('id', 'code', 'name')[:200]
    )
    return {
        'categories': categories,
        'products': products,
        'coupons': coupons,
        'order_statuses': [{'value': k, 'label': v} for k, v in Order.STATUS_CHOICES],
        'payment_methods': [{'value': k, 'label': v} for k, v in Order.PAYMENT_METHOD_CHOICES],
        'payment_statuses': [{'value': k, 'label': v} for k, v in Order.PAYMENT_STATUS_CHOICES],
        'date_ranges': [{'value': k, 'label': RANGE_LABELS[k]} for k in [
            'today', 'yesterday', '7d', '30d', '90d', 'this_month', 'last_month', 'this_year', 'custom'
        ]],
    }


# ---------------------------------------------------------------------------
# 1. Overview Report
# ---------------------------------------------------------------------------

def _period_overview_snapshot(start_dt, end_dt, filters):
    orders_qs = apply_order_filters(
        Order.objects.filter(created_at__gte=start_dt, created_at__lte=end_dt),
        filters,
    )
    agg = orders_qs.aggregate(
        total_orders=Count('id'),
        eligible_orders=Count('id', filter=ELIGIBLE_SALES_Q),
        paid_orders=Count('id', filter=PAID_NET_Q),
        pending_orders=Count('id', filter=Q(status='placed')),
        cancelled_orders=Count('id', filter=Q(status='cancelled')),
        returned_orders=Count('id', filter=~Q(return_status='none')),
        gross_sales=Coalesce(Sum('total_amount', filter=GROSS_ORDER_Q), DECIMAL_ZERO),
        net_revenue=Coalesce(Sum('total_amount', filter=PAID_NET_Q), DECIMAL_ZERO),
        total_discounts=Coalesce(Sum('discount_amount', filter=ELIGIBLE_SALES_Q), DECIMAL_ZERO),
        total_refunds=Coalesce(Sum('total_amount', filter=Q(payment_status='refunded')), DECIMAL_ZERO),
    )

    items_qs = apply_order_item_filters(
        OrderItem.objects.filter(
            ELIGIBLE_ITEM_Q,
            order__created_at__gte=start_dt,
            order__created_at__lte=end_dt,
        ),
        filters,
    )
    units_sold = items_qs.aggregate(total=Coalesce(Sum('quantity'), 0))['total'] or 0

    new_customers = User.objects.filter(
        is_staff=False,
        is_superuser=False,
        date_joined__gte=start_dt,
        date_joined__lte=end_dt,
    ).count()

    paid_orders = agg['paid_orders'] or 0
    net_revenue = agg['net_revenue'] or DECIMAL_ZERO
    aov = (net_revenue / paid_orders) if paid_orders > 0 else DECIMAL_ZERO

    return {
        'total_revenue': agg['gross_sales'] or DECIMAL_ZERO,
        'net_revenue': net_revenue,
        'total_orders': agg['total_orders'] or 0,
        'eligible_orders': agg['eligible_orders'] or 0,
        'paid_orders': paid_orders,
        'total_customers': new_customers,
        'products_sold': units_sold,
        'aov': aov,
        'total_discounts': agg['total_discounts'] or DECIMAL_ZERO,
        'total_refunds': agg['total_refunds'] or DECIMAL_ZERO,
        'pending_orders': agg['pending_orders'] or 0,
        'cancelled_orders': agg['cancelled_orders'] or 0,
        'returned_orders': agg['returned_orders'] or 0,
    }


def build_overview_report(period, filters):
    cur = _period_overview_snapshot(period['start_dt'], period['end_dt'], filters)
    prev = _period_overview_snapshot(period['prev_start_dt'], period['prev_end_dt'], filters)

    total_registered_customers = User.objects.filter(
        is_staff=False, is_superuser=False
    ).count()

    def _card(key, label, value, prev_value, is_money=False, note=None, invert_trend=False):
        return {
            'key': key,
            'label': label,
            'value': quantize_money(value) if is_money else value,
            'previous_value': quantize_money(prev_value) if is_money else prev_value,
            'pct_change': pct_change(value, prev_value),
            'is_money': is_money,
            'invert_trend': invert_trend,
            'note': note,
        }

    # Trend sparkline inside overview (daily or monthly if > 120 days)
    granularity = 'monthly' if period['span_days'] > 120 else ('weekly' if period['span_days'] > 45 else 'daily')
    sales_series = _build_time_series(period, filters, granularity)

    return {
        'currency': 'INR',
        'currency_symbol': '₹',
        'period': serialize_period(period),
        'total_registered_customers': total_registered_customers,
        'metrics': [
            _card('total_revenue', 'Total Revenue (Gross)', cur['total_revenue'], prev['total_revenue'], is_money=True, note='Excludes pending payment & failed orders'),
            _card('net_revenue', 'Net Revenue', cur['net_revenue'], prev['net_revenue'], is_money=True, note='Paid, non-cancelled orders'),
            _card('total_orders', 'Total Orders', cur['total_orders'], prev['total_orders']),
            _card('total_customers', 'New Customers', cur['total_customers'], prev['total_customers'], note=f'{total_registered_customers} registered total'),
            _card('products_sold', 'Products Sold', cur['products_sold'], prev['products_sold'], note='Units from eligible orders'),
            _card('aov', 'Average Order Value', cur['aov'], prev['aov'], is_money=True, note='Net revenue ÷ paid orders'),
            _card('total_discounts', 'Total Discounts', cur['total_discounts'], prev['total_discounts'], is_money=True, invert_trend=True),
            _card('total_refunds', 'Total Refunds', cur['total_refunds'], prev['total_refunds'], is_money=True, invert_trend=True),
            _card('pending_orders', 'Pending Orders', cur['pending_orders'], prev['pending_orders'], invert_trend=True),
            _card('cancelled_orders', 'Cancelled Orders', cur['cancelled_orders'], prev['cancelled_orders'], invert_trend=True),
            _card('returned_orders', 'Returned Orders', cur['returned_orders'], prev['returned_orders'], invert_trend=True),
        ],
        'trend_granularity': granularity,
        'trend_series': sales_series,
        'accounting_rules': {
            'gross_revenue': 'Sum of order total_amount excluding pending_payment and failed payment orders.',
            'net_revenue': 'Sum of order total_amount where payment_status = paid and status != cancelled.',
            'refunds': 'Sum of order total_amount where payment_status = refunded (not double-counted with returns).',
            'discounts': 'Sum of order discount_amount for eligible non-cancelled orders.',
        },
    }


# ---------------------------------------------------------------------------
# 2. Sales Report
# ---------------------------------------------------------------------------

def _build_time_series(period, filters, granularity):
    trunc_fn = {
        'daily': TruncDay,
        'weekly': TruncWeek,
        'monthly': TruncMonth,
        'yearly': TruncYear,
    }[granularity]

    qs = apply_order_filters(
        Order.objects.filter(
            created_at__gte=period['start_dt'],
            created_at__lte=period['end_dt'],
        ),
        filters,
    )
    rows = (
        qs.annotate(bucket=trunc_fn('created_at'))
        .values('bucket')
        .annotate(
            gross_sales=Coalesce(Sum('total_amount', filter=GROSS_ORDER_Q), DECIMAL_ZERO),
            net_sales=Coalesce(Sum('total_amount', filter=PAID_NET_Q), DECIMAL_ZERO),
            discounts=Coalesce(Sum('discount_amount', filter=ELIGIBLE_SALES_Q), DECIMAL_ZERO),
            refunds=Coalesce(Sum('total_amount', filter=Q(payment_status='refunded')), DECIMAL_ZERO),
            orders=Count('id', filter=ELIGIBLE_SALES_Q),
            paid_orders=Count('id', filter=PAID_NET_Q),
        )
        .order_by('bucket')
    )

    tz = timezone.get_current_timezone()
    row_map = {}
    for row in rows:
        b = row['bucket']
        if b is None:
            continue
        if timezone.is_aware(b):
            b = timezone.localtime(b, tz)
        row_map[b.date()] = row

    series = []
    for bucket_date, label in _generate_bucket_keys(
        period['start_date'], period['end_date'], granularity
    ):
        matched = row_map.get(bucket_date)
        net = matched['net_sales'] if matched else DECIMAL_ZERO
        paid_ord = matched['paid_orders'] if matched else 0
        series.append({
            'date': bucket_date.isoformat(),
            'label': label,
            'gross_sales': float(to_decimal(matched['gross_sales'])) if matched else 0.0,
            'net_sales': float(to_decimal(net)),
            'discounts': float(to_decimal(matched['discounts'])) if matched else 0.0,
            'refunds': float(to_decimal(matched['refunds'])) if matched else 0.0,
            'orders': matched['orders'] if matched else 0,
            'paid_orders': paid_ord,
            'aov': float(to_decimal(net / paid_ord)) if paid_ord > 0 else 0.0,
        })
    return series


def _sales_totals(start_dt, end_dt, filters):
    qs = apply_order_filters(
        Order.objects.filter(created_at__gte=start_dt, created_at__lte=end_dt),
        filters,
    )
    agg = qs.aggregate(
        gross_sales=Coalesce(Sum('total_amount', filter=GROSS_ORDER_Q), DECIMAL_ZERO),
        net_sales=Coalesce(Sum('total_amount', filter=PAID_NET_Q), DECIMAL_ZERO),
        discounts=Coalesce(Sum('discount_amount', filter=ELIGIBLE_SALES_Q), DECIMAL_ZERO),
        refunds=Coalesce(Sum('total_amount', filter=Q(payment_status='refunded')), DECIMAL_ZERO),
        successful_orders=Count('id', filter=PAID_NET_Q),
        eligible_orders=Count('id', filter=ELIGIBLE_SALES_Q),
        total_orders=Count('id'),
    )
    paid_count = agg['successful_orders'] or 0
    net_sales = agg['net_sales'] or DECIMAL_ZERO
    aov = (net_sales / paid_count) if paid_count > 0 else DECIMAL_ZERO
    return {
        'gross_sales': agg['gross_sales'] or DECIMAL_ZERO,
        'net_sales': net_sales,
        'discounts': agg['discounts'] or DECIMAL_ZERO,
        'refunds': agg['refunds'] or DECIMAL_ZERO,
        'successful_orders': paid_count,
        'eligible_orders': agg['eligible_orders'] or 0,
        'total_orders': agg['total_orders'] or 0,
        'aov': aov,
    }


def build_sales_report(period, filters, params):
    granularity = (params.get('granularity') or 'daily').strip().lower()
    if granularity not in VALID_GRANULARITIES:
        return None, f'Invalid granularity "{granularity}". Allowed: daily, weekly, monthly, yearly.'

    cur = _sales_totals(period['start_dt'], period['end_dt'], filters)
    prev = _sales_totals(period['prev_start_dt'], period['prev_end_dt'], filters)
    series = _build_time_series(period, filters, granularity)

    # Monthly distribution for current year
    year_start = period['end_date'].replace(month=1, day=1)
    tz = timezone.get_current_timezone()
    yr_start_dt = timezone.make_aware(datetime.combine(year_start, time.min), tz)
    yr_end_dt = timezone.make_aware(datetime.combine(period['end_date'], time.max), tz)
    yr_period = {'start_date': year_start, 'end_date': period['end_date'], 'start_dt': yr_start_dt, 'end_dt': yr_end_dt}
    monthly_distribution = _build_time_series(yr_period, filters, 'monthly')

    return {
        'period': serialize_period(period),
        'granularity': granularity,
        'summary': {
            'total_sales_revenue': quantize_money(cur['net_sales']),
            'gross_sales': quantize_money(cur['gross_sales']),
            'net_sales': quantize_money(cur['net_sales']),
            'discounts': quantize_money(cur['discounts']),
            'refunds': quantize_money(cur['refunds']),
            'successful_orders': cur['successful_orders'],
            'eligible_orders': cur['eligible_orders'],
            'total_orders': cur['total_orders'],
            'average_order_value': quantize_money(cur['aov']),
            'growth_pct': pct_change(cur['net_sales'], prev['net_sales']),
            'gross_growth_pct': pct_change(cur['gross_sales'], prev['gross_sales']),
            'orders_growth_pct': pct_change(cur['eligible_orders'], prev['eligible_orders']),
            'aov_growth_pct': pct_change(cur['aov'], prev['aov']),
        },
        'previous_summary': {
            'net_sales': quantize_money(prev['net_sales']),
            'gross_sales': quantize_money(prev['gross_sales']),
            'eligible_orders': prev['eligible_orders'],
            'average_order_value': quantize_money(prev['aov']),
        },
        'series': series,
        'monthly_distribution': monthly_distribution,
    }, None


# ---------------------------------------------------------------------------
# 3. Product Performance Report
# ---------------------------------------------------------------------------

def build_products_report(period, filters, params, request=None):
    performance_filter = (params.get('performance') or 'all').strip().lower()
    sort_by = (params.get('sort') or 'revenue').strip().lower()

    # Current period aggregated by product
    cur_items_qs = apply_order_item_filters(
        OrderItem.objects.filter(
            ELIGIBLE_ITEM_Q,
            order__created_at__gte=period['start_dt'],
            order__created_at__lte=period['end_dt'],
        ),
        filters,
    )
    cur_rows = {
        r['product_id']: r
        for r in cur_items_qs.values('product_id').annotate(
            units_sold=Coalesce(Sum('quantity'), 0),
            revenue=Coalesce(Sum('line_total'), DECIMAL_ZERO),
            order_count=Count('order_id', distinct=True),
        )
    }

    # Previous period aggregated by product (for declining sales detection)
    prev_items_qs = apply_order_item_filters(
        OrderItem.objects.filter(
            ELIGIBLE_ITEM_Q,
            order__created_at__gte=period['prev_start_dt'],
            order__created_at__lte=period['prev_end_dt'],
        ),
        filters,
    )
    prev_rows = {
        r['product_id']: r
        for r in prev_items_qs.values('product_id').annotate(
            units_sold=Coalesce(Sum('quantity'), 0),
            revenue=Coalesce(Sum('line_total'), DECIMAL_ZERO),
        )
    }

    # Load matching active (non-deleted) catalog products (prefetch images & category)
    products_qs = Product.objects.filter(is_deleted=False).select_related('category').prefetch_related('images')
    if 'category_id' in filters:
        products_qs = products_qs.filter(category_id=filters['category_id'])
    if 'product_id' in filters:
        products_qs = products_qs.filter(id=filters['product_id'])
    if 'search' in filters:
        products_qs = products_qs.filter(
            Q(name__icontains=filters['search']) | Q(category__name__icontains=filters['search'])
        )

    all_product_rows = []
    for prod in products_qs:
        cur = cur_rows.get(prod.id)
        prev = prev_rows.get(prod.id)
        units = cur['units_sold'] if cur else 0
        rev = cur['revenue'] if cur else DECIMAL_ZERO
        prev_units = prev['units_sold'] if prev else 0
        prev_rev = prev['revenue'] if prev else DECIMAL_ZERO
        avg_price = (rev / units) if units > 0 else prod.get_effective_price()
        is_declining = prev_units > 0 and units < prev_units

        row = {
            'product_id': prod.id,
            'name': prod.name,
            'slug': prod.slug,
            'image': _product_image_url(prod, request),
            'category': prod.category.name if prod.category else 'Uncategorized',
            'category_id': prod.category_id,
            'units_sold': units,
            'previous_units_sold': prev_units,
            'revenue': quantize_money(rev),
            'revenue_num': float(to_decimal(rev)),
            'previous_revenue': quantize_money(prev_rev),
            'avg_selling_price': quantize_money(avg_price),
            'units_pct_change': pct_change(units, prev_units),
            'revenue_pct_change': pct_change(rev, prev_rev),
            'order_count': cur['order_count'] if cur else 0,
            'is_declining': is_declining,
            'has_sales': units > 0,
            'is_published': prod.is_published,
        }
        all_product_rows.append(row)

    # Category performance aggregation directly from DB
    cat_agg = list(
        cur_items_qs.values('product__category_id', 'product__category__name')
        .annotate(
            units_sold=Coalesce(Sum('quantity'), 0),
            revenue=Coalesce(Sum('line_total'), DECIMAL_ZERO),
            product_count=Count('product_id', distinct=True),
        )
        .order_by('-revenue', '-units_sold')
    )
    categories_performance = [
        {
            'category_id': c['product__category_id'],
            'category_name': c['product__category__name'] or 'Uncategorized',
            'units_sold': c['units_sold'],
            'revenue': quantize_money(c['revenue']),
            'revenue_num': float(to_decimal(c['revenue'])),
            'product_count': c['product_count'],
        }
        for c in cat_agg
    ]

    # Summary lists
    with_sales = [r for r in all_product_rows if r['units_sold'] > 0]
    best_selling = sorted(with_sales, key=lambda x: (x['units_sold'], x['revenue_num']), reverse=True)[:10]
    lowest_selling = sorted(with_sales, key=lambda x: (x['units_sold'], x['revenue_num']))[:10]
    no_sales = [r for r in all_product_rows if r['units_sold'] == 0]
    declining = sorted(
        [r for r in all_product_rows if r['is_declining']],
        key=lambda x: (x['previous_units_sold'] - x['units_sold']),
        reverse=True,
    )

    # Filter table rows by performance selector
    if performance_filter == 'best_selling':
        filtered_rows = sorted(with_sales, key=lambda x: (x['units_sold'], x['revenue_num']), reverse=True)
    elif performance_filter == 'lowest_selling':
        filtered_rows = sorted(with_sales, key=lambda x: (x['units_sold'], x['revenue_num']))
    elif performance_filter == 'no_sales':
        filtered_rows = no_sales
    elif performance_filter == 'declining':
        filtered_rows = declining
    else:
        filtered_rows = list(all_product_rows)

    if sort_by == 'units':
        filtered_rows.sort(key=lambda x: (x['units_sold'], x['revenue_num']), reverse=True)
    elif sort_by == 'units_asc':
        filtered_rows.sort(key=lambda x: (x['units_sold'], x['revenue_num']))
    elif sort_by == 'name':
        filtered_rows.sort(key=lambda x: x['name'].lower())
    else:
        filtered_rows.sort(key=lambda x: (x['revenue_num'], x['units_sold']), reverse=True)

    page_items, pagination = _paginate_list_or_qs(filtered_rows, params, default_size=15)

    total_rev = sum((Decimal(r['revenue']) for r in all_product_rows), DECIMAL_ZERO)
    total_units = sum(r['units_sold'] for r in all_product_rows)

    return {
        'period': serialize_period(period),
        'summary': {
            'total_products': len(all_product_rows),
            'products_with_sales': len(with_sales),
            'products_no_sales': len(no_sales),
            'products_declining': len(declining),
            'total_units_sold': total_units,
            'total_product_revenue': quantize_money(total_rev),
        },
        'best_selling': best_selling,
        'lowest_selling': lowest_selling,
        'declining_products': declining[:10],
        'categories': categories_performance,
        'items': page_items,
        'pagination': pagination,
        'all_rows': filtered_rows,  # stripped by view, used by export
    }, None


# ---------------------------------------------------------------------------
# 4. Customer Report
# ---------------------------------------------------------------------------

def build_customers_report(period, filters, params):
    high_value_threshold, err = parse_decimal_param(
        params.get('high_value_threshold'), Decimal('25000.00'), 'high_value_threshold'
    )
    if err:
        return None, err

    inactive_days, err = parse_positive_int(params.get('inactive_days'), 60, 1, 730)
    if err:
        return None, err

    segment_filter = (params.get('segment') or 'all').strip().lower()
    now = timezone.now()
    inactive_cutoff = now - timedelta(days=inactive_days)

    base_customers = User.objects.filter(is_staff=False, is_superuser=False)
    if 'customer_id' in filters:
        base_customers = base_customers.filter(id=filters['customer_id'])
    if 'search' in filters:
        q = filters['search']
        base_customers = base_customers.filter(
            Q(email__icontains=q) | Q(first_name__icontains=q) | Q(last_name__icontains=q)
        )

    total_registered = base_customers.count()
    new_in_period = base_customers.filter(
        date_joined__gte=period['start_dt'],
        date_joined__lte=period['end_dt'],
    ).count()
    new_prev_period = base_customers.filter(
        date_joined__gte=period['prev_start_dt'],
        date_joined__lte=period['prev_end_dt'],
    ).count()

    # Aggregate lifetime order stats per customer (single efficient DB query)
    annotated = list(
        base_customers.annotate(
            lifetime_orders=Count('orders', filter=ELIGIBLE_SALES_Q_FOR_REL()),
            paid_orders=Count('orders', filter=PAID_NET_Q_FOR_REL()),
            lifetime_spend=Coalesce(Sum('orders__total_amount', filter=PAID_NET_Q_FOR_REL()), DECIMAL_ZERO),
            last_order_at=Max('orders__created_at', filter=ELIGIBLE_SALES_Q_FOR_REL()),
            period_orders=Count(
                'orders',
                filter=ELIGIBLE_SALES_Q_FOR_REL()
                & Q(orders__created_at__gte=period['start_dt'], orders__created_at__lte=period['end_dt']),
            ),
            period_spend=Coalesce(
                Sum(
                    'orders__total_amount',
                    filter=PAID_NET_Q_FOR_REL()
                    & Q(orders__created_at__gte=period['start_dt'], orders__created_at__lte=period['end_dt']),
                ),
                DECIMAL_ZERO,
            ),
        )
    )

    returning_count = 0
    high_value_count = 0
    inactive_count = 0
    customers_with_orders = 0
    total_lifetime_orders = 0
    total_lifetime_spend = DECIMAL_ZERO

    rows = []
    for u in annotated:
        is_new = period['start_dt'] <= u.date_joined <= period['end_dt']
        is_returning = u.lifetime_orders >= 2
        is_high_value = u.lifetime_spend >= high_value_threshold
        is_inactive = (u.last_order_at is None and u.date_joined <= inactive_cutoff) or (
            u.last_order_at is not None and u.last_order_at < inactive_cutoff
        )

        if is_returning:
            returning_count += 1
        if is_high_value:
            high_value_count += 1
        if is_inactive:
            inactive_count += 1
        if u.lifetime_orders > 0:
            customers_with_orders += 1
        total_lifetime_orders += u.lifetime_orders
        total_lifetime_spend += u.lifetime_spend

        avg_order_val = (u.lifetime_spend / u.paid_orders) if u.paid_orders > 0 else DECIMAL_ZERO

        segments = []
        if is_new:
            segments.append('new')
        if is_returning:
            segments.append('returning')
        if is_high_value:
            segments.append('high_value')
        if is_inactive:
            segments.append('inactive')

        # PII-minimized representation for admin analytics
        rows.append({
            'customer_id': u.id,
            'name': _safe_customer_name(u, '—'),
            'email': u.email,
            'is_active': u.is_active,
            'date_joined': u.date_joined.isoformat(),
            'lifetime_orders': u.lifetime_orders,
            'paid_orders': u.paid_orders,
            'lifetime_spend': quantize_money(u.lifetime_spend),
            'lifetime_spend_num': float(to_decimal(u.lifetime_spend)),
            'period_orders': u.period_orders,
            'period_spend': quantize_money(u.period_spend),
            'avg_order_value': quantize_money(avg_order_val),
            'last_order_at': u.last_order_at.isoformat() if u.last_order_at else None,
            'segments': segments,
        })

    repeat_purchase_rate = (
        round((returning_count / customers_with_orders) * 100, 1)
        if customers_with_orders > 0
        else 0.0
    )
    avg_order_frequency = (
        round(total_lifetime_orders / customers_with_orders, 2)
        if customers_with_orders > 0
        else 0.0
    )
    total_paid_orders_all = sum(r['paid_orders'] for r in rows)
    avg_customer_order_value = (
        total_lifetime_spend / total_paid_orders_all
        if total_paid_orders_all > 0
        else DECIMAL_ZERO
    )

    # Registration trend in selected period
    granularity = 'monthly' if period['span_days'] > 120 else ('weekly' if period['span_days'] > 45 else 'daily')
    trunc_fn = {'daily': TruncDay, 'weekly': TruncWeek, 'monthly': TruncMonth}[granularity]
    reg_rows = (
        base_customers.filter(date_joined__gte=period['start_dt'], date_joined__lte=period['end_dt'])
        .annotate(bucket=trunc_fn('date_joined'))
        .values('bucket')
        .annotate(count=Count('id'))
        .order_by('bucket')
    )
    tz = timezone.get_current_timezone()
    reg_map = {}
    for rr in reg_rows:
        b = rr['bucket']
        if timezone.is_aware(b):
            b = timezone.localtime(b, tz)
        reg_map[b.date()] = rr['count']
    registration_trend = [
        {'date': d.isoformat(), 'label': lbl, 'registrations': reg_map.get(d, 0)}
        for d, lbl in _generate_bucket_keys(period['start_date'], period['end_date'], granularity)
    ]

    top_customers = sorted(
        [r for r in rows if r['lifetime_spend_num'] > 0],
        key=lambda x: x['lifetime_spend_num'],
        reverse=True,
    )[:10]

    # Segment filter
    if segment_filter in {'new', 'returning', 'high_value', 'inactive'}:
        table_rows = [r for r in rows if segment_filter in r['segments']]
    else:
        table_rows = list(rows)
    table_rows.sort(key=lambda x: (x['lifetime_spend_num'], x['lifetime_orders']), reverse=True)

    page_items, pagination = _paginate_list_or_qs(table_rows, params, default_size=15)

    return {
        'period': serialize_period(period),
        'rules': {
            'high_value_threshold': quantize_money(high_value_threshold),
            'inactive_days': inactive_days,
            'returning_definition': '2 or more eligible (non-cancelled, non-failed, non-refunded) orders.',
            'new_definition': 'Registered within the selected reporting period.',
        },
        'summary': {
            'total_customers': total_registered,
            'new_customers': new_in_period,
            'new_customers_pct_change': pct_change(new_in_period, new_prev_period),
            'returning_customers': returning_count,
            'high_value_customers': high_value_count,
            'inactive_customers': inactive_count,
            'repeat_purchase_rate': repeat_purchase_rate,
            'avg_order_frequency': avg_order_frequency,
            'avg_customer_order_value': quantize_money(avg_customer_order_value),
        },
        'segments': [
            {'key': 'new', 'label': 'New Customers', 'count': new_in_period},
            {'key': 'returning', 'label': 'Returning Customers', 'count': returning_count},
            {'key': 'high_value', 'label': 'High-Value Customers', 'count': high_value_count},
            {'key': 'inactive', 'label': 'Inactive Customers', 'count': inactive_count},
        ],
        'registration_trend': registration_trend,
        'top_customers': top_customers,
        'items': page_items,
        'pagination': pagination,
        'all_rows': table_rows,
    }, None


def ELIGIBLE_SALES_Q_FOR_REL():
    return ~Q(orders__status__in=['cancelled', 'pending_payment']) & ~Q(
        orders__payment_status__in=['failed', 'refunded']
    )


def PAID_NET_Q_FOR_REL():
    return Q(orders__payment_status='paid') & ~Q(orders__status='cancelled')


# ---------------------------------------------------------------------------
# 5. Order Report
# ---------------------------------------------------------------------------

def build_orders_report(period, filters, params):
    orders_qs = apply_order_filters(
        Order.objects.filter(created_at__gte=period['start_dt'], created_at__lte=period['end_dt']),
        filters,
    )

    agg = orders_qs.aggregate(
        total_orders=Count('id'),
        pending_payment_orders=Count('id', filter=Q(status='pending_payment')),
        pending_orders=Count('id', filter=Q(status='placed')),
        confirmed_orders=Count('id', filter=Q(status='confirmed')),
        shipped_orders=Count('id', filter=Q(status='shipped')),
        out_for_delivery_orders=Count('id', filter=Q(status='out_for_delivery')),
        delivered_orders=Count('id', filter=Q(status='delivered')),
        cancelled_orders=Count('id', filter=Q(status='cancelled')),
    )

    returns_qs = ReturnRequest.objects.filter(
        requested_at__gte=period['start_dt'],
        requested_at__lte=period['end_dt'],
    )
    if 'customer_id' in filters:
        returns_qs = returns_qs.filter(user_id=filters['customer_id'])
    return_agg = returns_qs.aggregate(
        total_returns=Count('id'),
        pending_returns=Count('id', filter=Q(status__in=['requested', 'approved', 'received'])),
        completed_returns=Count('id', filter=Q(status='completed')),
        rejected_returns=Count('id', filter=Q(status='rejected')),
    )

    total = agg['total_orders'] or 0
    cancelled = agg['cancelled_orders'] or 0
    delivered = agg['delivered_orders'] or 0
    total_returns = return_agg['total_returns'] or 0

    cancellation_rate = round((cancelled / total) * 100, 1) if total > 0 else 0.0
    return_rate = round((total_returns / delivered) * 100, 1) if delivered > 0 else 0.0

    # Payment method breakdown
    payment_method_rows = list(
        orders_qs.values('payment_method')
        .annotate(
            orders=Count('id'),
            revenue=Coalesce(Sum('total_amount', filter=PAID_NET_Q), DECIMAL_ZERO),
        )
        .order_by('-orders')
    )
    pm_labels = dict(Order.PAYMENT_METHOD_CHOICES)
    by_payment_method = [
        {
            'key': r['payment_method'],
            'label': pm_labels.get(r['payment_method'], r['payment_method']),
            'orders': r['orders'],
            'revenue': quantize_money(r['revenue']),
            'revenue_num': float(to_decimal(r['revenue'])),
        }
        for r in payment_method_rows
    ]

    status_distribution = [
        {'key': 'pending_payment', 'label': 'Pending Payment', 'count': agg['pending_payment_orders'] or 0},
        {'key': 'placed', 'label': 'Pending', 'count': agg['pending_orders'] or 0},
        {'key': 'confirmed', 'label': 'Confirmed', 'count': agg['confirmed_orders'] or 0},
        {'key': 'shipped', 'label': 'Shipped', 'count': agg['shipped_orders'] or 0},
        {'key': 'out_for_delivery', 'label': 'Out for Delivery', 'count': agg['out_for_delivery_orders'] or 0},
        {'key': 'delivered', 'label': 'Delivered', 'count': agg['delivered_orders'] or 0},
        {'key': 'cancelled', 'label': 'Cancelled', 'count': agg['cancelled_orders'] or 0},
    ]

    granularity = 'monthly' if period['span_days'] > 120 else ('weekly' if period['span_days'] > 45 else 'daily')
    orders_by_date = _build_time_series(period, filters, granularity)

    # Paginated recent orders table
    orders_list_qs = orders_qs.select_related('user').prefetch_related('items').order_by('-created_at')
    if 'search' in filters:
        q = filters['search']
        orders_list_qs = orders_list_qs.filter(
            Q(user__email__icontains=q)
            | Q(shipping_full_name__icontains=q)
            | Q(coupon_code__icontains=q)
        )

    page_objs, pagination = _paginate_list_or_qs(orders_list_qs, params, default_size=15)
    items = [
        {
            'id': o.id,
            'order_number': o.order_number,
            'customer_name': _safe_customer_name(o.user, o.shipping_full_name),
            'customer_email': o.user.email,
            'status': o.status,
            'payment_method': o.payment_method,
            'payment_status': o.payment_status,
            'return_status': o.return_status,
            'item_count': sum(i.quantity for i in o.items.all()),
            'total_amount': quantize_money(o.total_amount),
            'created_at': o.created_at.isoformat(),
        }
        for o in page_objs
    ]

    return {
        'period': serialize_period(period),
        'summary': {
            'total_orders': total,
            'pending_payment_orders': agg['pending_payment_orders'] or 0,
            'pending_orders': agg['pending_orders'] or 0,
            'confirmed_orders': agg['confirmed_orders'] or 0,
            'processing_orders': agg['confirmed_orders'] or 0,
            'shipped_orders': agg['shipped_orders'] or 0,
            'out_for_delivery_orders': agg['out_for_delivery_orders'] or 0,
            'delivered_orders': delivered,
            'cancelled_orders': cancelled,
            'return_requests': total_returns,
            'pending_returns': return_agg['pending_returns'] or 0,
            'completed_returns': return_agg['completed_returns'] or 0,
            'rejected_returns': return_agg['rejected_returns'] or 0,
            'cancellation_rate': cancellation_rate,
            'return_rate': return_rate,
        },
        'status_distribution': status_distribution,
        'fulfillment_distribution': [
            {'key': 'unfulfilled', 'label': 'Unfulfilled', 'count': (agg['pending_payment_orders'] or 0) + (agg['pending_orders'] or 0)},
            {'key': 'processing', 'label': 'Confirmed / Processing', 'count': agg['confirmed_orders'] or 0},
            {'key': 'in_transit', 'label': 'Shipped / Out for Delivery', 'count': (agg['shipped_orders'] or 0) + (agg['out_for_delivery_orders'] or 0)},
            {'key': 'delivered', 'label': 'Delivered', 'count': delivered},
            {'key': 'cancelled', 'label': 'Cancelled', 'count': cancelled},
        ],
        'by_payment_method': by_payment_method,
        'orders_by_date': orders_by_date,
        'items': items,
        'pagination': pagination,
        'export_qs': orders_list_qs,
    }, None


# ---------------------------------------------------------------------------
# 6. Inventory Report
# ---------------------------------------------------------------------------

def build_inventory_report(period, filters, params):
    overstock_threshold, err = parse_positive_int(
        params.get('overstock_threshold'), 50, 1, 100000
    )
    if err:
        return None, err

    stock_filter = (params.get('stock_status') or 'all').strip().lower()

    variants_qs = (
        ProductVariant.objects.filter(product__is_deleted=False, is_active=True)
        .select_related('product', 'product__category')
    )
    if 'category_id' in filters:
        variants_qs = variants_qs.filter(product__category_id=filters['category_id'])
    if 'product_id' in filters:
        variants_qs = variants_qs.filter(product_id=filters['product_id'])
    if 'search' in filters:
        q = filters['search']
        variants_qs = variants_qs.filter(
            Q(product__name__icontains=q) | Q(sku__icontains=q)
        )

    variants_annotated = variants_qs.annotate(
        effective_price=EFFECTIVE_PRICE_EXPR,
        line_value=ExpressionWrapper(
            F('stock_quantity') * EFFECTIVE_PRICE_EXPR,
            output_field=MONEY_FIELD,
        ),
    )

    agg = variants_annotated.aggregate(
        total_skus=Count('id'),
        total_units=Coalesce(Sum('stock_quantity'), 0),
        total_reserved=Coalesce(Sum('reserved_quantity'), 0),
        total_value=Coalesce(Sum('line_value'), DECIMAL_ZERO),
        low_stock_skus=Count('id', filter=Q(stock_quantity__gt=0, stock_quantity__lte=F('low_stock_threshold'))),
        out_of_stock_skus=Count('id', filter=Q(stock_quantity=0)),
        overstocked_skus=Count('id', filter=Q(stock_quantity__gte=overstock_threshold)),
    )

    # Check if there are products without variants (legacy/direct stock field)
    products_no_variants = Product.objects.filter(is_deleted=False, variants__isnull=True)
    if 'category_id' in filters:
        products_no_variants = products_no_variants.filter(category_id=filters['category_id'])
    if 'product_id' in filters:
        products_no_variants = products_no_variants.filter(id=filters['product_id'])
    no_variant_count = products_no_variants.count()

    # Category valuation breakdown
    category_valuation = list(
        variants_annotated.values('product__category__name')
        .annotate(
            units=Coalesce(Sum('stock_quantity'), 0),
            skus=Count('id'),
            value=Coalesce(Sum('line_value'), DECIMAL_ZERO),
        )
        .order_by('-value')
    )
    valuation_by_category = [
        {
            'category': r['product__category__name'] or 'Uncategorized',
            'skus': r['skus'],
            'units': r['units'],
            'value': quantize_money(r['value']),
            'value_num': float(to_decimal(r['value'])),
        }
        for r in category_valuation
    ]

    # StockMovement overview in selected period
    movements_qs = StockMovement.objects.filter(
        created_at__gte=period['start_dt'],
        created_at__lte=period['end_dt'],
    )
    if 'product_id' in filters:
        movements_qs = movements_qs.filter(variant__product_id=filters['product_id'])
    if 'category_id' in filters:
        movements_qs = movements_qs.filter(variant__product__category_id=filters['category_id'])

    op_labels = dict(StockMovement.OPERATION_CHOICES)
    movement_summary_rows = list(
        movements_qs.values('operation_type')
        .annotate(
            events=Count('id'),
            net_delta=Coalesce(Sum('quantity_delta'), 0),
        )
        .order_by('-events')
    )
    movement_overview = [
        {
            'operation_type': r['operation_type'],
            'label': op_labels.get(r['operation_type'], r['operation_type']),
            'events': r['events'],
            'net_delta': r['net_delta'],
        }
        for r in movement_summary_rows
    ]

    recent_movements = [
        {
            'id': m.id,
            'sku': m.variant.sku,
            'product_name': m.variant.product.name,
            'operation_type': m.operation_type,
            'operation_label': op_labels.get(m.operation_type, m.operation_type),
            'quantity_delta': m.quantity_delta,
            'stock_before': m.stock_before,
            'stock_after': m.stock_after,
            'reason': m.reason,
            'created_at': m.created_at.isoformat(),
        }
        for m in movements_qs.select_related('variant', 'variant__product').order_by('-created_at')[:12]
    ]

    # Filter variant rows for table
    list_qs = variants_annotated
    if stock_filter == 'low_stock':
        list_qs = list_qs.filter(stock_quantity__gt=0, stock_quantity__lte=F('low_stock_threshold'))
    elif stock_filter == 'out_of_stock':
        list_qs = list_qs.filter(stock_quantity=0)
    elif stock_filter == 'overstocked':
        list_qs = list_qs.filter(stock_quantity__gte=overstock_threshold)
    elif stock_filter == 'restock':
        list_qs = list_qs.filter(stock_quantity__lte=F('low_stock_threshold'))

    list_qs = list_qs.order_by('stock_quantity', 'product__name')

    def _serialize_variant(v):
        if v.stock_quantity == 0:
            st = 'out_of_stock'
        elif v.stock_quantity <= v.low_stock_threshold:
            st = 'low_stock'
        elif v.stock_quantity >= overstock_threshold:
            st = 'overstocked'
        else:
            st = 'healthy'
        return {
            'variant_id': v.id,
            'product_id': v.product_id,
            'product_name': v.product.name,
            'category': v.product.category.name if v.product.category else 'Uncategorized',
            'sku': v.sku,
            'variant': ' / '.join(filter(None, [v.size, v.color])) or 'Standard',
            'stock_quantity': v.stock_quantity,
            'reserved_quantity': v.reserved_quantity,
            'available_quantity': max(0, v.stock_quantity - v.reserved_quantity),
            'low_stock_threshold': v.low_stock_threshold,
            'unit_price': quantize_money(v.effective_price),
            'stock_value': quantize_money(v.line_value),
            'status': st,
        }

    page_objs, pagination = _paginate_list_or_qs(list_qs, params, default_size=15)
    items = [_serialize_variant(v) for v in page_objs]

    return {
        'period': serialize_period(period),
        'overstock_threshold': overstock_threshold,
        'inventory_model': 'variant_sku',
        'products_without_variants': no_variant_count,
        'summary': {
            'total_skus': agg['total_skus'] or 0,
            'total_units': agg['total_units'] or 0,
            'total_reserved_units': agg['total_reserved'] or 0,
            'total_inventory_value': quantize_money(agg['total_value']),
            'low_stock_count': agg['low_stock_skus'] or 0,
            'out_of_stock_count': agg['out_of_stock_skus'] or 0,
            'overstocked_count': agg['overstocked_skus'] or 0,
            'restock_needed_count': (agg['low_stock_skus'] or 0) + (agg['out_of_stock_skus'] or 0),
        },
        'valuation_by_category': valuation_by_category,
        'movement_overview': movement_overview,
        'recent_movements': recent_movements,
        'items': items,
        'pagination': pagination,
        'export_qs': list_qs,
        'serialize_variant': _serialize_variant,
    }, None


# ---------------------------------------------------------------------------
# 7. Financial Report
# ---------------------------------------------------------------------------

def build_financial_report(period, filters):
    orders_qs = apply_order_filters(
        Order.objects.filter(created_at__gte=period['start_dt'], created_at__lte=period['end_dt']),
        filters,
    )

    agg = orders_qs.aggregate(
        gross_product_sales=Coalesce(Sum('subtotal', filter=ELIGIBLE_SALES_Q), DECIMAL_ZERO),
        discounts_applied=Coalesce(Sum('discount_amount', filter=ELIGIBLE_SALES_Q), DECIMAL_ZERO),
        shipping_revenue=Coalesce(Sum('shipping_charge', filter=ELIGIBLE_SALES_Q), DECIMAL_ZERO),
        tax_collected=Coalesce(Sum('tax_amount', filter=ELIGIBLE_SALES_Q), DECIMAL_ZERO),
        gross_sales=Coalesce(Sum('total_amount', filter=GROSS_ORDER_Q), DECIMAL_ZERO),
        cash_collected=Coalesce(Sum('total_amount', filter=Q(payment_status='paid')), DECIMAL_ZERO),
        net_sales=Coalesce(Sum('total_amount', filter=PAID_NET_Q), DECIMAL_ZERO),
        refunds_completed=Coalesce(Sum('total_amount', filter=Q(payment_status='refunded')), DECIMAL_ZERO),
        refunds_pending=Coalesce(Sum('total_amount', filter=Q(payment_status='refund_pending')), DECIMAL_ZERO),
        cancelled_amount=Coalesce(Sum('total_amount', filter=Q(status='cancelled')), DECIMAL_ZERO),
        failed_amount=Coalesce(Sum('total_amount', filter=Q(payment_status='failed')), DECIMAL_ZERO),
        return_adjusted_amount=Coalesce(
            Sum('total_amount', filter=Q(return_status='completed')),
            DECIMAL_ZERO,
        ),
        return_completed_count=Count('id', filter=Q(return_status='completed')),
    )

    pm_labels = dict(Order.PAYMENT_METHOD_CHOICES)
    pm_rows = list(
        orders_qs.values('payment_method')
        .annotate(
            orders=Count('id'),
            gross=Coalesce(Sum('total_amount', filter=GROSS_ORDER_Q), DECIMAL_ZERO),
            collected=Coalesce(Sum('total_amount', filter=Q(payment_status='paid')), DECIMAL_ZERO),
            refunded=Coalesce(Sum('total_amount', filter=Q(payment_status='refunded')), DECIMAL_ZERO),
            net=Coalesce(Sum('total_amount', filter=PAID_NET_Q), DECIMAL_ZERO),
        )
        .order_by('-net')
    )
    payment_breakdown = [
        {
            'payment_method': r['payment_method'],
            'label': pm_labels.get(r['payment_method'], r['payment_method']),
            'orders': r['orders'],
            'gross_sales': quantize_money(r['gross']),
            'cash_collected': quantize_money(r['collected']),
            'refunded': quantize_money(r['refunded']),
            'net_sales': quantize_money(r['net']),
            'net_sales_num': float(to_decimal(r['net'])),
        }
        for r in pm_rows
    ]

    granularity = 'monthly' if period['span_days'] > 120 else ('weekly' if period['span_days'] > 45 else 'daily')
    series = _build_time_series(period, filters, granularity)

    return {
        'period': serialize_period(period),
        'profit_available': False,
        'profit_note': (
            'Profit calculation requires product cost (COGS) and operating expense data. '
            'The current Product schema tracks selling price and discount price only — revenue is '
            'never presented as profit.'
        ),
        'tax_supported': True,
        'summary': {
            'gross_product_sales': quantize_money(agg['gross_product_sales']),
            'discounts_applied': quantize_money(agg['discounts_applied']),
            'shipping_revenue': quantize_money(agg['shipping_revenue']),
            'tax_collected': quantize_money(agg['tax_collected']),
            'gross_sales': quantize_money(agg['gross_sales']),
            'cash_collected': quantize_money(agg['cash_collected']),
            'net_sales': quantize_money(agg['net_sales']),
            'refunds_completed': quantize_money(agg['refunds_completed']),
            'refunds_pending': quantize_money(agg['refunds_pending']),
            'cancelled_amount': quantize_money(agg['cancelled_amount']),
            'failed_amount': quantize_money(agg['failed_amount']),
            'return_adjusted_amount': quantize_money(agg['return_adjusted_amount']),
            'return_completed_count': agg['return_completed_count'] or 0,
        },
        'waterfall': [
            {'label': 'Gross Subtotal', 'amount': float(to_decimal(agg['gross_product_sales']))},
            {'label': 'Discounts', 'amount': -float(to_decimal(agg['discounts_applied']))},
            {'label': 'Shipping', 'amount': float(to_decimal(agg['shipping_revenue']))},
            {'label': 'Tax (GST)', 'amount': float(to_decimal(agg['tax_collected']))},
            {'label': 'Refunds', 'amount': -float(to_decimal(agg['refunds_completed']))},
        ],
        'payment_breakdown': payment_breakdown,
        'series': series,
        'accounting_notes': [
            'Gross Sales includes order total_amount excluding pending_payment and failed payment orders.',
            'Cash Collected sums all orders with payment_status = paid (including any later cancelled before refund).',
            'Net Sales strictly sums orders with payment_status = paid and status != cancelled.',
            'Completed Return Adjustments are shown separately for audit visibility and are NOT subtracted again from Net Sales when already refunded.',
        ],
    }


# ---------------------------------------------------------------------------
# 8. Coupon & Discount Report
# ---------------------------------------------------------------------------

def build_coupons_report(period, filters, params):
    total_coupons_created = Coupon.objects.count()
    period_coupons_created = Coupon.objects.filter(
        created_at__gte=period['start_dt'],
        created_at__lte=period['end_dt'],
    ).count()

    red_filter = Q(
        redemptions__status__in=['applied', 'confirmed'],
        redemptions__created_at__gte=period['start_dt'],
        redemptions__created_at__lte=period['end_dt'],
    )
    if 'customer_id' in filters:
        red_filter &= Q(redemptions__user_id=filters['customer_id'])

    coupons_qs = Coupon.objects.all()
    if 'coupon_id' in filters:
        coupons_qs = coupons_qs.filter(id=filters['coupon_id'])
    if 'search' in filters:
        q = filters['search']
        coupons_qs = coupons_qs.filter(Q(code__icontains=q) | Q(name__icontains=q))

    annotated = list(
        coupons_qs.annotate(
            usage_count=Count('redemptions', filter=red_filter),
            total_discount=Coalesce(Sum('redemptions__discount_amount', filter=red_filter), DECIMAL_ZERO),
            associated_revenue=Coalesce(
                Sum('redemptions__order__total_amount', filter=red_filter),
                DECIMAL_ZERO,
            ),
        )
    )

    rows = [
        {
            'coupon_id': c.id,
            'code': c.code,
            'name': c.name,
            'discount_type': c.discount_type,
            'discount_value': quantize_money(c.discount_value),
            'status': c.computed_status,
            'usage_limit': c.usage_limit,
            'lifetime_used_count': c.used_count,
            'period_usage_count': c.usage_count,
            'total_discount': quantize_money(c.total_discount),
            'total_discount_num': float(to_decimal(c.total_discount)),
            'associated_revenue': quantize_money(c.associated_revenue),
            'associated_revenue_num': float(to_decimal(c.associated_revenue)),
        }
        for c in annotated
    ]

    total_usage = sum(r['period_usage_count'] for r in rows)
    total_discount_val = sum((Decimal(r['total_discount']) for r in rows), DECIMAL_ZERO)
    total_associated_rev = sum((Decimal(r['associated_revenue']) for r in rows), DECIMAL_ZERO)

    used_rows = [r for r in rows if r['period_usage_count'] > 0]
    most_used = sorted(used_rows, key=lambda x: (x['period_usage_count'], x['total_discount_num']), reverse=True)[:10]
    least_used = sorted(rows, key=lambda x: (x['period_usage_count'], x['total_discount_num']))[:10]

    # Orders placed in period with vs without coupon for conversion share
    orders_in_period = apply_order_filters(
        Order.objects.filter(ELIGIBLE_SALES_Q, created_at__gte=period['start_dt'], created_at__lte=period['end_dt']),
        filters,
    )
    total_eligible_orders = orders_in_period.count()
    coupon_orders_count = orders_in_period.exclude(coupon_code='').count()
    coupon_share_pct = (
        round((coupon_orders_count / total_eligible_orders) * 100, 1)
        if total_eligible_orders > 0
        else 0.0
    )

    rows_sorted = sorted(rows, key=lambda x: (x['period_usage_count'], x['associated_revenue_num']), reverse=True)
    page_items, pagination = _paginate_list_or_qs(rows_sorted, params, default_size=15)

    return {
        'period': serialize_period(period),
        'summary': {
            'total_coupons_created': total_coupons_created,
            'period_coupons_created': period_coupons_created,
            'total_coupon_usage': total_usage,
            'total_discount_value': quantize_money(total_discount_val),
            'associated_revenue': quantize_money(total_associated_rev),
            'coupon_order_share_pct': coupon_share_pct,
            'coupon_orders_count': coupon_orders_count,
            'total_eligible_orders': total_eligible_orders,
        },
        'most_used': most_used,
        'least_used': least_used,
        'items': page_items,
        'pagination': pagination,
        'all_rows': rows_sorted,
    }


# ---------------------------------------------------------------------------
# 9. Review & Customer Satisfaction Report
# ---------------------------------------------------------------------------

def build_reviews_report(period, filters, params):
    reviews_qs = ProductReview.objects.filter(
        created_at__gte=period['start_dt'],
        created_at__lte=period['end_dt'],
    )
    if 'product_id' in filters:
        reviews_qs = reviews_qs.filter(product_id=filters['product_id'])
    if 'category_id' in filters:
        reviews_qs = reviews_qs.filter(product__category_id=filters['category_id'])
    if 'customer_id' in filters:
        reviews_qs = reviews_qs.filter(user_id=filters['customer_id'])

    agg = reviews_qs.aggregate(
        total_reviews=Count('id'),
        approved_reviews=Count('id', filter=Q(status='approved')),
        pending_reviews=Count('id', filter=Q(status='pending')),
        flagged_reviews=Count('id', filter=Q(status='flagged')),
        rejected_reviews=Count('id', filter=Q(status='rejected')),
        avg_rating=Avg('rating', filter=Q(status='approved')),
        avg_rating_all=Avg('rating'),
        five_star=Count('id', filter=Q(rating=5)),
        four_star=Count('id', filter=Q(rating=4)),
        three_star=Count('id', filter=Q(rating=3)),
        two_star=Count('id', filter=Q(rating=2)),
        one_star=Count('id', filter=Q(rating=1)),
        verified_purchases=Count('id', filter=Q(is_verified_purchase=True)),
    )

    total = agg['total_reviews'] or 0
    rating_distribution = [
        {'stars': s, 'label': f'{s} Star', 'count': agg[k] or 0, 'pct': round(((agg[k] or 0) / total) * 100, 1) if total > 0 else 0.0}
        for s, k in [(5, 'five_star'), (4, 'four_star'), (3, 'three_star'), (2, 'two_star'), (1, 'one_star')]
    ]

    # Most reviewed products
    most_reviewed_rows = list(
        reviews_qs.values('product_id', 'product__name', 'product__category__name')
        .annotate(
            review_count=Count('id'),
            avg_rating=Avg('rating'),
            five_star=Count('id', filter=Q(rating=5)),
            one_star=Count('id', filter=Q(rating=1)),
        )
        .order_by('-review_count', '-avg_rating')[:10]
    )
    most_reviewed = [
        {
            'product_id': r['product_id'],
            'product_name': r['product__name'],
            'category': r['product__category__name'] or 'Uncategorized',
            'review_count': r['review_count'],
            'avg_rating': str(Decimal(str(r['avg_rating'])).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)) if r['avg_rating'] is not None else '0.00',
            'five_star': r['five_star'],
            'one_star': r['one_star'],
        }
        for r in most_reviewed_rows
    ]

    # Review trend over time
    granularity = 'monthly' if period['span_days'] > 120 else ('weekly' if period['span_days'] > 45 else 'daily')
    trunc_fn = {'daily': TruncDay, 'weekly': TruncWeek, 'monthly': TruncMonth}[granularity]
    trend_rows = (
        reviews_qs.annotate(bucket=trunc_fn('created_at'))
        .values('bucket')
        .annotate(
            count=Count('id'),
            avg_rating=Avg('rating'),
        )
        .order_by('bucket')
    )
    tz = timezone.get_current_timezone()
    trend_map = {}
    for tr in trend_rows:
        b = tr['bucket']
        if timezone.is_aware(b):
            b = timezone.localtime(b, tz)
        trend_map[b.date()] = tr

    trend = [
        {
            'date': d.isoformat(),
            'label': lbl,
            'count': trend_map[d]['count'] if d in trend_map else 0,
            'avg_rating': round(float(trend_map[d]['avg_rating']), 2) if d in trend_map and trend_map[d]['avg_rating'] is not None else 0.0,
        }
        for d, lbl in _generate_bucket_keys(period['start_date'], period['end_date'], granularity)
    ]

    avg_val = agg['avg_rating'] if agg['avg_rating'] is not None else agg['avg_rating_all']

    return {
        'period': serialize_period(period),
        'summary': {
            'total_reviews': total,
            'approved_reviews': agg['approved_reviews'] or 0,
            'pending_reviews': agg['pending_reviews'] or 0,
            'flagged_reviews': agg['flagged_reviews'] or 0,
            'rejected_reviews': agg['rejected_reviews'] or 0,
            'verified_purchases': agg['verified_purchases'] or 0,
            'average_rating': str(Decimal(str(avg_val)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)) if avg_val is not None else '0.00',
            'five_star_reviews': agg['five_star'] or 0,
            'one_star_reviews': agg['one_star'] or 0,
        },
        'rating_distribution': rating_distribution,
        'most_reviewed_products': most_reviewed,
        'trend': trend,
        'status_breakdown': [
            {'key': 'approved', 'label': 'Approved', 'count': agg['approved_reviews'] or 0},
            {'key': 'pending', 'label': 'Pending', 'count': agg['pending_reviews'] or 0},
            {'key': 'flagged', 'label': 'Flagged', 'count': agg['flagged_reviews'] or 0},
            {'key': 'rejected', 'label': 'Rejected', 'count': agg['rejected_reviews'] or 0},
        ],
    }
