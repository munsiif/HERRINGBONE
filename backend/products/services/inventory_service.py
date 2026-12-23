from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from ..models import Order, OrderStatusHistory, Product, ProductVariant, StockMovement


def sync_product_stock(product_id):
    """Keeps Product.stock synchronized as the sum of active variant stock quantities."""
    total = (
        ProductVariant.objects.filter(product_id=product_id, is_active=True)
        .aggregate(total=Sum('stock_quantity'))
        .get('total')
        or 0
    )
    Product.objects.filter(pk=product_id).update(stock=total)
    return total


def _generate_unique_sku(product_id, size, color):
    size_part = (size or 'STD').upper().replace(' ', '')[:8]
    color_part = (color or 'DEF').upper().replace(' ', '')[:8]
    base = f'HB-{product_id:04d}-{size_part}-{color_part}'
    sku = base
    counter = 1
    while ProductVariant.objects.filter(sku=sku).exists():
        sku = f'{base}-{counter}'
        counter += 1
    return sku


def ensure_default_variant_for_product(product):
    """
    Ensures a newly created or updated product has at least one active ProductVariant
    and keeps Product.stock consistent with variant stock.
    """
    existing = list(ProductVariant.objects.filter(product=product))
    if not existing:
        sizes = [s.strip() for s in product.sizes.split(',') if s.strip()] if product.sizes else ['']
        colors = [c.strip() for c in product.colors.split(',') if c.strip()] if product.colors else ['']
        combos = [(s, c) for s in sizes for c in colors]
        is_single = len(combos) == 1
        for s, c in combos:
            qty = product.stock if is_single else 0
            ProductVariant.objects.create(
                product=product,
                size=s,
                color=c,
                sku=_generate_unique_sku(product.id, s, c),
                stock_quantity=qty,
                needs_manual_allocation=(not is_single and product.stock > 0),
                is_active=not product.is_deleted,
            )
    sync_product_stock(product.id)


def resolve_variant_for_product(product, selected_size='', selected_color=''):
    """Resolves the exact active ProductVariant for a product + size + color."""
    size = (selected_size or '').strip()
    color = (selected_color or '').strip()

    variant = ProductVariant.objects.filter(
        product=product,
        size__iexact=size,
        color__iexact=color,
        is_active=True,
    ).first()

    if not variant and not size and not color:
        active_variants = list(ProductVariant.objects.filter(product=product, is_active=True)[:2])
        if len(active_variants) == 1:
            variant = active_variants[0]

    if not variant:
        raise ValidationError(
            f'Selected variant for "{product.name}" is unavailable.'
        )
    return variant


def _record_movement_if_new(
    *,
    variant,
    operation_type,
    quantity_delta,
    reserved_delta,
    stock_before,
    stock_after,
    idempotency_key,
    order=None,
    order_item=None,
    return_request_item=None,
    reason='',
    actor=None,
):
    if idempotency_key and StockMovement.objects.filter(idempotency_key=idempotency_key).exists():
        return False

    StockMovement.objects.create(
        variant=variant,
        order=order,
        order_item=order_item,
        return_request_item=return_request_item,
        operation_type=operation_type,
        quantity_delta=quantity_delta,
        reserved_delta=reserved_delta,
        stock_before=stock_before,
        stock_after=stock_after,
        reason=reason[:255],
        idempotency_key=idempotency_key,
        created_by=actor,
    )
    return True


def deduct_for_cod_order(order, actor=None):
    """Deducts available stock atomically for a newly created COD order."""
    items = list(order.items.select_related('variant', 'product').order_by('variant_id', 'id'))
    variant_ids = [i.variant_id for i in items if i.variant_id]
    locked = {
        v.id: v
        for v in ProductVariant.objects.select_for_update().filter(id__in=variant_ids).order_by('id')
    }
    touched_products = set()

    for item in items:
        idem_key = f'order:{order.id}:item:{item.id}:op:cod_deduct'
        if StockMovement.objects.filter(idempotency_key=idem_key).exists():
            continue

        variant = locked.get(item.variant_id)
        if not variant or not variant.is_active:
            raise ValidationError(f'Variant for "{item.product_name}" is no longer available.')

        if variant.stock_quantity < item.quantity:
            raise ValidationError(
                f'Only {variant.stock_quantity} unit(s) of "{item.product_name}" ({variant.sku}) left in stock.'
            )

        before = variant.stock_quantity
        variant.stock_quantity = before - item.quantity
        variant.save(update_fields=['stock_quantity', 'updated_at'])

        _record_movement_if_new(
            variant=variant,
            operation_type='cod_deduct',
            quantity_delta=-item.quantity,
            reserved_delta=0,
            stock_before=before,
            stock_after=variant.stock_quantity,
            idempotency_key=idem_key,
            order=order,
            order_item=item,
            reason=f'COD Order {order.order_number}',
            actor=actor,
        )
        touched_products.add(variant.product_id)

    for pid in touched_products:
        sync_product_stock(pid)


def reserve_for_razorpay_order(order, actor=None):
    """Reserves available stock at Razorpay order creation (pending_payment)."""
    items = list(order.items.select_related('variant', 'product').order_by('variant_id', 'id'))
    variant_ids = [i.variant_id for i in items if i.variant_id]
    locked = {
        v.id: v
        for v in ProductVariant.objects.select_for_update().filter(id__in=variant_ids).order_by('id')
    }
    touched_products = set()

    for item in items:
        idem_key = f'order:{order.id}:item:{item.id}:op:razorpay_reserve'
        if StockMovement.objects.filter(idempotency_key=idem_key).exists():
            continue

        variant = locked.get(item.variant_id)
        if not variant or not variant.is_active:
            raise ValidationError(f'Variant for "{item.product_name}" is no longer available.')

        if variant.stock_quantity < item.quantity:
            raise ValidationError(
                f'Only {variant.stock_quantity} unit(s) of "{item.product_name}" ({variant.sku}) left in stock.'
            )

        before = variant.stock_quantity
        variant.stock_quantity = before - item.quantity
        variant.reserved_quantity += item.quantity
        variant.save(update_fields=['stock_quantity', 'reserved_quantity', 'updated_at'])

        _record_movement_if_new(
            variant=variant,
            operation_type='razorpay_reserve',
            quantity_delta=-item.quantity,
            reserved_delta=item.quantity,
            stock_before=before,
            stock_after=variant.stock_quantity,
            idempotency_key=idem_key,
            order=order,
            order_item=item,
            reason=f'Razorpay reservation for {order.order_number}',
            actor=actor,
        )
        touched_products.add(variant.product_id)

    for pid in touched_products:
        sync_product_stock(pid)


def confirm_razorpay_reservation(order, actor=None):
    """Finalizes reserved stock when Razorpay payment is verified."""
    items = list(order.items.select_related('variant').order_by('variant_id', 'id'))
    variant_ids = [i.variant_id for i in items if i.variant_id]
    locked = {
        v.id: v
        for v in ProductVariant.objects.select_for_update().filter(id__in=variant_ids).order_by('id')
    }

    for item in items:
        idem_key = f'order:{order.id}:item:{item.id}:op:razorpay_confirm'
        if StockMovement.objects.filter(idempotency_key=idem_key).exists():
            continue

        variant = locked.get(item.variant_id)
        if not variant:
            continue

        release_amt = min(variant.reserved_quantity, item.quantity)
        if release_amt > 0:
            variant.reserved_quantity -= release_amt
            variant.save(update_fields=['reserved_quantity', 'updated_at'])

        _record_movement_if_new(
            variant=variant,
            operation_type='razorpay_confirm',
            quantity_delta=0,
            reserved_delta=-release_amt,
            stock_before=variant.stock_quantity,
            stock_after=variant.stock_quantity,
            idempotency_key=idem_key,
            order=order,
            order_item=item,
            reason=f'Razorpay payment verified for {order.order_number}',
            actor=actor,
        )


def release_razorpay_reservation(order, reason='Payment failed or expired', actor=None):
    """Restores reserved stock back to available stock if Razorpay payment fails/expires/cancels."""
    items = list(order.items.select_related('variant').order_by('variant_id', 'id'))
    variant_ids = [i.variant_id for i in items if i.variant_id]
    locked = {
        v.id: v
        for v in ProductVariant.objects.select_for_update().filter(id__in=variant_ids).order_by('id')
    }
    touched_products = set()

    for item in items:
        reserves = StockMovement.objects.filter(
            order=order, order_item=item, operation_type='razorpay_reserve'
        ).count()
        releases = StockMovement.objects.filter(
            order=order, order_item=item, operation_type='razorpay_release'
        ).count()
        if reserves <= releases:
            continue
        # Never release if already confirmed
        if StockMovement.objects.filter(
            order=order, order_item=item, operation_type='razorpay_confirm'
        ).exists():
            continue

        idem_key = f'order:{order.id}:item:{item.id}:op:razorpay_release:{releases + 1}'
        variant = locked.get(item.variant_id)
        if not variant:
            continue

        before = variant.stock_quantity
        release_amt = min(variant.reserved_quantity, item.quantity)
        variant.reserved_quantity -= release_amt
        variant.stock_quantity = before + item.quantity
        variant.save(update_fields=['stock_quantity', 'reserved_quantity', 'updated_at'])

        _record_movement_if_new(
            variant=variant,
            operation_type='razorpay_release',
            quantity_delta=item.quantity,
            reserved_delta=-release_amt,
            stock_before=before,
            stock_after=variant.stock_quantity,
            idempotency_key=idem_key,
            order=order,
            order_item=item,
            reason=reason or f'Released reservation for {order.order_number}',
            actor=actor,
        )
        touched_products.add(variant.product_id)

    for pid in touched_products:
        sync_product_stock(pid)


def restore_for_cancellation(order, reason='Order cancelled', actor=None):
    """Restores stock or releases reservation upon eligible order cancellation."""
    if order.payment_method == 'razorpay' and order.payment_status != 'paid':
        release_razorpay_reservation(order, reason=reason, actor=actor)
        return

    items = list(order.items.select_related('variant').order_by('variant_id', 'id'))
    variant_ids = [i.variant_id for i in items if i.variant_id]
    locked = {
        v.id: v
        for v in ProductVariant.objects.select_for_update().filter(id__in=variant_ids).order_by('id')
    }
    touched_products = set()

    for item in items:
        idem_key = f'order:{order.id}:item:{item.id}:op:cancel_restore'
        if StockMovement.objects.filter(idempotency_key=idem_key).exists():
            continue

        variant = locked.get(item.variant_id)
        if not variant:
            continue

        before = variant.stock_quantity
        variant.stock_quantity = before + item.quantity
        variant.save(update_fields=['stock_quantity', 'updated_at'])

        _record_movement_if_new(
            variant=variant,
            operation_type='cancel_restore',
            quantity_delta=item.quantity,
            reserved_delta=0,
            stock_before=before,
            stock_after=variant.stock_quantity,
            idempotency_key=idem_key,
            order=order,
            order_item=item,
            reason=reason or f'Cancelled order {order.order_number}',
            actor=actor,
        )
        touched_products.add(variant.product_id)

    for pid in touched_products:
        sync_product_stock(pid)


def restock_return_item(return_item, actor=None, reason='Return physically received and restocked'):
    """Restores stock for a physically received, inspected, restock-approved return item."""
    if not return_item.restock or return_item.restocked:
        return False

    order_item = return_item.order_item
    variant_id = order_item.variant_id
    if not variant_id:
        return False

    idem_key = f'return_item:{return_item.id}:op:return_restock'
    if StockMovement.objects.filter(idempotency_key=idem_key).exists():
        return False

    variant = ProductVariant.objects.select_for_update().get(pk=variant_id)
    before = variant.stock_quantity
    variant.stock_quantity = before + return_item.quantity
    variant.save(update_fields=['stock_quantity', 'updated_at'])

    _record_movement_if_new(
        variant=variant,
        operation_type='return_restock',
        quantity_delta=return_item.quantity,
        reserved_delta=0,
        stock_before=before,
        stock_after=variant.stock_quantity,
        idempotency_key=idem_key,
        order=order_item.order,
        order_item=order_item,
        return_request_item=return_item,
        reason=reason,
        actor=actor,
    )

    return_item.restocked = True
    return_item.restocked_at = timezone.now()
    return_item.save(update_fields=['restocked', 'restocked_at'])
    sync_product_stock(variant.product_id)
    return True


def adjust_variant_stock(variant_id, *, new_quantity=None, delta=None, reason='', actor=None):
    """Transactional admin stock adjustment with StockMovement audit record."""
    with transaction.atomic():
        variant = ProductVariant.objects.select_for_update().select_related('product').get(pk=variant_id)
        before = variant.stock_quantity

        if new_quantity is not None:
            target = int(new_quantity)
            if target < 0:
                raise ValidationError('Stock quantity cannot be negative.')
            computed_delta = target - before
        elif delta is not None:
            computed_delta = int(delta)
            target = before + computed_delta
            if target < 0:
                raise ValidationError('Resulting stock quantity cannot be negative.')
        else:
            raise ValidationError('Provide either new_quantity or delta.')

        if computed_delta == 0:
            return variant

        variant.stock_quantity = target
        if target > 0 and variant.needs_manual_allocation:
            variant.needs_manual_allocation = False
        variant.save(update_fields=['stock_quantity', 'needs_manual_allocation', 'updated_at'])

        StockMovement.objects.create(
            variant=variant,
            operation_type='admin_adjust',
            quantity_delta=computed_delta,
            reserved_delta=0,
            stock_before=before,
            stock_after=target,
            reason=(reason or 'Manual admin stock adjustment')[:255],
            created_by=actor,
        )
        sync_product_stock(variant.product_id)
        return variant


def ensure_reserved_for_retry(order, actor=None):
    """
    Re-reserves stock if a failed Razorpay attempt previously released the reservation.
    Uses StockMovement counts per order_item to avoid double-reserving.
    """
    items = list(order.items.select_related('variant').order_by('variant_id', 'id'))
    variant_ids = [i.variant_id for i in items if i.variant_id]
    locked = {
        v.id: v
        for v in ProductVariant.objects.select_for_update().filter(id__in=variant_ids).order_by('id')
    }
    touched_products = set()

    for item in items:
        reserves = StockMovement.objects.filter(
            order=order, order_item=item, operation_type='razorpay_reserve'
        ).count()
        releases = StockMovement.objects.filter(
            order=order, order_item=item, operation_type='razorpay_release'
        ).count()
        if reserves > releases:
            continue

        variant = locked.get(item.variant_id)
        if not variant or not variant.is_active:
            raise ValidationError(f'Variant for "{item.product_name}" is no longer available.')
        if variant.stock_quantity < item.quantity:
            raise ValidationError(
                f'Only {variant.stock_quantity} unit(s) of "{item.product_name}" left in stock.'
            )

        before = variant.stock_quantity
        variant.stock_quantity = before - item.quantity
        variant.reserved_quantity += item.quantity
        variant.save(update_fields=['stock_quantity', 'reserved_quantity', 'updated_at'])

        StockMovement.objects.create(
            variant=variant,
            order=order,
            order_item=item,
            operation_type='razorpay_reserve',
            quantity_delta=-item.quantity,
            reserved_delta=item.quantity,
            stock_before=before,
            stock_after=variant.stock_quantity,
            reason=f'Razorpay retry reservation for {order.order_number}',
            created_by=actor,
        )
        touched_products.add(variant.product_id)

    for pid in touched_products:
        sync_product_stock(pid)


def release_expired_razorpay_reservations():
    """
    Safely expires unpaid Razorpay reservations past reservation_expires_at
    without racing against verify_razorpay_payment.
    """
    now = timezone.now()
    expired_ids = list(
        Order.objects.filter(
            status='pending_payment',
            payment_method='razorpay',
            payment_status__in=['pending', 'failed'],
            reservation_expires_at__isnull=False,
            reservation_expires_at__lte=now,
        ).values_list('id', flat=True)
    )

    released_count = 0
    for oid in expired_ids:
        with transaction.atomic():
            order = (
                Order.objects.select_for_update(skip_locked=True)
                .prefetch_related('items')
                .filter(pk=oid)
                .first()
            )
            if not order:
                continue
            if order.status != 'pending_payment' or order.payment_status == 'paid':
                continue
            if not order.reservation_expires_at or order.reservation_expires_at > timezone.now():
                continue

            release_razorpay_reservation(order, reason='Payment reservation expired')
            from . import coupon_service
            coupon_service.release_coupon_for_order(order)
            order.status = 'cancelled'
            order.cancel_reason = 'Payment reservation expired.'
            order.cancelled_at = timezone.now()
            order.save(update_fields=['status', 'cancel_reason', 'cancelled_at', 'updated_at'])
            OrderStatusHistory.objects.create(
                order=order,
                from_status='pending_payment',
                to_status='cancelled',
                note='Reservation automatically expired due to unpaid timeout.',
            )
            released_count += 1
    return released_count
