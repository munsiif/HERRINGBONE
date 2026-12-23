from django.db import IntegrityError, transaction
from django.db.models import F, Q, Sum
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from accounts.permissions import IsAdminUser
from .models import Product, ProductVariant, StockMovement
from .serializers_admin import AdminProductVariantSerializer, StockMovementSerializer
from .services import inventory_service
from .views_admin import CatalogPagination


@api_view(['GET', 'POST'])
@permission_classes([IsAdminUser])
def admin_inventory_list_create(request):
    if request.method == 'GET':
        inventory_service.release_expired_razorpay_reservations()

        search = (request.query_params.get('search') or '').strip()
        category_id = request.query_params.get('category')
        stock_status = (request.query_params.get('stock_status') or '').strip()

        base_qs = ProductVariant.objects.filter(product__is_deleted=False).select_related(
            'product', 'product__category'
        )

        summary = {
            'total_skus': base_qs.count(),
            'low_stock_count': base_qs.filter(
                is_active=True, stock_quantity__gt=0, stock_quantity__lte=F('low_stock_threshold')
            ).count(),
            'out_of_stock_count': base_qs.filter(is_active=True, stock_quantity=0).count(),
            'reserved_units': base_qs.aggregate(total=Sum('reserved_quantity')).get('total') or 0,
            'needs_allocation_count': base_qs.filter(needs_manual_allocation=True).count(),
        }

        variants = base_qs
        if search:
            variants = variants.filter(
                Q(sku__icontains=search)
                | Q(product__name__icontains=search)
                | Q(size__icontains=search)
                | Q(color__icontains=search)
            )
        if category_id:
            variants = variants.filter(product__category_id=category_id)

        if stock_status == 'out_of_stock':
            variants = variants.filter(stock_quantity=0)
        elif stock_status == 'low_stock':
            variants = variants.filter(
                stock_quantity__gt=0, stock_quantity__lte=F('low_stock_threshold')
            )
        elif stock_status == 'in_stock':
            variants = variants.filter(stock_quantity__gt=F('low_stock_threshold'))
        elif stock_status == 'needs_allocation':
            variants = variants.filter(needs_manual_allocation=True)

        variants = variants.order_by('stock_quantity', 'product__name', 'size', 'color')

        paginator = CatalogPagination()
        page = paginator.paginate_queryset(variants, request)
        serializer = AdminProductVariantSerializer(page, many=True)
        resp = paginator.get_paginated_response(serializer.data)
        resp.data['summary'] = summary
        return resp

    product_id = request.data.get('product')
    try:
        product = Product.objects.get(pk=product_id, is_deleted=False)
    except Product.DoesNotExist:
        return Response({'error': 'Product not found.'}, status=status.HTTP_404_NOT_FOUND)

    size = (request.data.get('size') or '').strip()
    color = (request.data.get('color') or '').strip()
    sku = (request.data.get('sku') or '').strip().upper()
    if not sku:
        return Response({'error': 'SKU is required.'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        stock_qty = int(request.data.get('stock_quantity', 0))
        low_thresh = int(request.data.get('low_stock_threshold', 5))
    except (TypeError, ValueError):
        return Response(
            {'error': 'Stock quantity and low-stock threshold must be valid integers.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if stock_qty < 0 or low_thresh < 0:
        return Response(
            {'error': 'Stock quantity and threshold cannot be negative.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        with transaction.atomic():
            variant = ProductVariant.objects.create(
                product=product,
                size=size,
                color=color,
                sku=sku,
                stock_quantity=stock_qty,
                low_stock_threshold=low_thresh,
                is_active=bool(request.data.get('is_active', True)),
            )
            if stock_qty > 0:
                StockMovement.objects.create(
                    variant=variant,
                    operation_type='admin_adjust',
                    quantity_delta=stock_qty,
                    reserved_delta=0,
                    stock_before=0,
                    stock_after=stock_qty,
                    reason='Initial variant stock added by admin',
                    created_by=request.user,
                )
            inventory_service.sync_product_stock(product.id)
    except IntegrityError:
        return Response(
            {'error': 'A variant with this SKU or Product/Size/Color combination already exists.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    return Response(
        {'message': 'Variant created.', 'variant': AdminProductVariantSerializer(variant).data},
        status=status.HTTP_201_CREATED,
    )


@api_view(['PATCH'])
@permission_classes([IsAdminUser])
def admin_inventory_detail(request, variant_id):
    try:
        variant = ProductVariant.objects.select_related('product').get(pk=variant_id)
    except ProductVariant.DoesNotExist:
        return Response({'error': 'Inventory variant not found.'}, status=status.HTTP_404_NOT_FOUND)

    allowed_fields = {'size', 'color', 'sku', 'low_stock_threshold', 'is_active'}
    update_fields = []
    for field in allowed_fields:
        if field in request.data:
            val = request.data[field]
            if field == 'sku':
                val = str(val).strip().upper()
                if not val:
                    return Response({'error': 'SKU cannot be empty.'}, status=status.HTTP_400_BAD_REQUEST)
            elif field in ('size', 'color'):
                val = str(val).strip()
            elif field == 'low_stock_threshold':
                try:
                    val = int(val)
                    if val < 0:
                        raise ValueError
                except (TypeError, ValueError):
                    return Response(
                        {'error': 'Low-stock threshold must be a non-negative integer.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
            elif field == 'is_active':
                val = bool(val)
            setattr(variant, field, val)
            update_fields.append(field)

    try:
        variant.save(update_fields=update_fields + ['updated_at'] if update_fields else None)
    except IntegrityError:
        return Response(
            {'error': 'Duplicate SKU or Product/Size/Color combination.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    inventory_service.sync_product_stock(variant.product_id)
    return Response({
        'message': 'Variant updated.',
        'variant': AdminProductVariantSerializer(variant).data,
    })


@api_view(['POST'])
@permission_classes([IsAdminUser])
def admin_inventory_adjust(request, variant_id):
    new_quantity = request.data.get('new_quantity')
    delta = request.data.get('delta')
    reason = request.data.get('reason', '')

    try:
        variant = inventory_service.adjust_variant_stock(
            variant_id,
            new_quantity=new_quantity,
            delta=delta,
            reason=reason,
            actor=request.user,
        )
    except ProductVariant.DoesNotExist:
        return Response({'error': 'Inventory variant not found.'}, status=status.HTTP_404_NOT_FOUND)
    except (ValidationError, ValueError, TypeError) as exc:
        msg = exc.detail[0] if hasattr(exc, 'detail') and isinstance(exc.detail, list) else str(exc)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

    return Response({
        'message': 'Stock adjusted successfully.',
        'variant': AdminProductVariantSerializer(variant).data,
    })


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_inventory_history(request, variant_id):
    try:
        variant = ProductVariant.objects.get(pk=variant_id)
    except ProductVariant.DoesNotExist:
        return Response({'error': 'Inventory variant not found.'}, status=status.HTTP_404_NOT_FOUND)

    movements = (
        StockMovement.objects.filter(variant=variant)
        .select_related('variant__product', 'order', 'created_by')
        .order_by('-created_at')
    )
    paginator = CatalogPagination()
    page = paginator.paginate_queryset(movements, request)
    return paginator.get_paginated_response(StockMovementSerializer(page, many=True).data)
