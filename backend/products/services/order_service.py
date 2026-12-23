from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from ..models import Order, OrderStatusHistory
from . import coupon_service, inventory_service

ALLOWED_TRANSITIONS = {
    'pending_payment': ['confirmed', 'cancelled'],
    'placed': ['confirmed', 'cancelled'],
    'confirmed': ['shipped', 'cancelled'],
    'shipped': ['out_for_delivery'],
    'out_for_delivery': ['delivered'],
    'delivered': [],
    'cancelled': [],
}


def get_allowed_admin_transitions(order):
    """Returns the list of target statuses an admin is permitted to transition this order into."""
    candidates = list(ALLOWED_TRANSITIONS.get(order.status, []))
    if (
        order.status == 'pending_payment'
        and order.payment_method == 'razorpay'
        and order.payment_status != 'paid'
        and 'confirmed' in candidates
    ):
        candidates.remove('confirmed')
    return candidates


def transition_order_status(order_id, new_status, actor, note='', cancel_reason=''):
    """Centralized, atomic order status transition enforcing business and payment rules."""
    new_status = (new_status or '').strip()
    valid_statuses = dict(Order.STATUS_CHOICES)
    if new_status not in valid_statuses:
        raise ValidationError(f'Invalid order status "{new_status}".')

    with transaction.atomic():
        order = (
            Order.objects.select_for_update()
            .prefetch_related('items')
            .get(pk=order_id)
        )
        old_status = order.status

        if new_status == old_status:
            raise ValidationError(f'Order is already in "{order.get_status_display()}" status.')

        permitted = ALLOWED_TRANSITIONS.get(old_status, [])
        if new_status not in permitted:
            raise ValidationError(
                f'Transition from "{order.get_status_display()}" to "{valid_statuses[new_status]}" is not permitted.'
            )

        if old_status == 'pending_payment' and new_status == 'confirmed':
            if order.payment_method == 'razorpay' and order.payment_status != 'paid':
                raise ValidationError(
                    'Unpaid Razorpay orders cannot be manually confirmed. Payment must be verified first.'
                )

        update_fields = ['status', 'updated_at']
        order.status = new_status

        if new_status == 'cancelled':
            reason_text = (cancel_reason or note or 'Cancelled by admin').strip()
            inventory_service.restore_for_cancellation(order, reason=reason_text, actor=actor)
            coupon_service.release_coupon_for_order(order)
            order.cancelled_at = timezone.now()
            order.cancel_reason = reason_text
            update_fields.extend(['cancelled_at', 'cancel_reason'])

            if order.payment_method == 'razorpay' and order.payment_status == 'paid':
                order.payment_status = 'refund_pending'
                order.refund_initiated_at = timezone.now()
                order.refund_note = (
                    'Refund initiated upon pre-shipment cancellation. Awaiting payment gateway confirmation.'
                )
                update_fields.extend(['payment_status', 'refund_initiated_at', 'refund_note'])

        elif new_status == 'delivered':
            order.delivered_at = timezone.now()
            update_fields.append('delivered_at')

        order.save(update_fields=update_fields)

        OrderStatusHistory.objects.create(
            order=order,
            from_status=old_status,
            to_status=new_status,
            changed_by=actor,
            note=(note or cancel_reason or '').strip(),
        )
        return order


def confirm_cod_payment(order_id, actor, note=''):
    """Explicitly records COD cash collection without conflating it with order delivery status."""
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order_id)

        if order.payment_method != 'cod':
            raise ValidationError('Payment collection confirmation is only applicable to COD orders.')
        if order.status == 'cancelled':
            raise ValidationError('Cannot confirm payment for a cancelled order.')
        if order.payment_status == 'paid':
            raise ValidationError('COD payment has already been confirmed.')

        order.payment_status = 'paid'
        order.payment_confirmed_at = timezone.now()
        order.payment_confirmed_by = actor
        order.save(update_fields=['payment_status', 'payment_confirmed_at', 'payment_confirmed_by', 'updated_at'])

        OrderStatusHistory.objects.create(
            order=order,
            from_status=order.status,
            to_status=order.status,
            changed_by=actor,
            note=f'COD payment collection confirmed. {note}'.strip(),
        )
        return order


def confirm_razorpay_refund(order_id, actor, refund_reference, note=''):
    """Marks a refund_pending Razorpay order as refunded only after gateway refund reference is recorded."""
    ref = (refund_reference or '').strip()
    if not ref:
        raise ValidationError('Gateway refund reference ID is required to mark a refund as completed.')

    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order_id)

        if order.payment_method != 'razorpay':
            raise ValidationError('Gateway refund confirmation applies only to Razorpay orders.')
        if order.payment_status != 'refund_pending':
            raise ValidationError('Order does not have a pending refund.')

        order.payment_status = 'refunded'
        order.refund_reference = ref
        order.refund_completed_at = timezone.now()
        if note:
            order.refund_note = note.strip()
        order.save(
            update_fields=[
                'payment_status',
                'refund_reference',
                'refund_completed_at',
                'refund_note',
                'updated_at',
            ]
        )

        OrderStatusHistory.objects.create(
            order=order,
            from_status=order.status,
            to_status=order.status,
            changed_by=actor,
            note=f'Razorpay refund confirmed (Ref: {ref}). {note}'.strip(),
        )
        return order
