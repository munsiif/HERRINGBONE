from django.db import migrations


def _parse_csv(raw):
    if not raw:
        return ['']
    parts = [p.strip() for p in raw.split(',') if p.strip()]
    return parts if parts else ['']


def _build_sku(product_id, size, color, existing_skus):
    size_part = (size or 'STD').upper().replace(' ', '')[:8]
    color_part = (color or 'DEF').upper().replace(' ', '')[:8]
    base = f'HB-{product_id:04d}-{size_part}-{color_part}'
    sku = base
    counter = 1
    while sku in existing_skus:
        sku = f'{base}-{counter}'
        counter += 1
    existing_skus.add(sku)
    return sku


def forwards(apps, schema_editor):
    Product = apps.get_model('products', 'Product')
    ProductVariant = apps.get_model('products', 'ProductVariant')
    ProductImage = apps.get_model('products', 'ProductImage')
    OrderItem = apps.get_model('products', 'OrderItem')
    StockMovement = apps.get_model('products', 'StockMovement')

    existing_skus = set(ProductVariant.objects.values_list('sku', flat=True))

    for product in Product.objects.all().order_by('id'):
        sizes = _parse_csv(product.sizes)
        colors = _parse_csv(product.colors)
        combos = [(s, c) for s in sizes for c in colors]
        is_single = len(combos) == 1

        for size, color in combos:
            sku = _build_sku(product.id, size, color, existing_skus)
            qty = product.stock if is_single else 0
            needs_alloc = (not is_single) and (product.stock > 0)

            variant, created = ProductVariant.objects.get_or_create(
                product=product,
                size=size,
                color=color,
                defaults={
                    'sku': sku,
                    'stock_quantity': qty,
                    'reserved_quantity': 0,
                    'low_stock_threshold': 5,
                    'is_active': not product.is_deleted,
                    'needs_manual_allocation': needs_alloc,
                },
            )
            if created and qty > 0:
                StockMovement.objects.create(
                    variant=variant,
                    operation_type='initial_migration',
                    quantity_delta=qty,
                    reserved_delta=0,
                    stock_before=0,
                    stock_after=qty,
                    reason='Initial stock migrated from Product.stock',
                    idempotency_key=f'init:variant:{variant.id}',
                )

    for item in OrderItem.objects.select_related('product').all():
        variant = (
            ProductVariant.objects.filter(
                product_id=item.product_id,
                size=item.selected_size or '',
                color=item.selected_color or '',
            ).first()
            or ProductVariant.objects.filter(product_id=item.product_id).first()
        )
        update_fields = []
        if variant and item.variant_id != variant.id:
            item.variant = variant
            item.sku = variant.sku
            update_fields.extend(['variant', 'sku'])
        if not item.product_image:
            img = ProductImage.objects.filter(product_id=item.product_id).order_by('-is_primary', 'created_at').first()
            if img and img.image:
                item.product_image = img.image.name
                update_fields.append('product_image')
        if update_fields:
            item.save(update_fields=update_fields)


def backwards(apps, schema_editor):
    # Safe no-op: Product.stock remains intact
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0008_order_delivered_at_order_payment_confirmed_at_and_more'),
    ]

    operations = [
        migrations.RunPython(forwards, backwards),
    ]
