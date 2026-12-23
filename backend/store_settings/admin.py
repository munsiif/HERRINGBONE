from django.contrib import admin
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


@admin.register(GeneralSettings)
class GeneralSettingsAdmin(admin.ModelAdmin):
    list_display = ('store_name', 'store_email', 'currency_code', 'store_status', 'updated_at')


@admin.register(StorefrontSettings)
class StorefrontSettingsAdmin(admin.ModelAdmin):
    list_display = ('allow_customer_registration', 'enable_product_reviews', 'enable_wishlist', 'updated_at')


@admin.register(OrderSettings)
class OrderSettingsAdmin(admin.ModelAdmin):
    list_display = ('order_id_prefix', 'default_order_status', 'return_window_days', 'min_order_amount', 'updated_at')


@admin.register(PaymentSettings)
class PaymentSettingsAdmin(admin.ModelAdmin):
    list_display = ('cod_enabled', 'online_payment_enabled', 'payment_currency', 'updated_at')


@admin.register(ShippingSettings)
class ShippingSettingsAdmin(admin.ModelAdmin):
    list_display = ('shipping_enabled', 'standard_shipping_charge', 'free_shipping_threshold', 'updated_at')


@admin.register(TaxSettings)
class TaxSettingsAdmin(admin.ModelAdmin):
    list_display = ('tax_enabled', 'tax_label', 'default_tax_rate', 'tax_inclusive', 'updated_at')


@admin.register(NotificationSettings)
class NotificationSettingsAdmin(admin.ModelAdmin):
    list_display = ('notification_email', 'order_confirmation_email', 'low_stock_alerts', 'updated_at')


@admin.register(SettingsAuditLog)
class SettingsAuditLogAdmin(admin.ModelAdmin):
    list_display = ('section', 'admin_email', 'ip_address', 'created_at')
    list_filter = ('section', 'created_at')
    readonly_fields = ('admin_user', 'admin_email', 'section', 'changes', 'ip_address', 'user_agent', 'created_at')
