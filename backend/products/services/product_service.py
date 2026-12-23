from decimal import Decimal
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from ..models import Category, OrderItem, Product, ProductVariant, StockMovement
from . import inventory_service


def create_product_with_variants(serializer, variants_data=None, initial_stock=0, actor=None):
    """Creates a product and its initial ProductVariant records atomically."""
    with transaction.atomic():
        product = serializer.save()

        if variants_data and isinstance(variants_data, list):
            for v_data in variants_data:
                size = str(v_data.get('size', '')).strip()
                color = str(v_data.get('color', '')).strip()
                sku = str(v_data.get('sku', '')).strip().upper()
                if not sku:
                    raise ValidationError('Each variant must have a unique SKU.')
                try:
                    qty = int(v_data.get('stock_quantity', 0))
                    thresh = int(v_data.get('low_stock_threshold', 5))
                except (TypeError, ValueError):
                    raise ValidationError('Variant stock and threshold must be integers.')
                if qty < 0 or thresh < 0:
                    raise ValidationError('Variant stock and threshold cannot be negative.')

                try:
                    variant = ProductVariant.objects.create(
                        product=product,
                        size=size,
                        color=color,
                        sku=sku,
                        stock_quantity=qty,
                        low_stock_threshold=thresh,
                        is_active=bool(v_data.get('is_active', True)),
                    )
                except IntegrityError:
                    raise ValidationError(
                        f'Duplicate SKU "{sku}" or duplicate size/color combination ({size or "STD"}/{color or "DEF"}).'
                    )

                if qty > 0:
                    StockMovement.objects.create(
                        variant=variant,
                        operation_type='admin_adjust',
                        quantity_delta=qty,
                        reserved_delta=0,
                        stock_before=0,
                        stock_after=qty,
                        reason='Initial stock on product creation',
                        created_by=actor,
                    )
            inventory_service.sync_product_stock(product.id)
        else:
            if initial_stock and int(initial_stock) > 0:
                product.stock = int(initial_stock)
                product.save(update_fields=['stock'])
            inventory_service.ensure_default_variant_for_product(product)
            if initial_stock and int(initial_stock) > 0:
                v = ProductVariant.objects.filter(product=product).first()
                if v and not StockMovement.objects.filter(variant=v).exists():
                    StockMovement.objects.create(
                        variant=v,
                        operation_type='admin_adjust',
                        quantity_delta=v.stock_quantity,
                        reserved_delta=0,
                        stock_before=0,
                        stock_after=v.stock_quantity,
                        reason='Initial stock on product creation',
                        created_by=actor,
                    )

        return product


def archive_product(product):
    if product.is_deleted:
        raise ValidationError('Product is already archived.')
    product.soft_delete()
    return product


def restore_product(product):
    if not product.is_deleted:
        raise ValidationError('Product is not archived.')
    if product.category.is_deleted:
        raise ValidationError('Cannot restore product because its category is deleted.')
    product.is_deleted = False
    product.deleted_at = None
    product.save(update_fields=['is_deleted', 'deleted_at', 'updated_at'])
    return product


def permanently_delete_product(product):
    if OrderItem.objects.filter(product=product).exists():
        raise ValidationError(
            'Cannot permanently delete a product referenced by historical orders. Archive it instead.'
        )
    for img in product.images.all():
        if img.image:
            img.image.delete(save=False)
    product.delete()


def delete_variant_safely(product, variant_id):
    try:
        variant = ProductVariant.objects.get(pk=variant_id, product=product)
    except ProductVariant.DoesNotExist:
        raise ValidationError('Variant not found for this product.')

    if OrderItem.objects.filter(variant=variant).exists():
        raise ValidationError(
            'Cannot delete a variant referenced by historical orders. Deactivate it instead.'
        )
    if ProductVariant.objects.filter(product=product).count() <= 1:
        raise ValidationError('A product must retain at least one variant.')

    variant.delete()
    inventory_service.sync_product_stock(product.id)


def execute_bulk_action(action, product_ids, payload=None):
    payload = payload or {}
    if not isinstance(product_ids, list) or not product_ids:
        raise ValidationError('Select at least one product.')

    allowed_actions = {
        'publish',
        'unpublish',
        'archive',
        'restore',
        'assign_category',
        'apply_discount',
    }
    if action not in allowed_actions:
        raise ValidationError(f'Unsupported bulk action "{action}".')

    target_category = None
    if action == 'assign_category':
        cat_id = payload.get('category_id')
        try:
            target_category = Category.objects.get(pk=cat_id, is_deleted=False)
        except Category.DoesNotExist:
            raise ValidationError('Valid target category is required.')

    discount_percent = None
    if action == 'apply_discount':
        raw_pct = payload.get('discount_percent')
        if raw_pct in (None, '', 0, '0'):
            discount_percent = Decimal('0')
        else:
            try:
                discount_percent = Decimal(str(raw_pct))
            except Exception:
                raise ValidationError('Invalid discount percentage.')
            if discount_percent < 0 or discount_percent >= 100:
                raise ValidationError('Discount percentage must be between 0 and 99.')

    succeeded = []
    failed = []

    for pid in product_ids:
        try:
            with transaction.atomic():
                product = Product.objects.select_for_update().select_related('category').get(pk=pid)
                if action == 'publish':
                    if product.is_deleted:
                        raise ValidationError('Archived product cannot be published.')
                    if product.category.is_deleted or not product.category.is_active:
                        raise ValidationError('Category is inactive or deleted.')
                    product.is_published = True
                    product.save(update_fields=['is_published', 'updated_at'])
                elif action == 'unpublish':
                    product.is_published = False
                    product.save(update_fields=['is_published', 'updated_at'])
                elif action == 'archive':
                    if not product.is_deleted:
                        product.soft_delete()
                elif action == 'restore':
                    if product.category.is_deleted:
                        raise ValidationError('Category is deleted.')
                    product.is_deleted = False
                    product.deleted_at = None
                    product.save(update_fields=['is_deleted', 'deleted_at', 'updated_at'])
                elif action == 'assign_category':
                    product.category = target_category
                    product.save(update_fields=['category', 'updated_at'])
                elif action == 'apply_discount':
                    if discount_percent == Decimal('0'):
                        product.discount_price = None
                    else:
                        discounted = (
                            product.price * (Decimal('100') - discount_percent) / Decimal('100')
                        ).quantize(Decimal('0.01'))
                        product.discount_price = discounted
                    product.save(update_fields=['discount_price', 'updated_at'])
                succeeded.append(pid)
        except Product.DoesNotExist:
            failed.append({'id': pid, 'error': 'Product not found.'})
        except ValidationError as exc:
            msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
            failed.append({'id': pid, 'error': msg})

    return {'succeeded': succeeded, 'failed': failed}
