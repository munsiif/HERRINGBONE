from decimal import Decimal
import re
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from accounts.models import User
from .models import (
    GeneralSettings,
    NotificationSettings,
    OrderSettings,
    PaymentSettings,
    SettingsAuditLog,
    ShippingSettings,
    StorefrontSettings,
    TaxSettings,
)
from .services import get_email_status, get_razorpay_status
from .validators import validate_admin_avatar, validate_store_favicon, validate_store_logo


CURRENCY_SYMBOLS = {
    'INR': '₹',
    'USD': '$',
    'GBP': '£',
    'EUR': '€',
}


def _abs_file_url(serializer, file_field):
    if not file_field:
        return None
    request = serializer.context.get('request')
    try:
        url = file_field.url
    except ValueError:
        return None
    return request.build_absolute_uri(url) if request else url


class GeneralSettingsSerializer(serializers.ModelSerializer):
    store_logo_url = serializers.SerializerMethodField()
    store_favicon_url = serializers.SerializerMethodField()
    updated_by_email = serializers.SerializerMethodField()
    remove_logo = serializers.BooleanField(write_only=True, required=False, default=False)
    remove_favicon = serializers.BooleanField(write_only=True, required=False, default=False)

    class Meta:
        model = GeneralSettings
        fields = [
            'store_name',
            'store_description',
            'store_logo',
            'store_logo_url',
            'store_favicon',
            'store_favicon_url',
            'remove_logo',
            'remove_favicon',
            'store_email',
            'store_phone',
            'business_address',
            'country',
            'state',
            'city',
            'currency_code',
            'currency_symbol',
            'timezone',
            'maintenance_mode',
            'store_status',
            'updated_at',
            'updated_by_email',
        ]
        read_only_fields = ['updated_at', 'updated_by_email', 'store_logo_url', 'store_favicon_url']
        extra_kwargs = {
            'store_logo': {'write_only': True, 'required': False, 'allow_null': True},
            'store_favicon': {'write_only': True, 'required': False, 'allow_null': True},
        }

    def get_store_logo_url(self, obj):
        return _abs_file_url(self, obj.store_logo)

    def get_store_favicon_url(self, obj):
        return _abs_file_url(self, obj.store_favicon)

    def get_updated_by_email(self, obj):
        return obj.updated_by.email if obj.updated_by else None

    def validate_store_name(self, value):
        cleaned = (value or '').strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError('Store name must be at least 2 characters.')
        return cleaned

    def validate_store_phone(self, value):
        cleaned = (value or '').strip()
        if cleaned and not re.match(r'^[+\d\s\-()]{6,25}$', cleaned):
            raise serializers.ValidationError('Enter a valid contact number.')
        return cleaned

    def validate_store_logo(self, value):
        if value:
            validate_store_logo(value)
        return value

    def validate_store_favicon(self, value):
        if value:
            validate_store_favicon(value)
        return value

    def validate(self, attrs):
        currency = attrs.get('currency_code')
        if currency and 'currency_symbol' not in attrs:
            attrs['currency_symbol'] = CURRENCY_SYMBOLS.get(currency, '₹')
        if attrs.get('maintenance_mode') is True:
            attrs['store_status'] = 'maintenance'
        elif attrs.get('maintenance_mode') is False and attrs.get('store_status') == 'maintenance':
            attrs['store_status'] = 'live'
        return attrs

    def update(self, instance, validated_data):
        remove_logo = validated_data.pop('remove_logo', False)
        remove_favicon = validated_data.pop('remove_favicon', False)
        if remove_logo and instance.store_logo:
            instance.store_logo.delete(save=False)
            instance.store_logo = None
        if remove_favicon and instance.store_favicon:
            instance.store_favicon.delete(save=False)
            instance.store_favicon = None
        return super().update(instance, validated_data)


class StorefrontSettingsSerializer(serializers.ModelSerializer):
    updated_by_email = serializers.SerializerMethodField()

    class Meta:
        model = StorefrontSettings
        fields = [
            'allow_customer_registration',
            'allow_guest_checkout',
            'enable_product_reviews',
            'enable_wishlist',
            'enable_newsletter',
            'show_stock_status',
            'allow_out_of_stock_purchase',
            'announcement_enabled',
            'announcement_text',
            'updated_at',
            'updated_by_email',
        ]
        read_only_fields = ['updated_at', 'updated_by_email']

    def get_updated_by_email(self, obj):
        return obj.updated_by.email if obj.updated_by else None

    def validate(self, attrs):
        enabled = attrs.get('announcement_enabled', getattr(self.instance, 'announcement_enabled', False))
        text = attrs.get('announcement_text', getattr(self.instance, 'announcement_text', ''))
        if enabled and not (text or '').strip():
            raise serializers.ValidationError({
                'announcement_text': 'Announcement text is required when the announcement bar is enabled.'
            })
        return attrs


class OrderSettingsSerializer(serializers.ModelSerializer):
    updated_by_email = serializers.SerializerMethodField()

    class Meta:
        model = OrderSettings
        fields = [
            'order_id_prefix',
            'default_order_status',
            'allow_order_cancellation',
            'allow_returns',
            'return_window_days',
            'min_order_amount',
            'free_shipping_threshold',
            'auto_confirm_cod_orders',
            'require_order_confirmation_note',
            'updated_at',
            'updated_by_email',
        ]
        read_only_fields = ['updated_at', 'updated_by_email']

    def get_updated_by_email(self, obj):
        return obj.updated_by.email if obj.updated_by else None

    def validate_order_id_prefix(self, value):
        cleaned = (value or '').strip().upper()
        if not re.match(r'^[A-Z0-9]{1,10}$', cleaned):
            raise serializers.ValidationError(
                'Order ID prefix must be 1–10 uppercase alphanumeric characters.'
            )
        return cleaned

    def validate_return_window_days(self, value):
        if value < 0 or value > 90:
            raise serializers.ValidationError('Return window must be between 0 and 90 days.')
        return value


class PaymentSettingsSerializer(serializers.ModelSerializer):
    updated_by_email = serializers.SerializerMethodField()
    razorpay_configured = serializers.SerializerMethodField()
    razorpay_key_id_masked = serializers.SerializerMethodField()
    razorpay_mode = serializers.SerializerMethodField()

    class Meta:
        model = PaymentSettings
        fields = [
            'cod_enabled',
            'online_payment_enabled',
            'payment_currency',
            'cod_min_order_amount',
            'cod_max_order_amount',
            'payment_instructions',
            'razorpay_configured',
            'razorpay_key_id_masked',
            'razorpay_mode',
            'updated_at',
            'updated_by_email',
        ]
        read_only_fields = [
            'updated_at',
            'updated_by_email',
            'razorpay_configured',
            'razorpay_key_id_masked',
            'razorpay_mode',
        ]

    def get_updated_by_email(self, obj):
        return obj.updated_by.email if obj.updated_by else None

    def get_razorpay_configured(self, obj):
        return get_razorpay_status()['razorpay_configured']

    def get_razorpay_key_id_masked(self, obj):
        return get_razorpay_status()['razorpay_key_id_masked']

    def get_razorpay_mode(self, obj):
        return get_razorpay_status()['razorpay_mode']

    def validate(self, attrs):
        cod_enabled = attrs.get('cod_enabled', getattr(self.instance, 'cod_enabled', True))
        online_enabled = attrs.get('online_payment_enabled', getattr(self.instance, 'online_payment_enabled', True))
        if not cod_enabled and not online_enabled:
            raise serializers.ValidationError(
                'At least one payment method (Cash on Delivery or Online Payment) must remain enabled.'
            )

        cod_min = attrs.get('cod_min_order_amount', getattr(self.instance, 'cod_min_order_amount', Decimal('0.00')))
        cod_max = attrs.get('cod_max_order_amount', getattr(self.instance, 'cod_max_order_amount', Decimal('0.00')))
        if cod_max > 0 and cod_min > cod_max:
            raise serializers.ValidationError({
                'cod_max_order_amount': 'Maximum COD order amount cannot be lower than minimum COD amount.'
            })

        return attrs


class ShippingSettingsSerializer(serializers.ModelSerializer):
    updated_by_email = serializers.SerializerMethodField()

    class Meta:
        model = ShippingSettings
        fields = [
            'shipping_enabled',
            'standard_shipping_charge',
            'free_shipping_threshold',
            'delivery_regions',
            'estimated_delivery_min_days',
            'estimated_delivery_max_days',
            'estimated_delivery_note',
            'updated_at',
            'updated_by_email',
        ]
        read_only_fields = ['updated_at', 'updated_by_email']

    def get_updated_by_email(self, obj):
        return obj.updated_by.email if obj.updated_by else None

    def validate(self, attrs):
        min_d = attrs.get(
            'estimated_delivery_min_days',
            getattr(self.instance, 'estimated_delivery_min_days', 3),
        )
        max_d = attrs.get(
            'estimated_delivery_max_days',
            getattr(self.instance, 'estimated_delivery_max_days', 7),
        )
        if min_d > max_d:
            raise serializers.ValidationError({
                'estimated_delivery_max_days': 'Maximum delivery days must be greater than or equal to minimum delivery days.'
            })
        return attrs


class TaxSettingsSerializer(serializers.ModelSerializer):
    updated_by_email = serializers.SerializerMethodField()

    class Meta:
        model = TaxSettings
        fields = [
            'tax_enabled',
            'tax_label',
            'tax_registration_number',
            'default_tax_rate',
            'tax_inclusive',
            'updated_at',
            'updated_by_email',
        ]
        read_only_fields = ['updated_at', 'updated_by_email']

    def get_updated_by_email(self, obj):
        return obj.updated_by.email if obj.updated_by else None

    def validate_tax_label(self, value):
        cleaned = (value or '').strip()
        if not cleaned:
            raise serializers.ValidationError('Tax label is required (e.g., GST, VAT).')
        return cleaned

    def validate_default_tax_rate(self, value):
        if value < Decimal('0.00') or value > Decimal('100.00'):
            raise serializers.ValidationError('Tax rate must be between 0% and 100%.')
        return value


class NotificationSettingsSerializer(serializers.ModelSerializer):
    updated_by_email = serializers.SerializerMethodField()
    smtp_configured = serializers.SerializerMethodField()
    email_backend_type = serializers.SerializerMethodField()
    from_email = serializers.SerializerMethodField()
    smtp_user_masked = serializers.SerializerMethodField()

    class Meta:
        model = NotificationSettings
        fields = [
            'notification_email',
            'order_confirmation_email',
            'order_status_update_email',
            'customer_registration_email',
            'low_stock_alerts',
            'low_stock_threshold_default',
            'new_order_alerts',
            'return_request_alerts',
            'smtp_configured',
            'email_backend_type',
            'from_email',
            'smtp_user_masked',
            'updated_at',
            'updated_by_email',
        ]
        read_only_fields = [
            'updated_at',
            'updated_by_email',
            'smtp_configured',
            'email_backend_type',
            'from_email',
            'smtp_user_masked',
        ]

    def get_updated_by_email(self, obj):
        return obj.updated_by.email if obj.updated_by else None

    def get_smtp_configured(self, obj):
        return get_email_status()['smtp_configured']

    def get_email_backend_type(self, obj):
        return get_email_status()['email_backend_type']

    def get_from_email(self, obj):
        return get_email_status()['from_email']

    def get_smtp_user_masked(self, obj):
        return get_email_status()['smtp_user_masked']


class AdminProfileSerializer(serializers.ModelSerializer):
    profile_image_url = serializers.SerializerMethodField()
    remove_image = serializers.BooleanField(write_only=True, required=False, default=False)
    role = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id',
            'email',
            'first_name',
            'last_name',
            'phone',
            'profile_image',
            'profile_image_url',
            'remove_image',
            'role',
            'last_login',
            'date_joined',
            'is_superuser',
        ]
        read_only_fields = ['id', 'email', 'role', 'last_login', 'date_joined', 'is_superuser', 'profile_image_url']
        extra_kwargs = {
            'profile_image': {'write_only': True, 'required': False, 'allow_null': True},
        }

    def get_profile_image_url(self, obj):
        return _abs_file_url(self, obj.profile_image)

    def get_role(self, obj):
        return 'Super Administrator' if obj.is_superuser else 'Staff Administrator'

    def validate_phone(self, value):
        cleaned = (value or '').strip()
        if cleaned and not re.match(r'^[+\d\s\-()]{6,20}$', cleaned):
            raise serializers.ValidationError('Enter a valid contact number.')
        return cleaned

    def validate_profile_image(self, value):
        if value:
            validate_admin_avatar(value)
        return value

    def update(self, instance, validated_data):
        remove_image = validated_data.pop('remove_image', False)
        if remove_image and instance.profile_image:
            instance.profile_image.delete(save=False)
            instance.profile_image = None
        return super().update(instance, validated_data)


class AdminChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, required=True)
    new_password = serializers.CharField(write_only=True, required=True)
    confirm_password = serializers.CharField(write_only=True, required=True)

    def validate(self, attrs):
        user = self.context['request'].user
        if not user.check_password(attrs['current_password']):
            raise serializers.ValidationError({'current_password': 'Current password is incorrect.'})
        if attrs['new_password'] != attrs['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'New passwords do not match.'})
        if attrs['current_password'] == attrs['new_password']:
            raise serializers.ValidationError({'new_password': 'New password must be different from your current password.'})
        try:
            validate_password(attrs['new_password'], user=user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'new_password': list(exc.messages)})
        return attrs


class SettingsAuditLogSerializer(serializers.ModelSerializer):
    section_label = serializers.CharField(source='get_section_display', read_only=True)

    class Meta:
        model = SettingsAuditLog
        fields = [
            'id',
            'admin_email',
            'section',
            'section_label',
            'changes',
            'ip_address',
            'created_at',
        ]
