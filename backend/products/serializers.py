from rest_framework import serializers
from .models import (
    Category,
    Product,
    ProductImage,
    ProductVariant,
    CartItem,
    WishlistItem,
    Order,
    OrderItem,
    RackCollection,
    RackItem,
)


class CategorySerializer(serializers.ModelSerializer):
    product_count = serializers.IntegerField(source='active_product_count', read_only=True)
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = [
            'id',
            'name',
            'slug',
            'description',
            'image',
            'image_url',
            'is_active',
            'display_order',
            'product_count',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']
        extra_kwargs = {
            'slug': {'required': False, 'allow_blank': True},
            'image': {'required': False, 'allow_null': True},
        }

    def get_image_url(self, obj):
        request = self.context.get('request')
        if obj.image:
            return request.build_absolute_uri(obj.image.url) if request else obj.image.url
        return None

    def validate_name(self, value):
        cleaned = ' '.join(value.strip().split())
        if len(cleaned) < 2:
            raise serializers.ValidationError('Category name must be at least 2 characters.')
        qs = Category.objects.filter(name__iexact=cleaned)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError('A category with this name already exists.')
        return cleaned

    def validate_slug(self, value):
        cleaned = value.strip()
        if not cleaned:
            return ''
        qs = Category.objects.filter(slug__iexact=cleaned)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError('A category with this slug already exists.')
        return cleaned


class ProductImageSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = ['id', 'image_url', 'is_primary', 'sort_order', 'created_at']

    def get_image_url(self, obj):
        request = self.context.get('request')
        if obj.image:
            return request.build_absolute_uri(obj.image.url) if request else obj.image.url
        return None


class ProductVariantNestedSerializer(serializers.ModelSerializer):
    stock_status = serializers.SerializerMethodField()

    class Meta:
        model = ProductVariant
        fields = [
            'id',
            'size',
            'color',
            'sku',
            'stock_quantity',
            'reserved_quantity',
            'low_stock_threshold',
            'is_active',
            'stock_status',
        ]

    def get_stock_status(self, obj):
        if obj.stock_quantity == 0:
            return 'out_of_stock'
        if obj.stock_quantity <= obj.low_stock_threshold:
            return 'low_stock'
        return 'in_stock'


class AdminProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    category_input = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=True,
    )
    images = ProductImageSerializer(many=True, read_only=True)
    variants = ProductVariantNestedSerializer(many=True, read_only=True)
    variant_count = serializers.SerializerMethodField()
    discount_percent = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            'id',
            'name',
            'slug',
            'short_description',
            'description',
            'highlights',
            'tags',
            'attributes',
            'seo_title',
            'seo_description',
            'sizes',
            'colors',
            'price',
            'discount_price',
            'discount_percent',
            'category',
            'category_input',
            'category_name',
            'stock',
            'variant_count',
            'variants',
            'is_published',
            'is_deleted',
            'deleted_at',
            'images',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'is_deleted', 'deleted_at', 'created_at', 'updated_at']
        extra_kwargs = {
            'category': {'required': False},
            'slug': {'required': False, 'allow_blank': True},
            'stock': {'required': False},
        }

    def get_variant_count(self, obj):
        if hasattr(obj, 'annotated_variant_count') and obj.annotated_variant_count is not None:
            return obj.annotated_variant_count
        return obj.variants.count()

    def get_discount_percent(self, obj):
        if obj.discount_price and obj.price and obj.discount_price < obj.price:
            return round(((obj.price - obj.discount_price) / obj.price) * 100)
        return 0

    def validate_name(self, value):
        cleaned = ' '.join(value.strip().split())
        if len(cleaned) < 2:
            raise serializers.ValidationError('Product name must be at least 2 characters.')
        return cleaned

    def validate_slug(self, value):
        cleaned = value.strip()
        if not cleaned:
            return ''
        qs = Product.objects.filter(slug__iexact=cleaned)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError('A product with this slug already exists.')
        return cleaned

    def validate_description(self, value):
        cleaned = value.strip()
        if len(cleaned) < 5:
            raise serializers.ValidationError('Description must be at least 5 characters.')
        return cleaned

    def validate_price(self, value):
        if value <= 0:
            raise serializers.ValidationError('Price must be greater than 0.')
        return value

    def validate_stock(self, value):
        if value < 0:
            raise serializers.ValidationError('Stock cannot be negative.')
        return value

    def validate_category(self, value):
        if value and value.is_deleted:
            raise serializers.ValidationError('Cannot assign a deleted category.')
        return value

    def validate(self, data):
        # Never allow ordinary product updates to silently overwrite stock
        if self.instance is not None:
            data.pop('stock', None)

        category = data.get('category', getattr(self.instance, 'category', None))
        category_input = data.pop('category_input', '').strip()

        if 'category' not in data and category_input:
            cleaned = ' '.join(category_input.split())
            if len(cleaned) < 2:
                raise serializers.ValidationError({
                    'category': 'Category name must be at least 2 characters.'
                })

            existing = Category.objects.filter(name__iexact=cleaned).first()
            if existing:
                if existing.is_deleted:
                    existing.is_deleted = False
                    existing.deleted_at = None
                    existing.save(update_fields=['is_deleted', 'deleted_at'])
                data['category'] = existing
                category = existing
            else:
                created_cat = Category.objects.create(name=cleaned)
                data['category'] = created_cat
                category = created_cat

        elif not category and not self.instance:
            raise serializers.ValidationError({
                'category': 'Please select or enter a category.'
            })

        is_published = data.get('is_published', getattr(self.instance, 'is_published', True))
        if is_published and self.instance and self.instance.is_deleted:
            raise serializers.ValidationError({
                'is_published': 'Cannot publish an archived product. Restore it first.'
            })
        if is_published and category and (category.is_deleted or not category.is_active):
            raise serializers.ValidationError({
                'is_published': 'Cannot publish a product under an inactive or deleted category.'
            })

        price = data.get('price', getattr(self.instance, 'price', None))
        discount = data.get('discount_price', getattr(self.instance, 'discount_price', None))
        if discount is not None:
            if discount <= 0:
                raise serializers.ValidationError({
                    'discount_price': 'Discount price must be greater than 0.'
                })
            if price is not None and discount >= price:
                raise serializers.ValidationError({
                    'discount_price': 'Discount price must be less than regular price.'
                })

        return data


class CustomerProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    category_slug = serializers.CharField(source='category.slug', read_only=True)
    images = ProductImageSerializer(many=True, read_only=True)
    variants = serializers.SerializerMethodField()
    discount_percent = serializers.SerializerMethodField()
    sizes_list = serializers.SerializerMethodField()
    colors_list = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            'id',
            'name',
            'slug',
            'short_description',
            'description',
            'highlights',
            'tags',
            'attributes',
            'seo_title',
            'seo_description',
            'sizes',
            'colors',
            'sizes_list',
            'colors_list',
            'price',
            'discount_price',
            'discount_percent',
            'category',
            'category_name',
            'category_slug',
            'stock',
            'average_rating',
            'review_count',
            'variants',
            'images',
            'created_at',
        ]

    def get_variants(self, obj):
        active = obj.variants.filter(is_active=True)
        return ProductVariantNestedSerializer(active, many=True).data

    def get_discount_percent(self, obj):
        if obj.discount_price and obj.price and obj.discount_price < obj.price:
            return round(((obj.price - obj.discount_price) / obj.price) * 100)
        return 0

    def get_sizes_list(self, obj):
        return [s.strip() for s in obj.sizes.split(',') if s.strip()] if obj.sizes else []

    def get_colors_list(self, obj):
        return [c.strip() for c in obj.colors.split(',') if c.strip()] if obj.colors else []


class CartItemSerializer(serializers.ModelSerializer):
    product_id = serializers.IntegerField(source='product.id', read_only=True)
    name = serializers.CharField(source='product.name', read_only=True)
    slug = serializers.CharField(source='product.slug', read_only=True)
    stock = serializers.SerializerMethodField()
    unit_price = serializers.SerializerMethodField()
    item_total = serializers.SerializerMethodField()
    image_url = serializers.SerializerMethodField()
    max_allowed = serializers.SerializerMethodField()
    is_valid = serializers.SerializerMethodField()
    invalid_reason = serializers.SerializerMethodField()

    class Meta:
        model = CartItem
        fields = [
            'id',
            'product_id',
            'name',
            'slug',
            'stock',
            'selected_size',
            'selected_color',
            'quantity',
            'unit_price',
            'item_total',
            'image_url',
            'max_allowed',
            'is_valid',
            'invalid_reason',
        ]

    def _get_unit_price(self, obj):
        p = obj.product
        if p.discount_price and p.discount_price < p.price:
            return p.discount_price
        return p.price

    def get_unit_price(self, obj):
        return str(self._get_unit_price(obj))

    def get_item_total(self, obj):
        return str(self._get_unit_price(obj) * obj.quantity)

    def get_image_url(self, obj):
        img = obj.product.images.first()
        if img and img.image:
            request = self.context.get('request')
            return request.build_absolute_uri(img.image.url) if request else img.image.url
        return None

    def _get_variant_stock(self, obj):
        variant = ProductVariant.objects.filter(
            product=obj.product,
            size__iexact=obj.selected_size or '',
            color__iexact=obj.selected_color or '',
            is_active=True,
        ).first()
        if variant is not None:
            return variant.stock_quantity
        if not obj.selected_size and not obj.selected_color:
            return obj.product.stock
        return 0

    def get_stock(self, obj):
        return self._get_variant_stock(obj)

    def get_max_allowed(self, obj):
        return min(self._get_variant_stock(obj), CartItem.MAX_QTY_PER_ITEM)

    def get_invalid_reason(self, obj):
        p = obj.product
        if p.is_deleted or not p.is_published or p.category.is_deleted or not p.category.is_active:
            return 'This product is no longer available.'
        v_stock = self._get_variant_stock(obj)
        if v_stock <= 0:
            return 'Currently out of stock.'
        if obj.quantity > v_stock:
            return f'Only {v_stock} left in stock.'
        if obj.quantity > CartItem.MAX_QTY_PER_ITEM:
            return f'Maximum {CartItem.MAX_QTY_PER_ITEM} units allowed.'
        return ''

    def get_is_valid(self, obj):
        return self.get_invalid_reason(obj) == ''


class WishlistItemSerializer(serializers.ModelSerializer):
    product_id = serializers.IntegerField(source='product.id', read_only=True)
    name = serializers.CharField(source='product.name', read_only=True)
    slug = serializers.CharField(source='product.slug', read_only=True)
    category_name = serializers.CharField(source='product.category.name', read_only=True)
    price = serializers.DecimalField(source='product.price', max_digits=10, decimal_places=2, read_only=True)
    discount_price = serializers.DecimalField(
        source='product.discount_price', max_digits=10, decimal_places=2, read_only=True
    )
    stock = serializers.SerializerMethodField()
    image_url = serializers.SerializerMethodField()
    is_available = serializers.SerializerMethodField()

    class Meta:
        model = WishlistItem
        fields = [
            'id',
            'product_id',
            'name',
            'slug',
            'category_name',
            'price',
            'discount_price',
            'stock',
            'image_url',
            'is_available',
            'created_at',
        ]

    def get_image_url(self, obj):
        img = obj.product.images.first()
        if img and img.image:
            request = self.context.get('request')
            return request.build_absolute_uri(img.image.url) if request else img.image.url
        return None

    def get_is_available(self, obj):
        p = obj.product
        return not p.is_deleted and p.is_published and not p.category.is_deleted and p.stock > 0


class OrderItemSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = [
            'id',
            'product',
            'variant',
            'product_name',
            'sku',
            'selected_size',
            'selected_color',
            'unit_price',
            'quantity',
            'line_total',
            'image_url',
        ]

    def get_image_url(self, obj):
        request = self.context.get('request')
        if obj.product_image:
            url = obj.product_image if obj.product_image.startswith('http') else f'/media/{obj.product_image.lstrip("/")}'
            return request.build_absolute_uri(url) if request and not url.startswith('http') else url
        if obj.product:
            img = obj.product.images.first()
            if img and img.image:
                return request.build_absolute_uri(img.image.url) if request else img.image.url
        return None

class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    order_number = serializers.CharField(read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    return_status_label = serializers.CharField(source='get_return_status_display', read_only=True)
    can_cancel = serializers.BooleanField(read_only=True)
    can_request_return = serializers.BooleanField(read_only=True)

    class Meta:
        model = Order
        fields = [
            'id',
            'order_number',
            'shipping_full_name',
            'shipping_phone',
            'shipping_street',
            'shipping_city',
            'shipping_state',
            'shipping_postal_code',
            'shipping_country',
            'subtotal',
            'discount_amount',
            'shipping_charge',
            'tax_amount',
            'total_amount',
            'coupon_code',
            'status',
            'status_label',
            'payment_method',
            'payment_status',
            'cancel_reason',
            'cancelled_at',
            'return_status',
            'return_status_label',
            'return_reason',
            'return_requested_at',
            'can_cancel',
            'can_request_return',
            'razorpay_order_id',
            'razorpay_payment_id',
            'delivered_at',
            'items',
            'created_at',
        ]


class RackItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = RackItem
        fields = [
            'id',
            'product_slug',
            'title',
            'subtitle',
            'badge_text',
            'fit_note',
            'rack_image_url',
            'front_image_url',
            'back_image_url',
            'sort_order',
        ]


class RackCollectionSerializer(serializers.ModelSerializer):
    items = RackItemSerializer(many=True, read_only=True)

    class Meta:
        model = RackCollection
        fields = [
            'id',
            'title',
            'slug',
            'cta_label',
            'cta_url',
            'is_active',
            'items',
        ]
