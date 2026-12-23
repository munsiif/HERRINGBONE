from rest_framework import serializers

from .models import (
    Category,
    Coupon,
    CouponRedemption,
    Order,
    OrderStatusHistory,
    Product,
    ProductReview,
    ProductReviewImage,
    ProductVariant,
    ReturnRequest,
    ReturnRequestItem,
    ReviewModerationLog,
    ReviewReport,
    StockMovement,
)
from .serializers import OrderItemSerializer
from .services import order_service


class OrderStatusHistorySerializer(serializers.ModelSerializer):
    changed_by_email = serializers.CharField(source='changed_by.email', read_only=True, default='')

    class Meta:
        model = OrderStatusHistory
        fields = ['id', 'from_status', 'to_status', 'changed_by_email', 'note', 'created_at']


class AdminReturnRequestItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='order_item.product_name', read_only=True)
    sku = serializers.CharField(source='order_item.sku', read_only=True)
    selected_size = serializers.CharField(source='order_item.selected_size', read_only=True)
    selected_color = serializers.CharField(source='order_item.selected_color', read_only=True)
    purchased_quantity = serializers.IntegerField(source='order_item.quantity', read_only=True)
    unit_price = serializers.DecimalField(
        source='order_item.unit_price', max_digits=10, decimal_places=2, read_only=True
    )

    class Meta:
        model = ReturnRequestItem
        fields = [
            'id',
            'order_item_id',
            'product_name',
            'sku',
            'selected_size',
            'selected_color',
            'purchased_quantity',
            'unit_price',
            'quantity',
            'restock',
            'restocked',
            'restocked_at',
        ]


class AdminReturnRequestSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source='order.order_number', read_only=True)
    customer_name = serializers.SerializerMethodField()
    customer_email = serializers.CharField(source='user.email', read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    reviewed_by_email = serializers.CharField(source='reviewed_by.email', read_only=True, default='')
    received_by_email = serializers.CharField(source='received_by.email', read_only=True, default='')
    items = AdminReturnRequestItemSerializer(many=True, read_only=True)

    class Meta:
        model = ReturnRequest
        fields = [
            'id',
            'order_id',
            'order_number',
            'customer_name',
            'customer_email',
            'status',
            'status_label',
            'reason',
            'requested_at',
            'reviewed_by_email',
            'reviewed_at',
            'admin_note',
            'received_by_email',
            'received_at',
            'inspection_note',
            'completed_at',
            'items',
        ]

    def get_customer_name(self, obj):
        full = f'{obj.user.first_name} {obj.user.last_name}'.strip()
        return full or obj.order.shipping_full_name or obj.user.email


class AdminOrderListSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(read_only=True)
    customer_id = serializers.IntegerField(source='user.id', read_only=True)
    customer_name = serializers.SerializerMethodField()
    customer_email = serializers.CharField(source='user.email', read_only=True)
    customer_phone = serializers.SerializerMethodField()
    item_count = serializers.SerializerMethodField()
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    payment_status_label = serializers.CharField(source='get_payment_status_display', read_only=True)
    payment_method_label = serializers.CharField(source='get_payment_method_display', read_only=True)
    allowed_transitions = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            'id',
            'order_number',
            'created_at',
            'customer_id',
            'customer_name',
            'customer_email',
            'customer_phone',
            'item_count',
            'total_amount',
            'payment_method',
            'payment_method_label',
            'payment_status',
            'payment_status_label',
            'status',
            'status_label',
            'return_status',
            'allowed_transitions',
        ]

    def get_customer_name(self, obj):
        full = f'{obj.user.first_name} {obj.user.last_name}'.strip()
        return full or obj.shipping_full_name or obj.user.email

    def get_customer_phone(self, obj):
        return obj.user.phone or obj.shipping_phone or ''

    def get_item_count(self, obj):
        if hasattr(obj, 'annotated_item_count') and obj.annotated_item_count is not None:
            return obj.annotated_item_count
        return sum(i.quantity for i in obj.items.all())

    def get_allowed_transitions(self, obj):
        return order_service.get_allowed_admin_transitions(obj)


class AdminOrderDetailSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(read_only=True)
    customer_id = serializers.IntegerField(source='user.id', read_only=True)
    customer_name = serializers.SerializerMethodField()
    customer_email = serializers.CharField(source='user.email', read_only=True)
    customer_phone = serializers.SerializerMethodField()
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    payment_status_label = serializers.CharField(source='get_payment_status_display', read_only=True)
    payment_method_label = serializers.CharField(source='get_payment_method_display', read_only=True)
    return_status_label = serializers.CharField(source='get_return_status_display', read_only=True)
    items = OrderItemSerializer(many=True, read_only=True)
    status_history = OrderStatusHistorySerializer(many=True, read_only=True)
    return_requests = AdminReturnRequestSerializer(many=True, read_only=True)
    allowed_transitions = serializers.SerializerMethodField()
    can_confirm_cod_payment = serializers.SerializerMethodField()
    can_confirm_refund = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            'id',
            'order_number',
            'customer_id',
            'customer_name',
            'customer_email',
            'customer_phone',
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
            'payment_method_label',
            'payment_status',
            'payment_status_label',
            'payment_confirmed_at',
            'reservation_expires_at',
            'delivered_at',
            'cancel_reason',
            'cancelled_at',
            'refund_reference',
            'refund_initiated_at',
            'refund_completed_at',
            'refund_note',
            'return_status',
            'return_status_label',
            'razorpay_order_id',
            'razorpay_payment_id',
            'items',
            'status_history',
            'return_requests',
            'allowed_transitions',
            'can_confirm_cod_payment',
            'can_confirm_refund',
            'created_at',
            'updated_at',
        ]

    def get_customer_name(self, obj):
        full = f'{obj.user.first_name} {obj.user.last_name}'.strip()
        return full or obj.shipping_full_name or obj.user.email

    def get_customer_phone(self, obj):
        return obj.user.phone or obj.shipping_phone or ''

    def get_allowed_transitions(self, obj):
        return order_service.get_allowed_admin_transitions(obj)

    def get_can_confirm_cod_payment(self, obj):
        return (
            obj.payment_method == 'cod'
            and obj.status != 'cancelled'
            and obj.payment_status == 'pending'
        )

    def get_can_confirm_refund(self, obj):
        return (
            obj.payment_method == 'razorpay'
            and obj.payment_status == 'refund_pending'
        )


class AdminProductVariantSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    category_name = serializers.CharField(source='product.category.name', read_only=True)
    stock_status = serializers.SerializerMethodField()

    class Meta:
        model = ProductVariant
        fields = [
            'id',
            'product',
            'product_name',
            'category_name',
            'size',
            'color',
            'sku',
            'stock_quantity',
            'reserved_quantity',
            'low_stock_threshold',
            'is_active',
            'needs_manual_allocation',
            'stock_status',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'reserved_quantity', 'created_at', 'updated_at']

    def get_stock_status(self, obj):
        if obj.stock_quantity == 0:
            return 'out_of_stock'
        if obj.stock_quantity <= obj.low_stock_threshold:
            return 'low_stock'
        return 'in_stock'


class StockMovementSerializer(serializers.ModelSerializer):
    variant_sku = serializers.CharField(source='variant.sku', read_only=True)
    product_name = serializers.CharField(source='variant.product.name', read_only=True)
    operation_label = serializers.CharField(source='get_operation_type_display', read_only=True)
    order_number = serializers.CharField(source='order.order_number', read_only=True, default='')
    created_by_email = serializers.CharField(source='created_by.email', read_only=True, default='')

    class Meta:
        model = StockMovement
        fields = [
            'id',
            'variant_sku',
            'product_name',
            'operation_type',
            'operation_label',
            'quantity_delta',
            'reserved_delta',
            'stock_before',
            'stock_after',
            'reason',
            'order_id',
            'order_number',
            'created_by_email',
            'created_at',
        ]


class AdminCouponRedemptionSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source='order.order_number', read_only=True)
    customer_name = serializers.SerializerMethodField()
    customer_email = serializers.CharField(source='user.email', read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = CouponRedemption
        fields = [
            'id',
            'order_id',
            'order_number',
            'customer_name',
            'customer_email',
            'discount_amount',
            'status',
            'status_label',
            'created_at',
        ]

    def get_customer_name(self, obj):
        full = f'{obj.user.first_name} {obj.user.last_name}'.strip()
        return full or obj.user.email


class AdminCouponSerializer(serializers.ModelSerializer):
    status = serializers.CharField(source='computed_status', read_only=True)
    discount_type_label = serializers.CharField(source='get_discount_type_display', read_only=True)
    remaining_uses = serializers.SerializerMethodField()
    eligible_products = serializers.PrimaryKeyRelatedField(
        many=True, queryset=Product.objects.filter(is_deleted=False), required=False
    )
    eligible_categories = serializers.PrimaryKeyRelatedField(
        many=True, queryset=Category.objects.filter(is_deleted=False), required=False
    )
    excluded_products = serializers.PrimaryKeyRelatedField(
        many=True, queryset=Product.objects.filter(is_deleted=False), required=False
    )
    excluded_categories = serializers.PrimaryKeyRelatedField(
        many=True, queryset=Category.objects.filter(is_deleted=False), required=False
    )

    class Meta:
        model = Coupon
        fields = [
            'id',
            'code',
            'name',
            'description',
            'discount_type',
            'discount_type_label',
            'discount_value',
            'min_order_amount',
            'min_cart_quantity',
            'max_discount',
            'valid_from',
            'valid_until',
            'usage_limit',
            'used_count',
            'remaining_uses',
            'per_user_limit',
            'first_time_only',
            'allow_stacking',
            'eligible_products',
            'eligible_categories',
            'excluded_products',
            'excluded_categories',
            'is_active',
            'status',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'used_count', 'created_at', 'updated_at']

    def get_remaining_uses(self, obj):
        if obj.usage_limit is None:
            return None
        return max(0, obj.usage_limit - obj.used_count)

    def validate_code(self, value):
        cleaned = value.strip().upper().replace(' ', '')
        if len(cleaned) < 3:
            raise serializers.ValidationError('Coupon code must be at least 3 characters.')
        qs = Coupon.objects.filter(code__iexact=cleaned)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError('A coupon with this code already exists.')
        return cleaned

    def validate(self, data):
        discount_type = data.get('discount_type', getattr(self.instance, 'discount_type', 'percent'))
        discount_value = data.get('discount_value', getattr(self.instance, 'discount_value', 0))
        valid_from = data.get('valid_from', getattr(self.instance, 'valid_from', None))
        valid_until = data.get('valid_until', getattr(self.instance, 'valid_until', None))
        min_order = data.get('min_order_amount', getattr(self.instance, 'min_order_amount', 0))
        max_disc = data.get('max_discount', getattr(self.instance, 'max_discount', None))
        usage_limit = data.get('usage_limit', getattr(self.instance, 'usage_limit', None))
        per_user_limit = data.get('per_user_limit', getattr(self.instance, 'per_user_limit', None))

        if discount_type == 'percent':
            if discount_value <= 0 or discount_value > 100:
                raise serializers.ValidationError({
                    'discount_value': 'Percentage discount must be between 0.01 and 100.'
                })
        elif discount_type == 'flat':
            if discount_value <= 0:
                raise serializers.ValidationError({
                    'discount_value': 'Flat discount must be greater than 0.'
                })
        elif discount_type == 'free_shipping':
            data['discount_value'] = 0

        if min_order is not None and min_order < 0:
            raise serializers.ValidationError({
                'min_order_amount': 'Minimum order amount cannot be negative.'
            })
        if max_disc is not None and max_disc <= 0:
            raise serializers.ValidationError({
                'max_discount': 'Maximum discount cap must be greater than 0.'
            })
        if valid_from and valid_until and valid_until <= valid_from:
            raise serializers.ValidationError({
                'valid_until': 'Expiry date & time must be after start date & time.'
            })
        if usage_limit is not None and usage_limit < 1:
            raise serializers.ValidationError({
                'usage_limit': 'Total usage limit must be at least 1.'
            })
        if self.instance and usage_limit is not None and usage_limit < self.instance.used_count:
            raise serializers.ValidationError({
                'usage_limit': f'Usage limit cannot be less than already used count ({self.instance.used_count}).'
            })
        if per_user_limit is not None and per_user_limit < 1:
            raise serializers.ValidationError({
                'per_user_limit': 'Per-customer limit must be at least 1.'
            })

        elig_p = {p.id for p in data.get('eligible_products', getattr(self.instance, 'eligible_products', Coupon.eligible_products).all() if self.instance and 'eligible_products' not in data else data.get('eligible_products', []))}
        excl_p = {p.id for p in data.get('excluded_products', getattr(self.instance, 'excluded_products', Coupon.excluded_products).all() if self.instance and 'excluded_products' not in data else data.get('excluded_products', []))}
        if elig_p & excl_p:
            raise serializers.ValidationError(
                'A product cannot be in both eligible and excluded products.'
            )

        elig_c = {c.id for c in data.get('eligible_categories', getattr(self.instance, 'eligible_categories', Coupon.eligible_categories).all() if self.instance and 'eligible_categories' not in data else data.get('eligible_categories', []))}
        excl_c = {c.id for c in data.get('excluded_categories', getattr(self.instance, 'excluded_categories', Coupon.excluded_categories).all() if self.instance and 'excluded_categories' not in data else data.get('excluded_categories', []))}
        if elig_c & excl_c:
            raise serializers.ValidationError(
                'A category cannot be in both eligible and excluded categories.'
            )

        return data


class ReviewImageSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = ProductReviewImage
        fields = ['id', 'image_url', 'created_at']

    def get_image_url(self, obj):
        request = self.context.get('request')
        if obj.image:
            return request.build_absolute_uri(obj.image.url) if request else obj.image.url
        return None


class ReviewModerationLogSerializer(serializers.ModelSerializer):
    actor_email = serializers.CharField(source='actor.email', read_only=True, default='')

    class Meta:
        model = ReviewModerationLog
        fields = ['id', 'from_status', 'to_status', 'actor_email', 'reason', 'created_at']


class ReviewReportSerializer(serializers.ModelSerializer):
    reporter_email = serializers.CharField(source='user.email', read_only=True)

    class Meta:
        model = ReviewReport
        fields = ['id', 'reporter_email', 'reason', 'created_at']


class AdminReviewListSerializer(serializers.ModelSerializer):
    customer_name = serializers.SerializerMethodField()
    customer_email = serializers.CharField(source='user.email', read_only=True)
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_slug = serializers.CharField(source='product.slug', read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    images = ReviewImageSerializer(many=True, read_only=True)

    class Meta:
        model = ProductReview
        fields = [
            'id',
            'user_id',
            'customer_name',
            'customer_email',
            'product_id',
            'product_name',
            'product_slug',
            'order_id',
            'rating',
            'title',
            'description',
            'is_verified_purchase',
            'status',
            'status_label',
            'helpful_count',
            'report_count',
            'admin_response',
            'admin_response_at',
            'images',
            'created_at',
            'updated_at',
        ]

    def get_customer_name(self, obj):
        full = f'{obj.user.first_name} {obj.user.last_name}'.strip()
        return full or obj.user.email


class AdminReviewDetailSerializer(AdminReviewListSerializer):
    product_image = serializers.SerializerMethodField()
    moderated_by_email = serializers.CharField(source='moderated_by.email', read_only=True, default='')
    admin_response_by_email = serializers.CharField(
        source='admin_response_by.email', read_only=True, default=''
    )
    moderation_logs = ReviewModerationLogSerializer(many=True, read_only=True)
    reports = ReviewReportSerializer(many=True, read_only=True)

    class Meta(AdminReviewListSerializer.Meta):
        fields = AdminReviewListSerializer.Meta.fields + [
            'product_image',
            'moderation_reason',
            'moderated_by_email',
            'moderated_at',
            'admin_response_by_email',
            'moderation_logs',
            'reports',
        ]

    def get_product_image(self, obj):
        img = obj.product.images.first()
        if img and img.image:
            request = self.context.get('request')
            return request.build_absolute_uri(img.image.url) if request else img.image.url
        return None
