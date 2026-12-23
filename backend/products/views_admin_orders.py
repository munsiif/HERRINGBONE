from datetime import datetime, time
from django.db.models import Q, Sum
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from accounts.permissions import IsAdminUser
from .models import Order, ReturnRequest
from .serializers_admin import (
    AdminOrderDetailSerializer,
    AdminOrderListSerializer,
    AdminReturnRequestSerializer,
)
from .services import inventory_service, order_service, return_service
from .views_admin import CatalogPagination


ORDER_SORT_MAP = {
    'newest': '-created_at',
    'oldest': 'created_at',
    'amount_desc': '-total_amount',
    'amount_asc': 'total_amount',
}


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_order_list(request):
    inventory_service.release_expired_razorpay_reservations()

    search = (request.query_params.get('search') or '').strip()
    status_filter = (request.query_params.get('status') or '').strip()
    payment_status = (request.query_params.get('payment_status') or '').strip()
    date_from = (request.query_params.get('date_from') or '').strip()
    date_to = (request.query_params.get('date_to') or '').strip()
    sort_key = (request.query_params.get('sort') or 'newest').strip()

    orders = (
        Order.objects.select_related('user')
        .prefetch_related('items')
        .annotate(annotated_item_count=Sum('items__quantity'))
    )

    if search:
        clean_num = search.upper().replace('HB-', '').lstrip('#')
        digits_only = ''.join(ch for ch in clean_num.split('-')[-1] if ch.isdigit())
        query = (
            Q(user__email__icontains=search)
            | Q(user__first_name__icontains=search)
            | Q(user__last_name__icontains=search)
            | Q(shipping_full_name__icontains=search)
            | Q(shipping_phone__icontains=search)
        )
        if digits_only:
            query |= Q(id=int(digits_only))
        orders = orders.filter(query)

    if status_filter and status_filter != 'all':
        orders = orders.filter(status=status_filter)

    if payment_status and payment_status != 'all':
        orders = orders.filter(payment_status=payment_status)

    if date_from:
        parsed_from = parse_date(date_from)
        if not parsed_from:
            return Response(
                {'error': 'Invalid date_from format. Use YYYY-MM-DD.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        start_dt = timezone.make_aware(datetime.combine(parsed_from, time.min))
        orders = orders.filter(created_at__gte=start_dt)

    if date_to:
        parsed_to = parse_date(date_to)
        if not parsed_to:
            return Response(
                {'error': 'Invalid date_to format. Use YYYY-MM-DD.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        end_dt = timezone.make_aware(datetime.combine(parsed_to, time.max))
        orders = orders.filter(created_at__lte=end_dt)

    order_by = ORDER_SORT_MAP.get(sort_key, '-created_at')
    orders = orders.order_by(order_by)

    paginator = CatalogPagination()
    page = paginator.paginate_queryset(orders, request)
    serializer = AdminOrderListSerializer(page, many=True, context={'request': request})
    return paginator.get_paginated_response(serializer.data)


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_order_detail(request, order_id):
    try:
        order = (
            Order.objects.select_related('user', 'payment_confirmed_by')
            .prefetch_related(
                'items__product__images',
                'status_history__changed_by',
                'return_requests__items__order_item',
                'return_requests__reviewed_by',
                'return_requests__received_by',
            )
            .get(pk=order_id)
        )
    except Order.DoesNotExist:
        return Response({'error': 'Order not found.'}, status=status.HTTP_404_NOT_FOUND)

    return Response(AdminOrderDetailSerializer(order, context={'request': request}).data)


@api_view(['PATCH'])
@permission_classes([IsAdminUser])
def admin_order_status_update(request, order_id):
    new_status = request.data.get('status')
    note = request.data.get('note', '')
    cancel_reason = request.data.get('cancel_reason', '')

    try:
        order = order_service.transition_order_status(
            order_id=order_id,
            new_status=new_status,
            actor=request.user,
            note=note,
            cancel_reason=cancel_reason,
        )
    except Order.DoesNotExist:
        return Response({'error': 'Order not found.'}, status=status.HTTP_404_NOT_FOUND)
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

    order = (
        Order.objects.select_related('user', 'payment_confirmed_by')
        .prefetch_related(
            'items__product__images',
            'status_history__changed_by',
            'return_requests__items__order_item',
        )
        .get(pk=order.pk)
    )
    return Response({
        'message': f'Order status updated to {order.get_status_display()}.',
        'order': AdminOrderDetailSerializer(order, context={'request': request}).data,
    })


@api_view(['POST'])
@permission_classes([IsAdminUser])
def admin_order_confirm_cod_payment(request, order_id):
    note = request.data.get('note', '')
    try:
        order = order_service.confirm_cod_payment(order_id=order_id, actor=request.user, note=note)
    except Order.DoesNotExist:
        return Response({'error': 'Order not found.'}, status=status.HTTP_404_NOT_FOUND)
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

    order = Order.objects.select_related('user').prefetch_related('items', 'status_history__changed_by').get(pk=order.pk)
    return Response({
        'message': 'COD payment collection confirmed.',
        'order': AdminOrderDetailSerializer(order, context={'request': request}).data,
    })


@api_view(['POST'])
@permission_classes([IsAdminUser])
def admin_order_confirm_refund(request, order_id):
    refund_reference = request.data.get('refund_reference', '')
    note = request.data.get('note', '')
    try:
        order = order_service.confirm_razorpay_refund(
            order_id=order_id,
            actor=request.user,
            refund_reference=refund_reference,
            note=note,
        )
    except Order.DoesNotExist:
        return Response({'error': 'Order not found.'}, status=status.HTTP_404_NOT_FOUND)
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

    order = Order.objects.select_related('user').prefetch_related('items', 'status_history__changed_by').get(pk=order.pk)
    return Response({
        'message': 'Refund confirmation recorded.',
        'order': AdminOrderDetailSerializer(order, context={'request': request}).data,
    })


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_return_list(request):
    status_filter = (request.query_params.get('status') or '').strip()
    search = (request.query_params.get('search') or '').strip()

    returns = (
        ReturnRequest.objects.select_related('order', 'user', 'reviewed_by', 'received_by')
        .prefetch_related('items__order_item')
        .order_by('-requested_at')
    )

    if status_filter and status_filter != 'all':
        returns = returns.filter(status=status_filter)

    if search:
        clean_num = search.upper().replace('HB-', '').lstrip('#')
        digits_only = ''.join(ch for ch in clean_num.split('-')[-1] if ch.isdigit())
        query = (
            Q(user__email__icontains=search)
            | Q(user__first_name__icontains=search)
            | Q(user__last_name__icontains=search)
            | Q(reason__icontains=search)
        )
        if digits_only:
            query |= Q(order_id=int(digits_only)) | Q(id=int(digits_only))
        returns = returns.filter(query)

    paginator = CatalogPagination()
    page = paginator.paginate_queryset(returns, request)
    serializer = AdminReturnRequestSerializer(page, many=True)
    return paginator.get_paginated_response(serializer.data)


@api_view(['PATCH'])
@permission_classes([IsAdminUser])
def admin_return_decision(request, return_id):
    decision = request.data.get('decision')
    admin_note = request.data.get('admin_note', '')

    try:
        ret_req = return_service.decide_return_request(
            return_request_id=return_id,
            decision=decision,
            actor=request.user,
            admin_note=admin_note,
        )
    except ReturnRequest.DoesNotExist:
        return Response({'error': 'Return request not found.'}, status=status.HTTP_404_NOT_FOUND)
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

    return Response({
        'message': f'Return request {ret_req.get_status_display().lower()}.',
        'return_request': AdminReturnRequestSerializer(ret_req).data,
    })


@api_view(['POST'])
@permission_classes([IsAdminUser])
def admin_return_receive(request, return_id):
    item_decisions = request.data.get('items', [])
    inspection_note = request.data.get('inspection_note', '')

    try:
        ret_req = return_service.receive_and_inspect_return(
            return_request_id=return_id,
            actor=request.user,
            item_decisions=item_decisions,
            inspection_note=inspection_note,
        )
    except ReturnRequest.DoesNotExist:
        return Response({'error': 'Return request not found.'}, status=status.HTTP_404_NOT_FOUND)
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

    return Response({
        'message': 'Return receipt & inspection recorded.',
        'return_request': AdminReturnRequestSerializer(ret_req).data,
    })
