from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from ..models import Order, ReturnRequest, ReturnRequestItem
from . import inventory_service


def _get_active_returned_qty(order_item):
    return (
        ReturnRequestItem.objects.filter(
            order_item=order_item,
            return_request__status__in=['requested', 'approved', 'received', 'completed'],
        )
        .aggregate(total=Sum('quantity'))
        .get('total')
        or 0
    )


def create_return_request(order_id, user, reason, items_payload=None):
    """
    Creates an item-level ReturnRequest for a delivered order within the 7-day return window.
    Prevents over-returning and duplicate active requests for the same item quantity.
    """
    cleaned_reason = (reason or '').strip()
    if len(cleaned_reason) < 5:
        raise ValidationError('Please provide a clear reason (at least 5 characters) for your return request.')

    with transaction.atomic():
        order = (
            Order.objects.select_for_update()
            .prefetch_related('items')
            .get(pk=order_id, user=user)
        )

        if order.status != 'delivered':
            raise ValidationError('Returns can only be requested after the order has been delivered.')

        if not order.is_within_return_window:
            raise ValidationError(
                f'The {Order.RETURN_WINDOW_DAYS}-day return window for this order has expired.'
            )

        if order.return_requests.filter(status__in=['requested', 'approved', 'received']).exists():
            raise ValidationError('An active return request is already in progress for this order.')

        order_items_map = {oi.id: oi for oi in order.items.all()}

        # If customer submits without explicit items list (backward-compatible), include all remaining returnable items
        if not items_payload:
            items_payload = []
            for oi in order.items.all():
                remaining = oi.quantity - _get_active_returned_qty(oi)
                if remaining > 0:
                    items_payload.append({'order_item_id': oi.id, 'quantity': remaining})

        if not items_payload:
            raise ValidationError('No eligible item quantities remain to return for this order.')

        validated_lines = []
        seen_ids = set()
        for entry in items_payload:
            try:
                oi_id = int(entry.get('order_item_id'))
                qty = int(entry.get('quantity', 0))
            except (TypeError, ValueError):
                raise ValidationError('Invalid return item or quantity.')

            if oi_id in seen_ids:
                raise ValidationError('Duplicate order item in return request.')
            seen_ids.add(oi_id)

            order_item = order_items_map.get(oi_id)
            if not order_item:
                raise ValidationError('Requested item does not belong to this order.')
            if qty < 1:
                raise ValidationError('Return quantity must be at least 1.')

            already_active = _get_active_returned_qty(order_item)
            if already_active + qty > order_item.quantity:
                available = max(0, order_item.quantity - already_active)
                raise ValidationError(
                    f'Cannot return {qty} unit(s) of "{order_item.product_name}". '
                    f'Only {available} unit(s) eligible for return.'
                )
            validated_lines.append((order_item, qty))

        ret_req = ReturnRequest.objects.create(
            order=order,
            user=user,
            status='requested',
            reason=cleaned_reason,
        )
        for order_item, qty in validated_lines:
            ReturnRequestItem.objects.create(
                return_request=ret_req,
                order_item=order_item,
                quantity=qty,
            )

        order.return_status = 'requested'
        order.return_reason = cleaned_reason
        order.return_requested_at = timezone.now()
        order.save(update_fields=['return_status', 'return_reason', 'return_requested_at', 'updated_at'])
        return ret_req


def decide_return_request(return_request_id, decision, actor, admin_note=''):
    """
    Admin approves or rejects a return request.
    Approval does NOT restore stock — physical receipt & inspection is a separate step.
    """
    decision = (decision or '').strip().lower()
    if decision not in ('approved', 'rejected'):
        raise ValidationError('Decision must be either "approved" or "rejected".')

    with transaction.atomic():
        ret_req = (
            ReturnRequest.objects.select_for_update()
            .select_related('order')
            .get(pk=return_request_id)
        )
        if ret_req.status != 'requested':
            raise ValidationError(f'Return request is already "{ret_req.get_status_display()}".')

        ret_req.status = decision
        ret_req.reviewed_by = actor
        ret_req.reviewed_at = timezone.now()
        ret_req.admin_note = (admin_note or '').strip()
        ret_req.save(update_fields=['status', 'reviewed_by', 'reviewed_at', 'admin_note'])

        order = Order.objects.select_for_update().get(pk=ret_req.order_id)
        order.return_status = decision
        order.save(update_fields=['return_status', 'updated_at'])
        return ret_req


def receive_and_inspect_return(return_request_id, actor, item_decisions, inspection_note=''):
    """
    Records physical receipt & inspection of an approved return request.
    Admin must explicitly specify restock=True or restock=False for each returned item.
    Restores stock ONLY for items with restock=True and never restores twice.
    """
    if not isinstance(item_decisions, list) or not item_decisions:
        raise ValidationError('Provide explicit restock decisions (true/false) for each returned item.')

    decision_map = {}
    for entry in item_decisions:
        try:
            item_id = int(entry.get('return_item_id'))
        except (TypeError, ValueError):
            raise ValidationError('Invalid return_item_id.')
        restock_val = entry.get('restock')
        if not isinstance(restock_val, bool):
            raise ValidationError(f'Explicit boolean "restock" decision is required for item #{item_id}.')
        decision_map[item_id] = restock_val

    with transaction.atomic():
        ret_req = (
            ReturnRequest.objects.select_for_update()
            .select_related('order')
            .prefetch_related('items__order_item')
            .get(pk=return_request_id)
        )
        if ret_req.status != 'approved':
            raise ValidationError(
                'Only approved return requests can be marked as physically received and inspected.'
            )

        req_items = list(ret_req.items.all())
        for r_item in req_items:
            if r_item.id not in decision_map:
                raise ValidationError(
                    f'Missing explicit restock decision for "{r_item.order_item.product_name}".'
                )

        now = timezone.now()
        note_text = (inspection_note or '').strip()
        for r_item in req_items:
            restock_choice = decision_map[r_item.id]
            r_item.restock = restock_choice
            r_item.save(update_fields=['restock'])
            if restock_choice:
                inventory_service.restock_return_item(
                    r_item,
                    actor=actor,
                    reason=note_text or f'Return #{ret_req.id} inspected & restocked',
                )

        ret_req.status = 'completed'
        ret_req.received_by = actor
        ret_req.received_at = now
        ret_req.completed_at = now
        ret_req.inspection_note = note_text
        ret_req.save(
            update_fields=[
                'status',
                'received_by',
                'received_at',
                'completed_at',
                'inspection_note',
            ]
        )

        order = Order.objects.select_for_update().get(pk=ret_req.order_id)
        order.return_status = 'completed'
        order.save(update_fields=['return_status', 'updated_at'])
        return ret_req
