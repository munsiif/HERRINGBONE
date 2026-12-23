from datetime import timedelta
from decimal import Decimal, ROUND_HALF_UP
import razorpay
from django.conf import settings
from django.db import transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from accounts.models import Address
from accounts.permissions import IsCustomerUser
from .models import CartItem, Product, Order, OrderItem, OrderStatusHistory, Coupon
from .serializers import OrderSerializer
from .services import coupon_service, inventory_service, return_service
from store_settings.services import get_checkout_settings
from io import BytesIO
from django.http import HttpResponse
from django.db.models import Q
from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle



FREE_SHIPPING_THRESHOLD = Decimal('2999.00')
STANDARD_SHIPPING_FEE = Decimal('149.00')
GST_RATE = Decimal('0.05')  # 5% GST


def _get_razorpay_client():
    if not settings.RAZORPAY_KEY_ID or not settings.RAZORPAY_KEY_SECRET:
        return None
    return razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))


class CouponPreviewThrottle(ScopedRateThrottle):
    scope = 'coupon'


def _compute_totals(subtotal, coupon_code='', user=None, cart_lines=None, lock=False):
    cfg = get_checkout_settings()
    free_shipping_threshold = cfg['free_shipping_threshold']
    standard_shipping_fee = cfg['standard_shipping_charge']
    tax_rate = cfg['tax_rate'] if cfg['tax_enabled'] else Decimal('0.00')
    tax_inclusive = cfg['tax_inclusive']

    coupon, discount_amount, waives_shipping, coupon_error = coupon_service.evaluate_coupon_for_cart(
        code=coupon_code,
        user=user,
        cart_lines=cart_lines or [],
        lock=lock,
    )
    discounted_subtotal = max(Decimal('0.00'), subtotal - discount_amount)

    if waives_shipping or discounted_subtotal >= free_shipping_threshold or discounted_subtotal == Decimal('0.00'):
        shipping_charge = Decimal('0.00')
    else:
        shipping_charge = standard_shipping_fee

    if tax_inclusive and tax_rate > Decimal('0.00'):
        tax_amount = (discounted_subtotal - (discounted_subtotal / (Decimal('1.00') + tax_rate))).quantize(
            Decimal('0.01'), rounding=ROUND_HALF_UP
        )
        total_amount = (discounted_subtotal + shipping_charge).quantize(
            Decimal('0.01'), rounding=ROUND_HALF_UP
        )
    else:
        tax_amount = (discounted_subtotal * tax_rate).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        total_amount = (discounted_subtotal + shipping_charge + tax_amount).quantize(
            Decimal('0.01'), rounding=ROUND_HALF_UP
        )

    return {
        'coupon': coupon,
        'coupon_code': coupon.code if coupon else '',
        'coupon_error': coupon_error,
        'waives_shipping': waives_shipping,
        'subtotal': subtotal.quantize(Decimal('0.01')),
        'discount_amount': discount_amount.quantize(Decimal('0.01')),
        'shipping_charge': shipping_charge,
        'tax_amount': tax_amount,
        'total_amount': total_amount,
        'free_shipping_threshold': free_shipping_threshold,
    }


def _build_razorpay_payload(order, user):
    client = _get_razorpay_client()
    if not client:
        return None, 'Razorpay payment gateway is not configured on the server.'

    amount_paise = int((order.total_amount * Decimal('100')).to_integral_value(rounding=ROUND_HALF_UP))
    rzp_order = client.order.create({
        'amount': amount_paise,
        'currency': 'INR',
        'receipt': f'herringbone_order_{order.id}',
        'payment_capture': 1,
    })

    order.razorpay_order_id = rzp_order['id']
    order.payment_status = 'pending'
    order.save(update_fields=['razorpay_order_id', 'payment_status', 'updated_at'])

    return {
        'key_id': settings.RAZORPAY_KEY_ID,
        'razorpay_order_id': rzp_order['id'],
        'amount': amount_paise,
        'currency': 'INR',
        'name': 'HERRINGBONE',
        'description': f'Order #{order.id}',
        'prefill': {
            'name': order.shipping_full_name,
            'email': user.email,
            'contact': order.shipping_phone,
        },
    }, None


@api_view(['POST'])
@permission_classes([IsCustomerUser])
@throttle_classes([CouponPreviewThrottle])
def checkout_preview(request):
    """Returns authoritative item breakdown, coupon validation, shipping, GST, and payable total."""
    coupon_code = (request.data.get('coupon_code') or '').strip()

    cart_items = list(
        CartItem.objects.filter(user=request.user)
        .select_related('product', 'product__category')
        .prefetch_related('product__images')
        .order_by('id')
    )

    if not cart_items:
        return Response({'error': 'Your shopping bag is empty.'}, status=status.HTTP_400_BAD_REQUEST)

    items_payload = []
    cart_lines = []
    subtotal = Decimal('0.00')
    has_invalid = False

    for item in cart_items:
        p = item.product
        unit_price = p.get_effective_price()
        line_total = unit_price * item.quantity
        subtotal += line_total
        cart_lines.append({'product': p, 'quantity': item.quantity, 'line_total': line_total})

        invalid_reason = ''
        if p.is_deleted or not p.is_published or p.category.is_deleted:
            invalid_reason = 'No longer available.'
        elif p.stock < item.quantity:
            invalid_reason = f'Only {p.stock} left in stock.' if p.stock > 0 else 'Out of stock.'

        if invalid_reason:
            has_invalid = True

        first_img = p.images.first()
        image_url = (
            request.build_absolute_uri(first_img.image.url)
            if first_img and first_img.image
            else None
        )

        items_payload.append({
            'id': item.id,
            'product_id': p.id,
            'name': p.name,
            'slug': p.slug,
            'selected_size': item.selected_size,
            'selected_color': item.selected_color,
            'quantity': item.quantity,
            'unit_price': str(unit_price),
            'item_total': str(line_total),
            'image_url': image_url,
            'is_valid': invalid_reason == '',
            'invalid_reason': invalid_reason,
        })

    totals = _compute_totals(subtotal, coupon_code, user=request.user, cart_lines=cart_lines, lock=False)

    return Response({
        'items': items_payload,
        'can_checkout': not has_invalid,
        'coupon_code': totals['coupon_code'],
        'coupon_error': totals['coupon_error'],
        'waives_shipping': totals['waives_shipping'],
        'subtotal': str(totals['subtotal']),
        'discount_amount': str(totals['discount_amount']),
        'shipping_charge': str(totals['shipping_charge']),
        'tax_amount': str(totals['tax_amount']),
        'total_amount': str(totals['total_amount']),
        'free_shipping_threshold': str(totals['free_shipping_threshold']),
    })


@api_view(['POST'])
@permission_classes([IsCustomerUser])
def checkout(request):
    """Creates an Order for COD or initializes a Razorpay order atomically."""
    address_id = request.data.get('address_id')
    payment_method = (request.data.get('payment_method') or 'cod').strip().lower()
    coupon_code = (request.data.get('coupon_code') or '').strip()

    if payment_method not in ('cod', 'razorpay'):
        return Response(
            {'error': 'Invalid payment method selected.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    cfg = get_checkout_settings()
    if payment_method == 'cod' and not cfg['cod_enabled']:
        return Response(
            {'error': 'Cash on Delivery is currently disabled.'},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if payment_method == 'razorpay' and not cfg['online_payment_enabled']:
        return Response(
            {'error': 'Online payment is currently disabled.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if address_id:
        address = Address.objects.filter(id=address_id, user=request.user).first()
    else:
        address = (
            Address.objects.filter(user=request.user, is_default=True).first()
            or Address.objects.filter(user=request.user).first()
        )

    if not address:
        return Response(
            {'error': 'Please select or add a shipping address before checking out.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    with transaction.atomic():
        cart_items = list(
            CartItem.objects.filter(user=request.user)
            .select_related('product', 'product__category')
            .order_by('id')
        )

        if not cart_items:
            return Response(
                {'error': 'Your shopping bag is empty.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        validation_errors = []
        order_lines = []
        subtotal = Decimal('0.00')

        for item in cart_items:
            product = (
                Product.objects.select_related('category')
                .prefetch_related('images')
                .filter(id=item.product_id)
                .first()
            )

            if not product or product.is_deleted or not product.is_published or product.category.is_deleted:
                validation_errors.append(f'"{item.product.name}" is no longer available.')
                continue

            if item.quantity < 1 or item.quantity > CartItem.MAX_QTY_PER_ITEM:
                validation_errors.append(f'Invalid quantity for "{product.name}".')
                continue

            try:
                variant = inventory_service.resolve_variant_for_product(
                    product,
                    item.selected_size,
                    item.selected_color,
                )
            except ValidationError as exc:
                validation_errors.append(str(exc.detail[0] if isinstance(exc.detail, list) else exc.detail))
                continue

            if variant.stock_quantity < item.quantity:
                msg = (
                    f'"{product.name}" is out of stock.'
                    if variant.stock_quantity == 0
                    else f'Only {variant.stock_quantity} unit(s) of "{product.name}" left in stock.'
                )
                validation_errors.append(msg)
                continue

            first_img = product.images.first()
            img_snapshot = first_img.image.name if first_img and first_img.image else ''

            unit_price = product.get_effective_price()
            line_total = unit_price * item.quantity
            subtotal += line_total
            order_lines.append((
                product,
                variant,
                img_snapshot,
                item.quantity,
                item.selected_size or variant.size,
                item.selected_color or variant.color,
                unit_price,
                line_total,
            ))

        if validation_errors:
            return Response(
                {'error': validation_errors[0], 'details': validation_errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        cart_lines = [
            {'product': prod, 'quantity': qty, 'line_total': line_tot}
            for prod, _, _, qty, _, _, _, line_tot in order_lines
        ]
        totals = _compute_totals(subtotal, coupon_code, user=request.user, cart_lines=cart_lines, lock=True)
        if coupon_code and totals['coupon_error']:
            return Response({'error': totals['coupon_error']}, status=status.HTTP_400_BAD_REQUEST)

        initial_status = 'placed' if payment_method == 'cod' else 'pending_payment'
        reservation_minutes = getattr(settings, 'RAZORPAY_RESERVATION_MINUTES', 30)
        reservation_expires_at = (
            timezone.now() + timedelta(minutes=reservation_minutes)
            if payment_method == 'razorpay'
            else None
        )

        order = Order.objects.create(
            user=request.user,
            shipping_full_name=address.full_name,
            shipping_phone=address.phone,
            shipping_street=address.street_address,
            shipping_city=address.city,
            shipping_state=address.state,
            shipping_postal_code=address.postal_code,
            shipping_country=address.country,
            subtotal=totals['subtotal'],
            discount_amount=totals['discount_amount'],
            shipping_charge=totals['shipping_charge'],
            tax_amount=totals['tax_amount'],
            total_amount=totals['total_amount'],
            coupon_code=totals['coupon_code'],
            status=initial_status,
            payment_method=payment_method,
            payment_status='pending',
            reservation_expires_at=reservation_expires_at,
        )

        for product, variant, img_snapshot, qty, sel_size, sel_color, unit_price, line_total in order_lines:
            OrderItem.objects.create(
                order=order,
                product=product,
                variant=variant,
                product_name=product.name,
                sku=variant.sku,
                product_image=img_snapshot,
                selected_size=sel_size,
                selected_color=sel_color,
                unit_price=unit_price,
                quantity=qty,
                line_total=line_total,
            )

        try:
            if payment_method == 'cod':
                inventory_service.deduct_for_cod_order(order, actor=request.user)
            else:
                inventory_service.reserve_for_razorpay_order(order, actor=request.user)
        except ValidationError as exc:
            raise exc

        OrderStatusHistory.objects.create(
            order=order,
            from_status='',
            to_status=initial_status,
            changed_by=request.user,
            note=f'Order created via {payment_method.upper()}.',
        )

        if totals['coupon']:
            coupon_service.redeem_coupon_for_order(
                coupon=totals['coupon'],
                user=request.user,
                order=order,
                discount_amount=totals['discount_amount'],
            )

        CartItem.objects.filter(user=request.user).delete()

        razorpay_data = None
        if payment_method == 'razorpay':
            razorpay_data, rzp_err = _build_razorpay_payload(order, request.user)
            if rzp_err:
                raise ValueError(rzp_err)

    return Response(
        {
            'message': 'Order created successfully.',
            'order': OrderSerializer(order).data,
            'razorpay': razorpay_data,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(['POST'])
@permission_classes([IsCustomerUser])
def verify_razorpay_payment(request):
    """Verifies Razorpay signature, confirms stock reservation, and marks the order as paid & confirmed."""
    order_id = request.data.get('order_id')
    razorpay_order_id = request.data.get('razorpay_order_id', '')
    razorpay_payment_id = request.data.get('razorpay_payment_id', '')
    razorpay_signature = request.data.get('razorpay_signature', '')

    client = _get_razorpay_client()
    if not client:
        return Response(
            {'error': 'Razorpay gateway is not configured.'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    with transaction.atomic():
        order = get_object_or_404(
            Order.objects.select_for_update().prefetch_related('items'),
            id=order_id,
            user=request.user,
        )

        if order.payment_status == 'paid':
            return Response({
                'message': 'Payment already verified.',
                'order': OrderSerializer(order, context={'request': request}).data,
            })

        if order.status == 'cancelled':
            return Response(
                {'error': 'This order was cancelled or expired and cannot be confirmed.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if order.razorpay_order_id != razorpay_order_id:
            return Response(
                {'error': 'Order mismatch during payment verification.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            client.utility.verify_payment_signature({
                'razorpay_order_id': razorpay_order_id,
                'razorpay_payment_id': razorpay_payment_id,
                'razorpay_signature': razorpay_signature,
            })
        except razorpay.errors.SignatureVerificationError:
            inventory_service.release_razorpay_reservation(
                order, reason='Razorpay signature verification failed', actor=request.user
            )
            order.payment_status = 'failed'
            order.save(update_fields=['payment_status', 'updated_at'])
            return Response(
                {
                    'error': 'Payment signature verification failed.',
                    'order': OrderSerializer(order, context={'request': request}).data,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        inventory_service.confirm_razorpay_reservation(order, actor=request.user)
        coupon_service.confirm_coupon_for_order(order)
        old_status = order.status
        order.razorpay_payment_id = razorpay_payment_id
        order.razorpay_signature = razorpay_signature
        order.payment_status = 'paid'
        order.payment_confirmed_at = timezone.now()
        order.status = 'confirmed'
        order.save(update_fields=[
            'razorpay_payment_id',
            'razorpay_signature',
            'payment_status',
            'payment_confirmed_at',
            'status',
            'updated_at',
        ])
        OrderStatusHistory.objects.create(
            order=order,
            from_status=old_status,
            to_status='confirmed',
            changed_by=request.user,
            note=f'Razorpay payment verified ({razorpay_payment_id}).',
        )

    return Response({
        'message': 'Payment verified and order confirmed.',
        'order': OrderSerializer(order, context={'request': request}).data,
    })


@api_view(['POST'])
@permission_classes([IsCustomerUser])
def mark_payment_failed(request):
    """Records a failed/cancelled payment attempt and releases reserved stock."""
    order_id = request.data.get('order_id')

    with transaction.atomic():
        order = get_object_or_404(
            Order.objects.select_for_update().prefetch_related('items'),
            id=order_id,
            user=request.user,
        )

        if order.payment_status != 'paid' and order.status == 'pending_payment':
            inventory_service.release_razorpay_reservation(
                order, reason='Payment failed or abandoned by customer', actor=request.user
            )
            coupon_service.release_coupon_for_order(order)
            order.payment_status = 'failed'
            order.save(update_fields=['payment_status', 'updated_at'])

    return Response({
        'message': 'Payment failure recorded.',
        'order': OrderSerializer(order, context={'request': request}).data,
    })


@api_view(['POST'])
@permission_classes([IsCustomerUser])
def retry_razorpay_payment(request, order_id):
    """Creates a fresh Razorpay order for an existing unpaid order without duplicating the order."""
    with transaction.atomic():
        order = get_object_or_404(
            Order.objects.select_for_update().prefetch_related('items'),
            id=order_id,
            user=request.user,
        )

        if order.payment_method != 'razorpay':
            return Response(
                {'error': 'Only online Razorpay orders can be retried.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if order.payment_status == 'paid':
            return Response(
                {'error': 'This order is already paid.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if order.status == 'cancelled':
            return Response(
                {'error': 'Cancelled orders cannot be paid.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            inventory_service.ensure_reserved_for_retry(order, actor=request.user)
        except ValidationError as exc:
            msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
            return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

        reservation_minutes = getattr(settings, 'RAZORPAY_RESERVATION_MINUTES', 30)
        order.reservation_expires_at = timezone.now() + timedelta(minutes=reservation_minutes)
        order.save(update_fields=['reservation_expires_at', 'updated_at'])

        razorpay_data, rzp_err = _build_razorpay_payload(order, request.user)
        if rzp_err:
            return Response({'error': rzp_err}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    return Response({
        'order': OrderSerializer(order, context={'request': request}).data,
        'razorpay': razorpay_data,
    })


@api_view(['GET'])
@permission_classes([IsCustomerUser])
def order_list(request):
    """Lists user orders with search by order ID, order number, product name, or status."""
    search = (request.query_params.get('search') or '').strip()
    status_filter = (request.query_params.get('status') or '').strip().lower()

    orders = Order.objects.filter(user=request.user).prefetch_related('items__product__images')

    if status_filter and status_filter != 'all':
        if status_filter == 'pending':
            orders = orders.filter(status__in=['placed', 'pending_payment'])
        else:
            orders = orders.filter(status=status_filter)

    if search:
        clean_num = search.upper().replace('HB-', '').lstrip('#')
        digits_only = ''.join(ch for ch in clean_num.split('-')[-1] if ch.isdigit())
        query = (
            Q(items__product_name__icontains=search)
            | Q(status__icontains=search)
            | Q(shipping_city__icontains=search)
        )
        if digits_only:
            query |= Q(id=int(digits_only))
        orders = orders.filter(query).distinct()

    return Response(OrderSerializer(orders, many=True, context={'request': request}).data)


@api_view(['GET'])
@permission_classes([IsCustomerUser])
def order_detail(request, order_id):
    order = get_object_or_404(
        Order.objects.prefetch_related('items__product__images'),
        id=order_id,
        user=request.user,
    )
    return Response(OrderSerializer(order, context={'request': request}).data)


@api_view(['POST'])
@permission_classes([IsCustomerUser])
def cancel_order(request, order_id):
    """Cancels an eligible order (pending/confirmed), saves optional reason, and restores stock idempotently."""
    reason = (request.data.get('reason') or '').strip()

    with transaction.atomic():
        order = get_object_or_404(
            Order.objects.select_for_update().prefetch_related('items'),
            id=order_id,
            user=request.user,
        )

        if not order.can_cancel:
            return Response(
                {'error': f'Orders in "{order.get_status_display()}" status cannot be cancelled.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        old_status = order.status
        inventory_service.restore_for_cancellation(
            order, reason=reason or 'Cancelled by customer', actor=request.user
        )
        coupon_service.release_coupon_for_order(order)

        update_fields = ['status', 'cancel_reason', 'cancelled_at', 'updated_at']
        order.status = 'cancelled'
        order.cancel_reason = reason
        order.cancelled_at = timezone.now()

        if order.payment_method == 'razorpay' and order.payment_status == 'paid':
            order.payment_status = 'refund_pending'
            order.refund_initiated_at = timezone.now()
            order.refund_note = 'Refund initiated upon customer cancellation.'
            update_fields.extend(['payment_status', 'refund_initiated_at', 'refund_note'])

        order.save(update_fields=update_fields)
        OrderStatusHistory.objects.create(
            order=order,
            from_status=old_status,
            to_status='cancelled',
            changed_by=request.user,
            note=reason or 'Cancelled by customer.',
        )

    return Response({
        'message': 'Order cancelled successfully.',
        'order': OrderSerializer(order, context={'request': request}).data,
    })


@api_view(['POST'])
@permission_classes([IsCustomerUser])
def request_order_return(request, order_id):
    """Submits a return request for a delivered order within the 7-day return window."""
    reason = request.data.get('reason', '')
    items_payload = request.data.get('items')

    try:
        ret_req = return_service.create_return_request(
            order_id=order_id,
            user=request.user,
            reason=reason,
            items_payload=items_payload,
        )
    except Order.DoesNotExist:
        return Response({'error': 'Order not found.'}, status=status.HTTP_404_NOT_FOUND)
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

    order = Order.objects.prefetch_related('items__product__images').get(pk=order_id)
    return Response({
        'message': 'Return request submitted successfully.',
        'return_request_id': ret_req.id,
        'order': OrderSerializer(order, context={'request': request}).data,
    })


@api_view(['GET'])
@permission_classes([IsCustomerUser])
def download_order_invoice(request, order_id):
    """Generates and streams a printable GST tax invoice PDF for the customer's order."""
    order = get_object_or_404(
        Order.objects.prefetch_related('items'),
        id=order_id,
        user=request.user,
    )

    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
    )

    styles = getSampleStyleSheet()
    navy = colors.HexColor('#14213D')
    sand = colors.HexColor('#F6F4EF')
    muted = colors.HexColor('#5A6275')

    title_style = ParagraphStyle(
        'HBTitle',
        parent=styles['Heading1'],
        fontName='Helvetica-Bold',
        fontSize=20,
        textColor=navy,
        spaceAfter=2,
    )
    sub_style = ParagraphStyle(
        'HBSub',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        textColor=muted,
        spaceAfter=14,
    )
    section_style = ParagraphStyle(
        'HBSection',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=10,
        textColor=navy,
        spaceBefore=8,
        spaceAfter=4,
    )
    normal_style = ParagraphStyle(
        'HBNormal',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9.5,
        leading=13,
        textColor=colors.HexColor('#1F2430'),
    )

    elements = [
        Paragraph('HERRINGBONE', title_style),
        Paragraph('SAVILE ROW & MILANO MENSWEAR · TAX INVOICE', sub_style),
    ]

    meta_data = [
        [
            Paragraph(f'<b>Invoice / Order ID:</b> {order.order_number}', normal_style),
            Paragraph(f'<b>Order Date:</b> {order.created_at.strftime("%d %b %Y, %I:%M %p")}', normal_style),
        ],
        [
            Paragraph(f'<b>Order Status:</b> {order.get_status_display()}', normal_style),
            Paragraph(
                f'<b>Payment:</b> {order.get_payment_method_display()} ({order.get_payment_status_display()})',
                normal_style,
            ),
        ],
    ]
    meta_table = Table(meta_data, colWidths=[87 * mm, 87 * mm])
    meta_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), sand),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor('#D8D2C5')),
        ('INNERGRID', (0, 0), (-1, -1), 0.25, colors.HexColor('#E5E0D5')),
        ('PADDING', (0, 0), (-1, -1), 8),
    ]))
    elements.extend([meta_table, Spacer(1, 10)])

    elements.append(Paragraph('BILLED & SHIPPED TO', section_style))
    elements.append(Paragraph(
        f'{order.shipping_full_name}<br/>'
        f'{order.shipping_street}<br/>'
        f'{order.shipping_city}, {order.shipping_state} {order.shipping_postal_code}, {order.shipping_country}<br/>'
        f'Tel: {order.shipping_phone} · Email: {request.user.email}',
        normal_style,
    ))
    elements.append(Spacer(1, 14))

    table_rows = [['ITEM DESCRIPTION', 'VARIANT', 'QTY', 'UNIT PRICE', 'TOTAL']]
    for item in order.items.all():
        variant = ' / '.join(filter(None, [item.selected_size, item.selected_color])) or 'Standard'
        table_rows.append([
            item.product_name,
            variant,
            str(item.quantity),
            f'INR {item.unit_price:,.2f}',
            f'INR {item.line_total:,.2f}',
        ])

    items_table = Table(table_rows, colWidths=[68 * mm, 32 * mm, 16 * mm, 29 * mm, 29 * mm])
    items_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), navy),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 8.5),
        ('FONTSIZE', (0, 1), (-1, -1), 9),
        ('ALIGN', (2, 0), (-1, -1), 'RIGHT'),
        ('GRID', (0, 0), (-1, -1), 0.4, colors.HexColor('#D8D2C5')),
        ('PADDING', (0, 0), (-1, -1), 7),
    ]))
    elements.extend([items_table, Spacer(1, 10)])

    summary_rows = [['Subtotal', f'INR {order.subtotal:,.2f}']]
    if order.discount_amount > 0:
        label = f'Discount ({order.coupon_code})' if order.coupon_code else 'Discount'
        summary_rows.append([label, f'-INR {order.discount_amount:,.2f}'])
    summary_rows.append([
        'Shipping',
        'Complimentary' if order.shipping_charge == 0 else f'INR {order.shipping_charge:,.2f}',
    ])
    summary_rows.append(['GST (5%)', f'INR {order.tax_amount:,.2f}'])
    summary_rows.append(['GRAND TOTAL', f'INR {order.total_amount:,.2f}'])

    summary_table = Table(summary_rows, colWidths=[130 * mm, 44 * mm])
    summary_table.setStyle(TableStyle([
        ('ALIGN', (0, 0), (-1, -1), 'RIGHT'),
        ('FONTSIZE', (0, 0), (-1, -2), 9),
        ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
        ('FONTSIZE', (0, -1), (-1, -1), 10.5),
        ('TEXTCOLOR', (0, -1), (-1, -1), navy),
        ('LINEABOVE', (0, -1), (-1, -1), 0.8, navy),
        ('PADDING', (0, 0), (-1, -1), 5),
    ]))
    elements.extend([summary_table, Spacer(1, 18)])
    elements.append(Paragraph(
        'Thank you for shopping with Herringbone. This is a computer-generated invoice.',
        sub_style,
    ))

    doc.build(elements)
    pdf_bytes = buffer.getvalue()
    buffer.close()

    response = HttpResponse(pdf_bytes, content_type='application/pdf')
    response['Content-Disposition'] = f'attachment; filename="Herringbone-Invoice-{order.order_number}.pdf"'
    return response