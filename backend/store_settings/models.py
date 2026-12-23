from decimal import Decimal
from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class SingletonSettingsModel(models.Model):
    """Abstract base enforcing a single database record (pk=1) per settings category."""

    updated_at = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='+',
    )

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class GeneralSettings(SingletonSettingsModel):
    STORE_STATUS_CHOICES = [
        ('live', 'Live & Public'),
        ('maintenance', 'Maintenance Mode'),
        ('hidden', 'Temporarily Hidden'),
    ]

    CURRENCY_CHOICES = [
        ('INR', 'Indian Rupee (INR)'),
        ('USD', 'US Dollar (USD)'),
        ('GBP', 'British Pound (GBP)'),
        ('EUR', 'Euro (EUR)'),
    ]

    store_name = models.CharField(max_length=120, default='HERRINGBONE')
    store_description = models.TextField(
        blank=True,
        default="Timeless menswear crafted in heritage weaves and refined tailoring.",
    )
    store_logo = models.ImageField(upload_to='store_settings/', null=True, blank=True)
    store_favicon = models.ImageField(upload_to='store_settings/', null=True, blank=True)
    store_email = models.EmailField(blank=True, default='concierge@herringbone.com')
    store_phone = models.CharField(max_length=25, blank=True, default='')
    business_address = models.TextField(blank=True, default='')
    country = models.CharField(max_length=100, default='India')
    state = models.CharField(max_length=100, blank=True, default='')
    city = models.CharField(max_length=100, blank=True, default='')
    currency_code = models.CharField(max_length=3, choices=CURRENCY_CHOICES, default='INR')
    currency_symbol = models.CharField(max_length=5, default='₹')
    timezone = models.CharField(max_length=64, default='Asia/Kolkata')
    maintenance_mode = models.BooleanField(default=False)
    store_status = models.CharField(max_length=20, choices=STORE_STATUS_CHOICES, default='live')

    class Meta:
        verbose_name = 'General Settings'
        verbose_name_plural = 'General Settings'

    def __str__(self):
        return f'General Settings ({self.store_name})'


class StorefrontSettings(SingletonSettingsModel):
    allow_customer_registration = models.BooleanField(default=True)
    allow_guest_checkout = models.BooleanField(default=False)
    enable_product_reviews = models.BooleanField(default=True)
    enable_wishlist = models.BooleanField(default=True)
    enable_newsletter = models.BooleanField(default=True)
    show_stock_status = models.BooleanField(default=True)
    allow_out_of_stock_purchase = models.BooleanField(default=False)
    announcement_enabled = models.BooleanField(default=False)
    announcement_text = models.CharField(max_length=220, blank=True, default='')

    class Meta:
        verbose_name = 'Storefront Settings'
        verbose_name_plural = 'Storefront Settings'

    def __str__(self):
        return 'Storefront Settings'


class OrderSettings(SingletonSettingsModel):
    DEFAULT_STATUS_CHOICES = [
        ('pending_payment', 'Pending Payment'),
        ('placed', 'Pending'),
        ('confirmed', 'Confirmed'),
    ]

    order_id_prefix = models.CharField(max_length=10, default='HB')
    default_order_status = models.CharField(
        max_length=20,
        choices=DEFAULT_STATUS_CHOICES,
        default='placed',
    )
    allow_order_cancellation = models.BooleanField(default=True)
    allow_returns = models.BooleanField(default=True)
    return_window_days = models.PositiveIntegerField(
        default=7,
        validators=[MinValueValidator(0), MaxValueValidator(90)],
    )
    min_order_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    free_shipping_threshold = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('2999.00'),
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    auto_confirm_cod_orders = models.BooleanField(default=False)
    require_order_confirmation_note = models.BooleanField(default=False)

    class Meta:
        verbose_name = 'Order Settings'
        verbose_name_plural = 'Order Settings'

    def __str__(self):
        return f'Order Settings ({self.order_id_prefix})'


class PaymentSettings(SingletonSettingsModel):
    """Non-sensitive payment preferences. Gateway secrets are strictly read from environment variables."""

    cod_enabled = models.BooleanField(default=True)
    online_payment_enabled = models.BooleanField(default=True)
    payment_currency = models.CharField(max_length=3, default='INR')
    cod_min_order_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    cod_max_order_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('0.00'),
        help_text='Set to 0 for no upper limit on Cash on Delivery orders.',
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    payment_instructions = models.TextField(blank=True, default='')

    class Meta:
        verbose_name = 'Payment Settings'
        verbose_name_plural = 'Payment Settings'

    def __str__(self):
        return 'Payment Settings'


class ShippingSettings(SingletonSettingsModel):
    shipping_enabled = models.BooleanField(default=True)
    standard_shipping_charge = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('149.00'),
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    free_shipping_threshold = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('2999.00'),
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    delivery_regions = models.TextField(
        blank=True,
        default='India (All Serviceable Pin Codes)',
        help_text='Comma-separated or line-separated list of serviceable regions.',
    )
    estimated_delivery_min_days = models.PositiveIntegerField(
        default=3,
        validators=[MinValueValidator(1), MaxValueValidator(60)],
    )
    estimated_delivery_max_days = models.PositiveIntegerField(
        default=7,
        validators=[MinValueValidator(1), MaxValueValidator(90)],
    )
    estimated_delivery_note = models.CharField(
        max_length=220,
        blank=True,
        default='Dispatched in signature garment packaging with insured courier tracking.',
    )

    class Meta:
        verbose_name = 'Shipping Settings'
        verbose_name_plural = 'Shipping Settings'

    def __str__(self):
        return 'Shipping Settings'


class TaxSettings(SingletonSettingsModel):
    tax_enabled = models.BooleanField(default=True)
    tax_label = models.CharField(max_length=40, default='GST')
    tax_registration_number = models.CharField(max_length=64, blank=True, default='')
    default_tax_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal('5.00'),
        validators=[MinValueValidator(Decimal('0.00')), MaxValueValidator(Decimal('100.00'))],
    )
    tax_inclusive = models.BooleanField(default=False)

    class Meta:
        verbose_name = 'Tax Settings'
        verbose_name_plural = 'Tax Settings'

    def __str__(self):
        return f'Tax Settings ({self.tax_label} {self.default_tax_rate}%)'


class NotificationSettings(SingletonSettingsModel):
    notification_email = models.EmailField(blank=True, default='')
    order_confirmation_email = models.BooleanField(default=True)
    order_status_update_email = models.BooleanField(default=True)
    customer_registration_email = models.BooleanField(default=True)
    low_stock_alerts = models.BooleanField(default=True)
    low_stock_threshold_default = models.PositiveIntegerField(
        default=5,
        validators=[MinValueValidator(1), MaxValueValidator(500)],
    )
    new_order_alerts = models.BooleanField(default=True)
    return_request_alerts = models.BooleanField(default=True)

    class Meta:
        verbose_name = 'Notification Settings'
        verbose_name_plural = 'Notification Settings'

    def __str__(self):
        return 'Notification Settings'


class SettingsAuditLog(models.Model):
    SECTION_CHOICES = [
        ('general', 'General Store'),
        ('storefront', 'Storefront'),
        ('orders', 'Orders'),
        ('payments', 'Payments'),
        ('shipping', 'Shipping'),
        ('tax', 'Tax'),
        ('notifications', 'Notifications'),
        ('admin_profile', 'Admin Profile'),
        ('password', 'Password Change'),
    ]

    admin_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='settings_audit_logs',
    )
    admin_email = models.CharField(max_length=254, blank=True, default='')
    section = models.CharField(max_length=32, choices=SECTION_CHOICES)
    changes = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=255, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['section', '-created_at']),
            models.Index(fields=['-created_at']),
        ]

    def __str__(self):
        return f'{self.section} updated by {self.admin_email} at {self.created_at}'
