from decimal import Decimal, ROUND_HALF_UP
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from ..models import Coupon, CouponRedemption, Order


def evaluate_coupon_for_cart(*, code, user, cart_lines, lock=False):
    """
    Single source of truth for coupon eligibility and discount calculation.
    Returns (coupon, discount_amount, waives_shipping, error_message).
    """
    cleaned_code = (code or '').strip().upper()
    if not cleaned_code:
        return None, Decimal('0.00'), False, None

    qs = Coupon.objects.prefetch_related(
        'eligible_products',
        'eligible_categories',
        'excluded_products',
        'excluded_categories',
    )
    if lock:
        qs = qs.select_for_update()

    coupon = qs.filter(code__iexact=cleaned_code).first()
    if not coupon:
        return None, Decimal('0.00'), False, 'Invalid promo code.'

    if not coupon.is_active:
        return None, Decimal('0.00'), False, 'This promo code is currently disabled.'

    now = timezone.now()
    if now < coupon.valid_from:
        return None, Decimal('0.00'), False, 'This promo code is not yet active.'
    if now > coupon.valid_until:
        return None, Decimal('0.00'), False, 'This promo code has expired.'

    if coupon.usage_limit is not None and coupon.used_count >= coupon.usage_limit:
        return None, Decimal('0.00'), False, 'This promo code has reached its redemption limit.'

    if user and user.is_authenticated:
        if coupon.per_user_limit is not None:
            user_redemptions = CouponRedemption.objects.filter(
                coupon=coupon,
                user=user,
                status__in=['applied', 'confirmed'],
            ).count()
            if user_redemptions >= coupon.per_user_limit:
                return (
                    None,
                    Decimal('0.00'),
                    False,
                    'You have already reached the usage limit for this promo code.',
                )

        if coupon.first_time_only:
            has_prior_order = Order.objects.filter(user=user).exclude(status='cancelled').exists()
            if has_prior_order:
                return (
                    None,
                    Decimal('0.00'),
                    False,
                    'This promo code is valid for first-time customers only.',
                )

    total_qty = sum(int(line['quantity']) for line in cart_lines)
    if coupon.min_cart_quantity and total_qty < coupon.min_cart_quantity:
        return (
            None,
            Decimal('0.00'),
            False,
            f'Minimum {coupon.min_cart_quantity} item(s) required for {coupon.code}.',
        )

    eligible_prod_ids = set(coupon.eligible_products.values_list('id', flat=True))
    eligible_cat_ids = set(coupon.eligible_categories.values_list('id', flat=True))
    excluded_prod_ids = set(coupon.excluded_products.values_list('id', flat=True))
    excluded_cat_ids = set(coupon.excluded_categories.values_list('id', flat=True))
    has_inclusion_rules = bool(eligible_prod_ids or eligible_cat_ids)

    eligible_subtotal = Decimal('0.00')
    for line in cart_lines:
        prod = line['product']
        if prod.id in excluded_prod_ids or prod.category_id in excluded_cat_ids:
            continue
        if has_inclusion_rules:
            if prod.id not in eligible_prod_ids and prod.category_id not in eligible_cat_ids:
                continue
        eligible_subtotal += Decimal(line['line_total'])

    if eligible_subtotal <= Decimal('0.00'):
        return (
            None,
            Decimal('0.00'),
            False,
            'This promo code does not apply to the items in your bag.',
        )

    if eligible_subtotal < coupon.min_order_amount:
        return (
            None,
            Decimal('0.00'),
            False,
            f'Minimum order of ₹{int(coupon.min_order_amount):,} required for {coupon.code}.',
        )

    waives_shipping = False
    if coupon.discount_type == 'free_shipping':
        discount_amount = Decimal('0.00')
        waives_shipping = True
    elif coupon.discount_type == 'percent':
        raw = (eligible_subtotal * coupon.discount_value) / Decimal('100')
        if coupon.max_discount is not None and coupon.max_discount > Decimal('0.00'):
            raw = min(raw, coupon.max_discount)
        discount_amount = min(raw, eligible_subtotal).quantize(
            Decimal('0.01'), rounding=ROUND_HALF_UP
        )
    else:  # flat
        discount_amount = min(coupon.discount_value, eligible_subtotal).quantize(
            Decimal('0.01'), rounding=ROUND_HALF_UP
        )

    return coupon, discount_amount, waives_shipping, None


def redeem_coupon_for_order(*, coupon, user, order, discount_amount):
    """
    Records a CouponRedemption idempotently inside an atomic transaction
    and increments Coupon.used_count only once per order.
    """
    if not coupon:
        return None

    initial_status = 'confirmed' if order.payment_method == 'cod' else 'applied'
    redemption, created = CouponRedemption.objects.get_or_create(
        coupon=coupon,
        order=order,
        defaults={
            'user': user,
            'discount_amount': discount_amount,
            'status': initial_status,
        },
    )
    if created:
        Coupon.objects.filter(pk=coupon.pk).update(used_count=F('used_count') + 1)
    return redemption


def confirm_coupon_for_order(order):
    """Marks an applied Razorpay coupon redemption as confirmed when payment succeeds."""
    CouponRedemption.objects.filter(order=order, status='applied').update(status='confirmed')


def release_coupon_for_order(order):
    """
    Releases an active coupon redemption when an order is cancelled, payment fails,
    or a Razorpay reservation expires, decrementing used_count safely once.
    """
    redemptions = list(
        CouponRedemption.objects.select_for_update()
        .filter(order=order, status__in=['applied', 'confirmed'])
    )
    for red in redemptions:
        red.status = 'released'
        red.save(update_fields=['status', 'updated_at'])
        coupon = Coupon.objects.select_for_update().get(pk=red.coupon_id)
        if coupon.used_count > 0:
            coupon.used_count -= 1
            coupon.save(update_fields=['used_count', 'updated_at'])
