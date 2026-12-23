import platform
import time
import django
from django.conf import settings as django_settings
from django.db import connection, transaction
from django.db.models import Max
from rest_framework import status
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from accounts.permissions import IsAdminUser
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
from .serializers import (
    AdminChangePasswordSerializer,
    AdminProfileSerializer,
    GeneralSettingsSerializer,
    NotificationSettingsSerializer,
    OrderSettingsSerializer,
    PaymentSettingsSerializer,
    SettingsAuditLogSerializer,
    ShippingSettingsSerializer,
    StorefrontSettingsSerializer,
    TaxSettingsSerializer,
)
from .services import (
    get_email_status,
    get_razorpay_status,
    log_settings_change,
    snapshot_model_fields,
)

APP_VERSION = '1.0.0'


def _handle_singleton_view(request, model_cls, serializer_cls, section_key, sync_fn=None):
    instance = model_cls.get_solo()
    if request.method == 'GET':
        serializer = serializer_cls(instance, context={'request': request})
        return Response(serializer.data)

    tracked_fields = [f.name for f in model_cls._meta.fields if f.name not in ('id', 'updated_at', 'updated_by')]
    before = snapshot_model_fields(instance, tracked_fields)

    serializer = serializer_cls(
        instance,
        data=request.data,
        partial=True,
        context={'request': request},
    )
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        updated = serializer.save(updated_by=request.user)
        if sync_fn:
            sync_fn(updated, request.user)
        after = snapshot_model_fields(updated, tracked_fields)
        log_settings_change(request, section_key, before, after)

    return Response(serializer_cls(updated, context={'request': request}).data)


def _sync_order_threshold(shipping_instance, actor):
    order_settings = OrderSettings.get_solo()
    if order_settings.free_shipping_threshold != shipping_instance.free_shipping_threshold:
        order_settings.free_shipping_threshold = shipping_instance.free_shipping_threshold
        order_settings.updated_by = actor
        order_settings.save(update_fields=['free_shipping_threshold', 'updated_by', 'updated_at'])


def _sync_shipping_threshold(order_instance, actor):
    shipping_settings = ShippingSettings.get_solo()
    if shipping_settings.free_shipping_threshold != order_instance.free_shipping_threshold:
        shipping_settings.free_shipping_threshold = order_instance.free_shipping_threshold
        shipping_settings.updated_by = actor
        shipping_settings.save(update_fields=['free_shipping_threshold', 'updated_by', 'updated_at'])


@api_view(['GET'])
@permission_classes([AllowAny])
def public_store_settings(request):
    """Non-sensitive storefront configuration for public consumption."""
    general = GeneralSettings.get_solo()
    storefront = StorefrontSettings.get_solo()
    shipping = ShippingSettings.get_solo()
    tax = TaxSettings.get_solo()
    payment = PaymentSettings.get_solo()
    order = OrderSettings.get_solo()

    logo_url = request.build_absolute_uri(general.store_logo.url) if general.store_logo else None
    favicon_url = request.build_absolute_uri(general.store_favicon.url) if general.store_favicon else None

    return Response({
        'store_name': general.store_name,
        'store_description': general.store_description,
        'store_logo_url': logo_url,
        'store_favicon_url': favicon_url,
        'store_email': general.store_email,
        'store_phone': general.store_phone,
        'currency_code': general.currency_code,
        'currency_symbol': general.currency_symbol,
        'maintenance_mode': general.maintenance_mode,
        'store_status': general.store_status,
        'allow_customer_registration': storefront.allow_customer_registration,
        'enable_product_reviews': storefront.enable_product_reviews,
        'enable_wishlist': storefront.enable_wishlist,
        'enable_newsletter': storefront.enable_newsletter,
        'show_stock_status': storefront.show_stock_status,
        'announcement_enabled': storefront.announcement_enabled,
        'announcement_text': storefront.announcement_text if storefront.announcement_enabled else '',
        'free_shipping_threshold': str(shipping.free_shipping_threshold),
        'standard_shipping_charge': str(shipping.standard_shipping_charge) if shipping.shipping_enabled else '0.00',
        'tax_enabled': tax.tax_enabled,
        'tax_label': tax.tax_label,
        'default_tax_rate': str(tax.default_tax_rate) if tax.tax_enabled else '0.00',
        'tax_inclusive': tax.tax_inclusive,
        'cod_enabled': payment.cod_enabled,
        'online_payment_enabled': payment.online_payment_enabled,
        'return_window_days': order.return_window_days,
        'allow_returns': order.allow_returns,
        'allow_order_cancellation': order.allow_order_cancellation,
    })


@api_view(['GET'])
@permission_classes([IsAdminUser])
def all_settings_overview(request):
    """Fetches all settings sections together for fast initial page hydration."""
    ctx = {'request': request}
    return Response({
        'general': GeneralSettingsSerializer(GeneralSettings.get_solo(), context=ctx).data,
        'storefront': StorefrontSettingsSerializer(StorefrontSettings.get_solo(), context=ctx).data,
        'orders': OrderSettingsSerializer(OrderSettings.get_solo(), context=ctx).data,
        'payments': PaymentSettingsSerializer(PaymentSettings.get_solo(), context=ctx).data,
        'shipping': ShippingSettingsSerializer(ShippingSettings.get_solo(), context=ctx).data,
        'tax': TaxSettingsSerializer(TaxSettings.get_solo(), context=ctx).data,
        'notifications': NotificationSettingsSerializer(NotificationSettings.get_solo(), context=ctx).data,
        'admin_profile': AdminProfileSerializer(request.user, context=ctx).data,
    })


@api_view(['GET', 'PATCH'])
@permission_classes([IsAdminUser])
@parser_classes([MultiPartParser, FormParser, JSONParser])
def general_settings_view(request):
    return _handle_singleton_view(request, GeneralSettings, GeneralSettingsSerializer, 'general')


@api_view(['GET', 'PATCH'])
@permission_classes([IsAdminUser])
def storefront_settings_view(request):
    return _handle_singleton_view(request, StorefrontSettings, StorefrontSettingsSerializer, 'storefront')


@api_view(['GET', 'PATCH'])
@permission_classes([IsAdminUser])
def order_settings_view(request):
    return _handle_singleton_view(
        request,
        OrderSettings,
        OrderSettingsSerializer,
        'orders',
        sync_fn=_sync_shipping_threshold,
    )


@api_view(['GET', 'PATCH'])
@permission_classes([IsAdminUser])
def payment_settings_view(request):
    return _handle_singleton_view(request, PaymentSettings, PaymentSettingsSerializer, 'payments')


@api_view(['GET', 'PATCH'])
@permission_classes([IsAdminUser])
def shipping_settings_view(request):
    return _handle_singleton_view(
        request,
        ShippingSettings,
        ShippingSettingsSerializer,
        'shipping',
        sync_fn=_sync_order_threshold,
    )


@api_view(['GET', 'PATCH'])
@permission_classes([IsAdminUser])
def tax_settings_view(request):
    return _handle_singleton_view(request, TaxSettings, TaxSettingsSerializer, 'tax')


@api_view(['GET', 'PATCH'])
@permission_classes([IsAdminUser])
def notification_settings_view(request):
    return _handle_singleton_view(request, NotificationSettings, NotificationSettingsSerializer, 'notifications')


@api_view(['GET', 'PATCH'])
@permission_classes([IsAdminUser])
@parser_classes([MultiPartParser, FormParser, JSONParser])
def admin_profile_view(request):
    user = request.user
    if request.method == 'GET':
        return Response(AdminProfileSerializer(user, context={'request': request}).data)

    tracked = ['first_name', 'last_name', 'phone', 'profile_image']
    before = snapshot_model_fields(user, tracked)

    serializer = AdminProfileSerializer(
        user,
        data=request.data,
        partial=True,
        context={'request': request},
    )
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        updated = serializer.save()
        after = snapshot_model_fields(updated, tracked)
        log_settings_change(request, 'admin_profile', before, after)

    return Response(AdminProfileSerializer(updated, context={'request': request}).data)


@api_view(['POST'])
@permission_classes([IsAdminUser])
def admin_change_password_view(request):
    serializer = AdminChangePasswordSerializer(data=request.data, context={'request': request})
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    user = request.user
    with transaction.atomic():
        user.set_password(serializer.validated_data['new_password'])
        user.save(update_fields=['password'])
        SettingsAuditLog.objects.create(
            admin_user=user,
            admin_email=user.email,
            section='password',
            changes={'password': {'old': '••••••••', 'new': 'Updated'}},
            ip_address=request.META.get('HTTP_X_FORWARDED_FOR', '').split(',')[0].strip() or request.META.get('REMOTE_ADDR'),
            user_agent=(request.META.get('HTTP_USER_AGENT') or '')[:255],
        )

    return Response({'message': 'Password updated successfully.'})


@api_view(['GET'])
@permission_classes([IsAdminUser])
def security_settings_view(request):
    """Read-only snapshot of actually enforced backend security policies."""
    jwt_cfg = getattr(django_settings, 'SIMPLE_JWT', {})
    drf_cfg = getattr(django_settings, 'REST_FRAMEWORK', {})
    validators = [v.get('NAME', '').split('.')[-1] for v in getattr(django_settings, 'AUTH_PASSWORD_VALIDATORS', [])]

    recent_admin_activity = SettingsAuditLog.objects.select_related('admin_user')[:8]
    user = request.user

    return Response({
        'authentication_type': 'JWT (Bearer Token)',
        'access_token_lifetime_minutes': int(jwt_cfg.get('ACCESS_TOKEN_LIFETIME').total_seconds() // 60)
        if jwt_cfg.get('ACCESS_TOKEN_LIFETIME') else 30,
        'refresh_token_lifetime_hours': int(jwt_cfg.get('REFRESH_TOKEN_LIFETIME').total_seconds() // 3600)
        if jwt_cfg.get('REFRESH_TOKEN_LIFETIME') else 24,
        'check_user_is_active': bool(jwt_cfg.get('CHECK_USER_IS_ACTIVE', True)),
        'password_validators': validators,
        'throttle_rates': drf_cfg.get('DEFAULT_THROTTLE_RATES', {}),
        'debug_mode': bool(django_settings.DEBUG),
        'csrf_middleware_enabled': 'django.middleware.csrf.CsrfViewMiddleware' in django_settings.MIDDLEWARE,
        'two_factor_auth_supported': False,
        'two_factor_note': 'Admin 2FA is not yet enabled on JWT login. Customer OTP login is supported separately.',
        'active_session_tracking_supported': False,
        'failed_login_monitoring_supported': False,
        'admin_account': {
            'email': user.email,
            'is_superuser': user.is_superuser,
            'is_staff': user.is_staff,
            'last_login': user.last_login,
            'date_joined': user.date_joined,
        },
        'recent_changes': SettingsAuditLogSerializer(recent_admin_activity, many=True).data,
    })


@api_view(['GET'])
@permission_classes([IsAdminUser])
def system_information_view(request):
    """Safe, non-sensitive application health and environment summary."""
    db_ok = False
    db_latency_ms = None
    db_engine = 'Unknown'
    try:
        start = time.monotonic()
        with connection.cursor() as cursor:
            cursor.execute('SELECT 1')
            cursor.fetchone()
        db_latency_ms = round((time.monotonic() - start) * 1000, 2)
        db_ok = True
        engine_raw = connection.settings_dict.get('ENGINE', '')
        if 'postgresql' in engine_raw:
            db_engine = 'PostgreSQL'
        elif 'sqlite' in engine_raw:
            db_engine = 'SQLite'
        else:
            db_engine = 'Relational DB'
    except Exception:
        db_ok = False

    last_audit = SettingsAuditLog.objects.aggregate(last_update=Max('created_at')).get('last_update')
    email_status = get_email_status()
    razorpay_status = get_razorpay_status()

    return Response({
        'application_name': GeneralSettings.get_solo().store_name or 'HERRINGBONE',
        'application_version': APP_VERSION,
        'environment': 'Development' if django_settings.DEBUG else 'Production',
        'api_status': 'Operational',
        'backend_status': 'Healthy',
        'database_status': 'Connected' if db_ok else 'Unavailable',
        'database_engine': db_engine,
        'database_latency_ms': db_latency_ms,
        'django_version': django.get_version(),
        'python_version': platform.python_version(),
        'timezone': django_settings.TIME_ZONE,
        'email_service_status': email_status['email_backend_type'],
        'payment_gateway_status': 'Configured' if razorpay_status['razorpay_configured'] else 'Not Configured',
        'payment_gateway_mode': razorpay_status['razorpay_mode'],
        'last_configuration_update': last_audit,
    })


class AuditLogPagination(PageNumberPagination):
    page_size = 15
    page_size_query_param = 'page_size'
    max_page_size = 50


@api_view(['GET'])
@permission_classes([IsAdminUser])
def audit_logs_view(request):
    qs = SettingsAuditLog.objects.all()
    section = (request.query_params.get('section') or '').strip()
    if section:
        qs = qs.filter(section=section)

    paginator = AuditLogPagination()
    page = paginator.paginate_queryset(qs, request)
    serializer = SettingsAuditLogSerializer(page, many=True)
    return paginator.get_paginated_response(serializer.data)
