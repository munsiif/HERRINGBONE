from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from accounts.permissions import IsCustomerUser
from .models import Product, WishlistItem
from .serializers import WishlistItemSerializer


def _wishlist_payload(user, request):
    items = (
        WishlistItem.objects.filter(user=user)
        .select_related('product', 'product__category')
        .prefetch_related('product__images')
    )
    serializer = WishlistItemSerializer(items, many=True, context={'request': request})
    return {'items': serializer.data, 'count': len(serializer.data)}


@api_view(['GET'])
@permission_classes([IsCustomerUser])
def get_wishlist(request):
    return Response(_wishlist_payload(request.user, request))


@api_view(['POST'])
@permission_classes([IsCustomerUser])
def toggle_wishlist(request):
    product_id = request.data.get('product_id')
    if not product_id:
        return Response({'error': 'product_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

    existing = WishlistItem.objects.filter(user=request.user, product_id=product_id).first()
    if existing:
        existing.delete()
        return Response({
            'added': False,
            'message': 'Removed from wishlist.',
            'wishlist': _wishlist_payload(request.user, request),
        })

    try:
        product = Product.objects.select_related('category').get(
            id=product_id,
            is_deleted=False,
            is_published=True,
            category__is_deleted=False,
        )
    except Product.DoesNotExist:
        return Response({'error': 'Product not found or unavailable.'}, status=status.HTTP_404_NOT_FOUND)

    WishlistItem.objects.create(user=request.user, product=product)
    return Response(
        {
            'added': True,
            'message': 'Saved to wishlist.',
            'wishlist': _wishlist_payload(request.user, request),
        },
        status=status.HTTP_201_CREATED,
    )
