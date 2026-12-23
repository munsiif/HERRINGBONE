from decimal import Decimal
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from accounts.permissions import IsCustomerUser
from .models import Product, CartItem, WishlistItem
from .serializers import CartItemSerializer
from .services import inventory_service


def _build_cart_response(user, request):
    items = (
        CartItem.objects.filter(user=user)
        .select_related('product', 'product__category')
        .prefetch_related('product__images')
    )
    serializer = CartItemSerializer(items, many=True, context={'request': request})
    data = serializer.data

    cart_total = sum((Decimal(item['item_total']) for item in data), Decimal('0.00'))
    total_items = sum(item['quantity'] for item in data)
    has_invalid = any(not item['is_valid'] for item in data)

    return {
        'items': data,
        'total_items': total_items,
        'cart_total': str(cart_total),
        'can_checkout': len(data) > 0 and not has_invalid,
    }


@api_view(['GET'])
@permission_classes([IsCustomerUser])
def get_cart(request):
    return Response(_build_cart_response(request.user, request))


@api_view(['POST'])
@permission_classes([IsCustomerUser])
def add_to_cart(request):
    product_id = request.data.get('product_id')
    try:
        quantity = int(request.data.get('quantity', 1))
    except (TypeError, ValueError):
        return Response({'error': 'Quantity must be a valid integer.'}, status=status.HTTP_400_BAD_REQUEST)

    if quantity < 1:
        return Response({'error': 'Quantity must be at least 1.'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        product = Product.objects.select_related('category').get(
            id=product_id,
            is_deleted=False,
            is_published=True,
            category__is_deleted=False,
        )
    except Product.DoesNotExist:
        return Response({'error': 'This product is unavailable.'}, status=status.HTTP_404_NOT_FOUND)

    if product.stock <= 0:
        return Response({'error': 'This product is out of stock.'}, status=status.HTTP_400_BAD_REQUEST)

    selected_size = str(request.data.get('selected_size', '')).strip()
    selected_color = str(request.data.get('selected_color', '')).strip()

    try:
        variant = inventory_service.resolve_variant_for_product(
            product, selected_size, selected_color
        )
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

    if variant.stock_quantity <= 0:
        return Response({'error': 'This variant is currently out of stock.'}, status=status.HTTP_400_BAD_REQUEST)

    effective_size = selected_size or variant.size
    effective_color = selected_color or variant.color

    cart_item, created = CartItem.objects.get_or_create(
        user=request.user,
        product=product,
        selected_size=effective_size,
        selected_color=effective_color,
        defaults={'quantity': 0},
    )

    new_qty = cart_item.quantity + quantity
    max_allowed = min(variant.stock_quantity, CartItem.MAX_QTY_PER_ITEM)

    if new_qty > max_allowed:
        if created:
            cart_item.delete()
        return Response(
            {'error': f'Maximum {max_allowed} unit(s) available for this item.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    cart_item.quantity = new_qty
    cart_item.save(update_fields=['quantity'])

    # Remove from wishlist when added to cart
    WishlistItem.objects.filter(user=request.user, product=product).delete()

    return Response(
        {
            'message': 'Added to bag.',
            'cart': _build_cart_response(request.user, request),
        },
        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
    )


@api_view(['PATCH', 'DELETE'])
@permission_classes([IsCustomerUser])
def manage_cart_item(request, item_id):
    try:
        cart_item = CartItem.objects.select_related('product', 'product__category').get(
            id=item_id,
            user=request.user,
        )
    except CartItem.DoesNotExist:
        return Response({'error': 'Cart item not found.'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'DELETE':
        cart_item.delete()
        return Response({
            'message': 'Item removed from bag.',
            'cart': _build_cart_response(request.user, request),
        })

    try:
        quantity = int(request.data.get('quantity'))
    except (TypeError, ValueError):
        return Response({'error': 'Quantity must be a valid integer.'}, status=status.HTTP_400_BAD_REQUEST)

    if quantity < 1:
        cart_item.delete()
        return Response({
            'message': 'Item removed from bag.',
            'cart': _build_cart_response(request.user, request),
        })

    product = cart_item.product
    if product.is_deleted or not product.is_published or product.category.is_deleted or product.stock <= 0:
        return Response({'error': 'This product is no longer available.'}, status=status.HTTP_400_BAD_REQUEST)

    max_allowed = min(product.stock, CartItem.MAX_QTY_PER_ITEM)
    if quantity > max_allowed:
        return Response(
            {'error': f'Maximum {max_allowed} unit(s) allowed.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    cart_item.quantity = quantity
    cart_item.save(update_fields=['quantity'])

    return Response({
        'message': 'Quantity updated.',
        'cart': _build_cart_response(request.user, request),
    })