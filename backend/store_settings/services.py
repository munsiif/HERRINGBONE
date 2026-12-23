from decimal import Decimal
from django.conf import settings as django_settings
from django.db.models.fields.files import FieldFile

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

SENSITIVE_AUDIT_FIELDS = frozenset({
    'password',
    'current_password',
    'new_password',
    'confirm_password',
    'secret',
    'token',
    'api_key',
    'razorpay_key_secret',
    'email_host_password',
})


def _serialize_audit_value(val):
    if isinstance(val, FieldFile):
        return val.name if val and val.name else ''
    if isinstance(val, Decimal):
        return str(val)
    if val is None or isinstance(val, (bool, int, float, str)):
        return val
    return str(val)


def get_client_ip(request):
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        return x_forwarded_for.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR')


def log_settings_change(request, section, before_data, after_data):
    """Records a sanitized diff of non-sensitive fields changed by an admin."""
    diff = {}
    all_keys = set(before_data.keys()) | set(after_data.keys())
    for key in sorted(all_keys):
        if key in ('updated_at', 'updated_by', 'id'):
            continue
        if any(sens in key.lower() for sens in SENSITIVE_AUDIT_FIELDS):
            continue
        old_val = _serialize_audit_value(before_data.get(key))
        new_val = _serialize_audit_value(after_data.get(key))
        if old_val != new_val:
            diff[key] = {'old': old_val, 'new': new_val}

    if not diff:
        return None

    user = request.user if request.user and request.user.is_authenticated else None
    ua = (request.META.get('HTTP_USER_AGENT') or '')[:255]
    return SettingsAuditLog.objects.create(
        admin_user=user,
        admin_email=user.email if user else '',
        section=section,
        changes=diff,
        ip_address=get_client_ip(request),
        user_agent=ua,
    )


def snapshot_model_fields(instance, fields):
    return {f: _serialize_audit_value(getattr(instance, f, None)) for f in fields}


def get_razorpay_status():
    key_id = (getattr(django_settings, 'RAZORPAY_KEY_ID', '') or '').strip()
    key_secret = (getattr(django_settings, 'RAZORPAY_KEY_SECRET', '') or '').strip()
    configured = bool(key_id and key_secret)
    masked_key = ''
    if key_id:
        if len(key_id) > 8:
            masked_key = f'{key_id[:8]}••••{key_id[-4:]}'
        else:
            masked_key = '••••'
    mode = 'live' if key_id.startswith('rzp_live_') else ('test' if key_id.startswith('rzp_test_') else 'unconfigured')
    return {
        'razorpay_configured': configured,
        'razorpay_key_id_masked': masked_key,
        'razorpay_mode': mode,
    }


def get_email_status():
    backend = getattr(django_settings, 'EMAIL_BACKEND', '') or ''
    is_smtp = 'smtp' in backend.lower()
    host_user = (getattr(django_settings, 'EMAIL_HOST_USER', '') or '').strip()
    masked_user = ''
    if host_user and '@' in host_user:
        local, domain = host_user.split('@', 1)
        masked_user = f'{local[:2]}•••@{domain}' if len(local) > 2 else f'•••@{domain}'
    return {
        'smtp_configured': is_smtp,
        'email_backend_type': 'SMTP' if is_smtp else 'Console (Development)',
        'from_email': getattr(django_settings, 'DEFAULT_FROM_EMAIL', 'noreply@herringbone.com'),
        'smtp_user_masked': masked_user,
    }


def get_checkout_settings():
    """
    Returns live shipping, tax, order, and payment preferences for checkout & invoice logic.
    Falls back safely to original defaults if tables are unavailable during migrations.
    """
    defaults = {
        'free_shipping_threshold': Decimal('2999.00'),
        'standard_shipping_charge': Decimal('149.00'),
        'shipping_enabled': True,
        'tax_enabled': True,
        'tax_label': 'GST',
        'tax_rate': Decimal('0.05'),
        'tax_rate_percent': Decimal('5.00'),
        'tax_inclusive': False,
        'cod_enabled': True,
        'online_payment_enabled': True,
        'cod_min_order_amount': Decimal('0.00'),
        'cod_max_order_amount': Decimal('0.00'),
        'min_order_amount': Decimal('0.00'),
        'allow_order_cancellation': True,
        'allow_returns': True,
        'return_window_days': 7,
        'order_id_prefix': 'HB',
        'currency_code': 'INR',
        'currency_symbol': '₹',
        'store_name': 'HERRINGBONE',
    }
    try:
        shipping = ShippingSettings.get_solo()
        tax = TaxSettings.get_solo()
        payment = PaymentSettings.get_solo()
        order = OrderSettings.get_solo()
        general = GeneralSettings.get_solo()
        rate_pct = tax.default_tax_rate if tax.tax_enabled else Decimal('0.00')
        return {
            'free_shipping_threshold': shipping.free_shipping_threshold,
            'standard_shipping_charge': shipping.standard_shipping_charge if shipping.shipping_enabled else Decimal('0.00'),
            'shipping_enabled': shipping.shipping_enabled,
            'tax_enabled': tax.tax_enabled,
            'tax_label': tax.tax_label or 'GST',
            'tax_rate': (rate_pct / Decimal('100')).quantize(Decimal('0.0001')),
            'tax_rate_percent': rate_pct,
            'tax_inclusive': tax.tax_inclusive,
            'cod_enabled': payment.cod_enabled,
            'online_payment_enabled': payment.online_payment_enabled,
            'cod_min_order_amount': payment.cod_min_order_amount,
            'cod_max_order_amount': payment.cod_max_order_amount,
            'min_order_amount': order.min_order_amount,
            'allow_order_cancellation': order.allow_order_cancellation,
            'allow_returns': order.allow_returns,
            'return_window_days': order.return_window_days,
            'order_id_prefix': order.order_id_prefix or 'HB',
            'currency_code': general.currency_code or 'INR',
            'currency_symbol': general.currency_symbol or '₹',
            'store_name': general.store_name or 'HERRINGBONE',
        }
    except Exception:
        return defaults
