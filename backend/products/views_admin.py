from django.db import IntegrityError, transaction
from django.db.models import Q, Count, F
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, parser_classes
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from accounts.permissions import IsAdminUser
from .models import Category, Product, ProductImage, ProductVariant, StockMovement
from .serializers import (
    CategorySerializer,
    AdminProductSerializer,
    ProductImageSerializer,
    ProductVariantNestedSerializer,
)
from .services import inventory_service, product_service


class CatalogPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = 'page_size'
    max_page_size = 50


PRODUCT_SORT_MAP = {
    'newest': '-created_at',
    'oldest': 'created_at',
    'name_asc': 'name',
    'name_desc': '-name',
    'price_desc': '-price',
    'price_asc': 'price',
    'stock_desc': '-stock',
    'stock_asc': 'stock',
}


# ── CATEGORY MANAGEMENT ───────────────────────────────────────────

@api_view(['GET', 'POST'])
@permission_classes([IsAdminUser])
@parser_classes([MultiPartParser, FormParser, JSONParser])
def admin_category_list_create(request):
    if request.method == 'GET':
        search = request.query_params.get('search', '').strip()
        categories = (
            Category.objects.filter(is_deleted=False)
            .annotate(
                active_product_count=Count(
                    'products',
                    filter=Q(products__is_deleted=False),
                )
            )
            .order_by('display_order', '-created_at')
        )

        if search:
            categories = categories.filter(
                Q(name__icontains=search) | Q(description__icontains=search) | Q(slug__icontains=search)
            )

        if request.query_params.get('all') == 'true':
            serializer = CategorySerializer(categories, many=True, context={'request': request})
            return Response(serializer.data)

        paginator = CatalogPagination()
        page = paginator.paginate_queryset(categories, request)
        serializer = CategorySerializer(page, many=True, context={'request': request})
        return paginator.get_paginated_response(serializer.data)

    serializer = CategorySerializer(data=request.data, context={'request': request})
    if serializer.is_valid():
        category = serializer.save()
        return Response(
            {'message': 'Category created.', 'category': CategorySerializer(category, context={'request': request}).data},
            status=status.HTTP_201_CREATED,
        )
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['PUT', 'PATCH', 'DELETE'])
@permission_classes([IsAdminUser])
@parser_classes([MultiPartParser, FormParser, JSONParser])
def admin_category_detail(request, category_id):
    try:
        category = Category.objects.get(id=category_id, is_deleted=False)
    except Category.DoesNotExist:
        return Response({'error': 'Category not found.'}, status=status.HTTP_404_NOT_FOUND)

    if request.method in ('PUT', 'PATCH'):
        serializer = CategorySerializer(
            category, data=request.data, partial=True, context={'request': request}
        )
        if serializer.is_valid():
            serializer.save()
            return Response({'message': 'Category updated.', 'category': serializer.data})
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    active_count = Product.objects.filter(category=category, is_deleted=False).count()
    if active_count > 0:
        return Response(
            {
                'error': f'Cannot delete category "{category.name}" while {active_count} active product(s) are assigned to it. Reassign those products first.'
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    category.soft_delete()
    return Response({'message': 'Category deleted.'})


# ── PRODUCT MANAGEMENT ────────────────────────────────────────────

@api_view(['GET', 'POST'])
@permission_classes([IsAdminUser])
def admin_product_list_create(request):
    if request.method == 'GET':
        search = request.query_params.get('search', '').strip()
        category_id = request.query_params.get('category')
        pub_status = request.query_params.get('status', 'active').strip().lower()
        stock_status = request.query_params.get('stock_status', '').strip().lower()
        discounted = request.query_params.get('discounted', '').strip().lower()
        sort_key = request.query_params.get('sort', 'newest').strip()

        products = (
            Product.objects.select_related('category')
            .prefetch_related('images', 'variants')
            .annotate(annotated_variant_count=Count('variants', distinct=True))
        )

        if pub_status == 'archived':
            products = products.filter(is_deleted=True)
        elif pub_status == 'published':
            products = products.filter(is_deleted=False, is_published=True)
        elif pub_status == 'draft':
            products = products.filter(is_deleted=False, is_published=False)
        elif pub_status == 'all':
            pass
        else:
            products = products.filter(is_deleted=False)

        if search:
            q_filter = (
                Q(name__icontains=search)
                | Q(description__icontains=search)
                | Q(category__name__icontains=search)
                | Q(tags__icontains=search)
                | Q(variants__sku__icontains=search)
            )
            if search.isdigit():
                q_filter |= Q(id=int(search))
            products = products.filter(q_filter).distinct()

        if category_id and category_id != 'all':
            products = products.filter(category_id=category_id)

        if stock_status == 'out_of_stock':
            products = products.filter(stock=0)
        elif stock_status == 'low_stock':
            products = products.filter(stock__gt=0, variants__is_active=True, variants__stock_quantity__lte=F('variants__low_stock_threshold')).distinct()
        elif stock_status == 'in_stock':
            products = products.filter(stock__gt=0)

        if discounted == 'true':
            products = products.filter(discount_price__isnull=False, discount_price__lt=F('price'))

        order_by = PRODUCT_SORT_MAP.get(sort_key, '-created_at')
        products = products.order_by(order_by)

        paginator = CatalogPagination()
        page = paginator.paginate_queryset(products, request)
        serializer = AdminProductSerializer(page, many=True, context={'request': request})
        return paginator.get_paginated_response(serializer.data)

    variants_data = request.data.get('variants')
    initial_stock = request.data.get('stock', 0)
    serializer = AdminProductSerializer(data=request.data, context={'request': request})
    if serializer.is_valid():
        try:
            product = product_service.create_product_with_variants(
                serializer=serializer,
                variants_data=variants_data,
                initial_stock=initial_stock,
                actor=request.user,
            )
        except ValidationError as exc:
            msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
            return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

        product = (
            Product.objects.select_related('category')
            .prefetch_related('images', 'variants')
            .get(pk=product.pk)
        )
        return Response(
            {
                'message': 'Product created.',
                'product': AdminProductSerializer(product, context={'request': request}).data,
            },
            status=status.HTTP_201_CREATED,
        )
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET', 'PUT', 'PATCH', 'DELETE'])
@permission_classes([IsAdminUser])
def admin_product_detail(request, product_id):
    try:
        product = (
            Product.objects.select_related('category')
            .prefetch_related('images', 'variants')
            .get(id=product_id)
        )
    except Product.DoesNotExist:
        return Response({'error': 'Product not found.'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'GET':
        return Response(AdminProductSerializer(product, context={'request': request}).data)

    if request.method in ('PUT', 'PATCH'):
        serializer = AdminProductSerializer(
            product, data=request.data, partial=True, context={'request': request}
        )
        if serializer.is_valid():
            serializer.save()
            product.refresh_from_db()
            return Response({
                'message': 'Product updated.',
                'product': AdminProductSerializer(product, context={'request': request}).data,
            })
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    permanent = request.query_params.get('permanent') == 'true'
    if permanent:
        try:
            product_service.permanently_delete_product(product)
        except ValidationError as exc:
            msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
            return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)
        return Response({'message': 'Product permanently deleted.'})

    if not product.is_deleted:
        product.soft_delete()
    return Response({'message': 'Product archived.'})


@api_view(['POST'])
@permission_classes([IsAdminUser])
def admin_product_archive(request, product_id):
    try:
        product = Product.objects.get(id=product_id)
        product_service.archive_product(product)
    except Product.DoesNotExist:
        return Response({'error': 'Product not found.'}, status=status.HTTP_404_NOT_FOUND)
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

    return Response({'message': 'Product archived.', 'product': AdminProductSerializer(product, context={'request': request}).data})


@api_view(['POST'])
@permission_classes([IsAdminUser])
def admin_product_restore(request, product_id):
    try:
        product = Product.objects.select_related('category').get(id=product_id)
        product_service.restore_product(product)
    except Product.DoesNotExist:
        return Response({'error': 'Product not found.'}, status=status.HTTP_404_NOT_FOUND)
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

    return Response({'message': 'Product restored.', 'product': AdminProductSerializer(product, context={'request': request}).data})


@api_view(['POST'])
@permission_classes([IsAdminUser])
def admin_product_bulk(request):
    action = request.data.get('action')
    product_ids = request.data.get('product_ids', [])
    payload = request.data.get('payload', {})
    try:
        result = product_service.execute_bulk_action(action, product_ids, payload)
    except ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)

    return Response({
        'message': f'Bulk action "{action}" completed: {len(result["succeeded"])} succeeded, {len(result["failed"])} failed.',
        **result,
    })


# ── VARIANT MANAGEMENT ON PRODUCT ─────────────────────────────────

@api_view(['POST'])
@permission_classes([IsAdminUser])
def admin_product_add_variant(request, product_id):
    try:
        product = Product.objects.get(id=product_id, is_deleted=False)
    except Product.DoesNotExist:
        return Response({'error': 'Product not found.'}, status=status.HTTP_404_NOT_FOUND)

    size = str(request.data.get('size', '')).strip()
    color = str(request.data.get('color', '')).strip()
    sku = str(request.data.get('sku', '')).strip().upper()
    if not sku:
        return Response({'error': 'SKU is required.'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        qty = int(request.data.get('stock_quantity', 0))
        thresh = int(request.data.get('low_stock_threshold', 5))
    except (TypeError, ValueError):
        return Response({'error': 'Stock and threshold must be integers.'}, status=status.HTTP_400_BAD_REQUEST)

    if qty < 0 or thresh < 0:
        return Response({'error': 'Stock and threshold cannot be negative.'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        with transaction.atomic():
            variant = ProductVariant.objects.create(
                product=product,
                size=size,
                color=color,
                sku=sku,
                stock_quantity=qty,
                low_stock_threshold=thresh,
                is_active=bool(request.data.get('is_active', True)),
            )
    except IntegrityError:
        return Response(
            {'error': 'Duplicate SKU or size/color combination for this product.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if qty > 0:
        StockMovement.objects.create(
            variant=variant,
            operation_type='admin_adjust',
            quantity_delta=qty,
            reserved_delta=0,
            stock_before=0,
            stock_after=qty,
            reason='Initial stock on variant creation',
            created_by=request.user,
        )
    inventory_service.sync_product_stock(product.id)

    return Response(
        {'message': 'Variant added.', 'variant': ProductVariantNestedSerializer(variant).data},
        status=status.HTTP_201_CREATED,
    )


@api_view(['PATCH', 'DELETE'])
@permission_classes([IsAdminUser])
def admin_product_manage_variant(request, product_id, variant_id):
    try:
        product = Product.objects.get(id=product_id)
    except Product.DoesNotExist:
        return Response({'error': 'Product not found.'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'DELETE':
        try:
            product_service.delete_variant_safely(product, variant_id)
        except ValidationError as exc:
            msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
            return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)
        return Response({'message': 'Variant deleted.'})

    try:
        variant = ProductVariant.objects.get(id=variant_id, product=product)
    except ProductVariant.DoesNotExist:
        return Response({'error': 'Variant not found.'}, status=status.HTTP_404_NOT_FOUND)

    for field in ('size', 'color', 'sku', 'low_stock_threshold', 'is_active'):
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
                    return Response({'error': 'Threshold must be a non-negative integer.'}, status=status.HTTP_400_BAD_REQUEST)
            elif field == 'is_active':
                val = bool(val)
            setattr(variant, field, val)

    try:
        with transaction.atomic():
            variant.save()
    except IntegrityError:
        return Response(
            {'error': 'Duplicate SKU or size/color combination.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    inventory_service.sync_product_stock(product.id)
    return Response({
        'message': 'Variant updated.',
        'variant': ProductVariantNestedSerializer(variant).data,
    })


# ── MULTIPLE PRODUCT IMAGES ───────────────────────────────────────

@api_view(['POST'])
@permission_classes([IsAdminUser])
@parser_classes([MultiPartParser, FormParser])
def admin_product_upload_images(request, product_id):
    try:
        product = Product.objects.get(id=product_id)
    except Product.DoesNotExist:
        return Response({'error': 'Product not found.'}, status=status.HTTP_404_NOT_FOUND)

    files = request.FILES.getlist('images')
    if not files:
        return Response({'error': 'No images provided.'}, status=status.HTTP_400_BAD_REQUEST)

    allowed = {'image/jpeg', 'image/png', 'image/webp'}
    next_order = ProductImage.objects.filter(product=product).count()
    created_images = []
    for f in files:
        if f.content_type not in allowed:
            return Response(
                {'error': f'{f.name}: Only JPEG, PNG, and WebP are allowed.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if f.size > 5 * 1024 * 1024:
            return Response(
                {'error': f'{f.name}: Max file size is 5MB.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        img = ProductImage.objects.create(product=product, image=f, sort_order=next_order)
        next_order += 1
        created_images.append(img)

    serializer = ProductImageSerializer(created_images, many=True, context={'request': request})
    return Response(
        {'message': f'{len(created_images)} image(s) uploaded.', 'images': serializer.data},
        status=status.HTTP_201_CREATED,
    )


@api_view(['PATCH'])
@permission_classes([IsAdminUser])
def admin_product_reorder_images(request, product_id):
    image_ids = request.data.get('image_ids', [])
    if not isinstance(image_ids, list):
        return Response({'error': 'image_ids list is required.'}, status=status.HTTP_400_BAD_REQUEST)

    for idx, img_id in enumerate(image_ids):
        ProductImage.objects.filter(id=img_id, product_id=product_id).update(sort_order=idx)

    imgs = ProductImage.objects.filter(product_id=product_id).order_by('-is_primary', 'sort_order', 'created_at')
    return Response({
        'message': 'Images reordered.',
        'images': ProductImageSerializer(imgs, many=True, context={'request': request}).data,
    })


@api_view(['DELETE', 'PATCH'])
@permission_classes([IsAdminUser])
def admin_product_image_manage(request, product_id, image_id):
    try:
        img = ProductImage.objects.get(id=image_id, product_id=product_id)
    except ProductImage.DoesNotExist:
        return Response({'error': 'Image not found.'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'PATCH':
        img.is_primary = True
        img.save()
        return Response({'message': 'Primary image updated.'})

    was_primary = img.is_primary
    img.image.delete(save=False)
    img.delete()
    if was_primary:
        next_img = ProductImage.objects.filter(product_id=product_id).first()
        if next_img:
            next_img.is_primary = True
            next_img.save()

    return Response({'message': 'Image deleted.'})
