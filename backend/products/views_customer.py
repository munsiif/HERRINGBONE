from decimal import Decimal, InvalidOperation
from django.db.models import Q
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from .models import Category, Product
from .serializers import CategorySerializer, CustomerProductSerializer


class CustomerCatalogPagination(PageNumberPagination):
    page_size = 12
    page_size_query_param = 'page_size'
    max_page_size = 48


SORT_MAP = {
    'price_asc': 'price',
    'price_desc': '-price',
    'name_asc': 'name',
    'name_desc': '-name',
    'newest': '-created_at',
}


@api_view(['GET'])
@permission_classes([AllowAny])
def customer_category_list(request):
    categories = Category.objects.filter(is_deleted=False, is_active=True).order_by('display_order', 'name')
    serializer = CategorySerializer(categories, many=True, context={'request': request})
    return Response(serializer.data)


@api_view(['GET'])
@permission_classes([AllowAny])
def customer_product_list(request):
    search = request.query_params.get('search', '').strip()
    category_slug = request.query_params.get('category', '').strip().lower()
    section = request.query_params.get('section', '').strip().lower()
    min_price = request.query_params.get('min_price', '').strip()
    max_price = request.query_params.get('max_price', '').strip()
    sort_key = request.query_params.get('sort', 'newest').strip()

    # Exclude deleted, unpublished, deleted-category, and out-of-stock products
    products = (
        Product.objects.filter(
            is_deleted=False,
            is_published=True,
            category__is_deleted=False,
            category__is_active=True,
            stock__gt=0,
        )
        .select_related('category')
        .prefetch_related('images', 'variants')
    )

    if search:
        products = products.filter(
            Q(name__icontains=search)
            | Q(description__icontains=search)
            | Q(category__name__icontains=search)
        )

    if category_slug:
        # Match exact slug or singular/plural variants (e.g. 'shoes' <-> 'shoe')
        base = category_slug.rstrip('s')
        products = products.filter(
            Q(category__slug__iexact=category_slug)
            | Q(category__slug__iexact=base)
            | Q(category__slug__iexact=f'{base}s')
            | Q(category__name__icontains=base)
        )

    if section == 'clothing':
        # Exclude shoes and accessories when browsing Clothing
        products = products.exclude(
            Q(category__slug__icontains='shoe')
            | Q(category__slug__icontains='accessor')
        )

    if min_price:
        try:
            products = products.filter(price__gte=Decimal(min_price))
        except InvalidOperation:
            return Response(
                {'error': 'min_price must be a valid number.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

    if max_price:
        try:
            products = products.filter(price__lte=Decimal(max_price))
        except InvalidOperation:
            return Response(
                {'error': 'max_price must be a valid number.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

    order_field = SORT_MAP.get(sort_key, '-created_at')
    products = products.order_by(order_field)

    paginator = CustomerCatalogPagination()
    page = paginator.paginate_queryset(products, request)
    serializer = CustomerProductSerializer(page, many=True, context={'request': request})
    return paginator.get_paginated_response(serializer.data)


@api_view(['GET'])
@permission_classes([AllowAny])
def customer_product_detail(request, slug):
    try:
        product = (
            Product.objects.select_related('category')
            .prefetch_related('images', 'variants')
            .get(
                slug=slug,
                is_deleted=False,
                is_published=True,
                category__is_deleted=False,
                category__is_active=True,
                stock__gt=0,
            )
        )
    except Product.DoesNotExist:
        return Response(
            {'error': 'This product is currently unavailable.', 'unavailable': True},
            status=status.HTTP_404_NOT_FOUND,
        )

    related = (
        Product.objects.filter(
            category=product.category,
            is_deleted=False,
            is_published=True,
            category__is_deleted=False,
            category__is_active=True,
            stock__gt=0,
        )
        .exclude(id=product.id)
        .select_related('category')
        .prefetch_related('images', 'variants')
        .order_by('-created_at')[:4]
    )

    product_data = CustomerProductSerializer(product, context={'request': request}).data
    product_data['related_products'] = CustomerProductSerializer(
        related, many=True, context={'request': request}
    ).data
    return Response(product_data)