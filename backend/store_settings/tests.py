from decimal import Decimal
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status

from accounts.models import User
from store_settings.models import (
    GeneralSettings,
    OrderSettings,
    PaymentSettings,
    SettingsAuditLog,
    ShippingSettings,
    TaxSettings,
)
from store_settings.services import get_checkout_settings


class AdminSettingsAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_superuser(
            email='admin@herringbone.com',
            password='StrongPassword!2026',
            first_name='Admin',
            last_name='Owner',
        )
        self.customer = User.objects.create_user(
            email='customer@herringbone.com',
            password='StrongPassword!2026',
            first_name='Jane',
            last_name='Doe',
        )

    def test_unauthenticated_cannot_access_admin_settings(self):
        res = self.client.get('/api/v1/settings/')
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_customer_cannot_access_or_update_admin_settings(self):
        self.client.force_authenticate(user=self.customer)
        self.assertEqual(self.client.get('/api/v1/settings/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.patch('/api/v1/settings/general/', {'store_name': 'HACKED'}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(self.client.get('/api/v1/settings/system/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get('/api/v1/settings/security/').status_code, status.HTTP_403_FORBIDDEN)

    def test_public_endpoint_returns_safe_subset_only(self):
        res = self.client.get('/api/v1/settings/public/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('store_name', res.data)
        self.assertNotIn('razorpay_key_secret', res.data)
        self.assertNotIn('smtp_user_masked', res.data)

    def test_admin_can_fetch_and_update_general_settings_with_audit_log(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.patch(
            '/api/v1/settings/general/',
            {'store_name': 'HERRINGBONE ATELIER', 'currency_code': 'INR', 'maintenance_mode': True},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['store_name'], 'HERRINGBONE ATELIER')
        self.assertEqual(res.data['store_status'], 'maintenance')
        self.assertEqual(GeneralSettings.get_solo().store_name, 'HERRINGBONE ATELIER')
        self.assertTrue(SettingsAuditLog.objects.filter(section='general', admin_user=self.admin).exists())

    def test_payment_validation_requires_at_least_one_method(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.patch(
            '/api/v1/settings/payments/',
            {'cod_enabled': False, 'online_payment_enabled': False},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_shipping_and_order_free_shipping_threshold_sync(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.patch(
            '/api/v1/settings/shipping/',
            {'free_shipping_threshold': '3499.00', 'standard_shipping_charge': '199.00'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(OrderSettings.get_solo().free_shipping_threshold, Decimal('3499.00'))
        cfg = get_checkout_settings()
        self.assertEqual(cfg['standard_shipping_charge'], Decimal('199.00'))
        self.assertEqual(cfg['free_shipping_threshold'], Decimal('3499.00'))

    def test_tax_validation_and_checkout_integration(self):
        self.client.force_authenticate(user=self.admin)
        bad = self.client.patch('/api/v1/settings/tax/', {'default_tax_rate': '120.00'}, format='json')
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)

        good = self.client.patch(
            '/api/v1/settings/tax/',
            {'tax_enabled': True, 'default_tax_rate': '12.00', 'tax_inclusive': False},
            format='json',
        )
        self.assertEqual(good.status_code, status.HTTP_200_OK)
        self.assertEqual(get_checkout_settings()['tax_rate'], Decimal('0.1200'))

    def test_admin_change_password_and_audit_does_not_leak_password(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.post(
            '/api/v1/settings/admin-profile/change-password/',
            {
                'current_password': 'StrongPassword!2026',
                'new_password': 'EvenStrongerPassword!2027',
                'confirm_password': 'EvenStrongerPassword!2027',
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.check_password('EvenStrongerPassword!2027'))

        log = SettingsAuditLog.objects.filter(section='password').first()
        self.assertIsNotNone(log)
        self.assertNotIn('EvenStrongerPassword!2027', str(log.changes))
        self.assertNotIn('StrongPassword!2026', str(log.changes))

    def test_system_and_security_info_do_not_expose_secrets(self):
        self.client.force_authenticate(user=self.admin)
        sys_res = self.client.get('/api/v1/settings/system/')
        self.assertEqual(sys_res.status_code, status.HTTP_200_OK)
        self.assertEqual(sys_res.data['api_status'], 'Operational')
        self.assertNotIn('PASSWORD', str(sys_res.data).upper())
        self.assertNotIn('SECRET_KEY', str(sys_res.data).upper())

        sec_res = self.client.get('/api/v1/settings/security/')
        self.assertEqual(sec_res.status_code, status.HTTP_200_OK)
        self.assertIn('password_validators', sec_res.data)
