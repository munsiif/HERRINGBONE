from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework import status

from .models import User, OTP, Address


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class CustomerAuthAndAccountTests(TestCase):

    def setUp(self):
        self.client = APIClient()
        self.customer_data = {
            'first_name': 'Alistair',
            'last_name': 'Vance',
            'email': 'alistair@example.com',
            'phone': '+919876543210',
            'password': 'SavileRow2026!',
            'confirm_password': 'SavileRow2026!',
        }

    def _create_verified_customer(self, email='patron@example.com', password='SavileRow2026!'):
        return User.objects.create_user(
            email=email,
            password=password,
            first_name='John',
            last_name='Doe',
            phone='+919876543210',
            is_active=True,
        )

    def test_register_rejects_symbols_in_name(self):
        bad_data = {**self.customer_data, 'first_name': 'Alistair$%123'}
        res = self.client.post('/api/v1/auth/user/register/', bad_data, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('first_name', res.data)

    def test_register_and_otp_activation(self):
        res = self.client.post('/api/v1/auth/user/register/', self.customer_data, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        user = User.objects.get(email='alistair@example.com')
        self.assertFalse(user.is_active)

        otp = OTP.objects.filter(email='alistair@example.com', otp_type='register').first()
        self.assertIsNotNone(otp)

        verify_res = self.client.post(
            '/api/v1/auth/user/verify-otp/',
            {'email': 'alistair@example.com', 'otp': otp.code, 'otp_type': 'register'},
            format='json',
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)

        user.refresh_from_db()
        self.assertTrue(user.is_active)

    def test_customer_login_with_email_otp(self):
        self._create_verified_customer()

        login_res = self.client.post(
            '/api/v1/auth/user/login/',
            {'email': 'patron@example.com', 'password': 'SavileRow2026!'},
            format='json',
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.assertTrue(login_res.data.get('requires_otp'))

        otp = OTP.objects.filter(email='patron@example.com', otp_type='login').first()
        self.assertIsNotNone(otp)

        verify_res = self.client.post(
            '/api/v1/auth/user/login/verify-otp/',
            {'email': 'patron@example.com', 'otp': otp.code},
            format='json',
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertIn('access', verify_res.data)
        self.assertIn('refresh', verify_res.data)

    def test_staff_cannot_login_as_customer(self):
        User.objects.create_superuser(email='admin@example.com', password='AdminPass2026!')
        res = self.client.post(
            '/api/v1/auth/user/login/',
            {'email': 'admin@example.com', 'password': 'AdminPass2026!'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_customer_cannot_access_admin_dashboard(self):
        customer = self._create_verified_customer()
        self.client.force_authenticate(user=customer)
        res = self.client.get('/api/v1/auth/admin/dashboard/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_profile_update_and_change_password(self):
        customer = self._create_verified_customer()
        self.client.force_authenticate(user=customer)

        res = self.client.put(
            '/api/v1/auth/user/profile/',
            {'first_name': 'Edward', 'last_name': 'Sterling', 'phone': '+919999888877'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        customer.refresh_from_db()
        self.assertEqual(customer.first_name, 'Edward')

        pw_res = self.client.post(
            '/api/v1/auth/user/change-password/',
            {
                'old_password': 'SavileRow2026!',
                'new_password': 'NewSavileRow2026!',
                'confirm_password': 'NewSavileRow2026!',
            },
            format='json',
        )
        self.assertEqual(pw_res.status_code, status.HTTP_200_OK)
        customer.refresh_from_db()
        self.assertTrue(customer.check_password('NewSavileRow2026!'))

    def test_address_crud_and_default_selection(self):
        customer = self._create_verified_customer()
        self.client.force_authenticate(user=customer)

        addr1_res = self.client.post(
            '/api/v1/auth/user/addresses/',
            {
                'full_name': 'John Doe',
                'phone': '+919876543210',
                'street_address': '14 Savile Row',
                'city': 'Mumbai',
                'state': 'Maharashtra',
                'postal_code': '400001',
                'country': 'India',
            },
            format='json',
        )
        self.assertEqual(addr1_res.status_code, status.HTTP_201_CREATED)
        addr1_id = addr1_res.data['address']['id']
        self.assertTrue(addr1_res.data['address']['is_default'])

        addr2_res = self.client.post(
            '/api/v1/auth/user/addresses/',
            {
                'full_name': 'John Doe',
                'phone': '+919876543210',
                'street_address': '221B Baker St',
                'city': 'Delhi',
                'state': 'Delhi',
                'postal_code': '110001',
                'country': 'India',
            },
            format='json',
        )
        self.assertEqual(addr2_res.status_code, status.HTTP_201_CREATED)
        addr2_id = addr2_res.data['address']['id']

        set_def = self.client.patch(f'/api/v1/auth/user/addresses/{addr2_id}/default/')
        self.assertEqual(set_def.status_code, status.HTTP_200_OK)
        self.assertTrue(Address.objects.get(id=addr2_id).is_default)
        self.assertFalse(Address.objects.get(id=addr1_id).is_default)

        del_res = self.client.delete(f'/api/v1/auth/user/addresses/{addr2_id}/')
        self.assertEqual(del_res.status_code, status.HTTP_200_OK)
        self.assertTrue(Address.objects.get(id=addr1_id).is_default)
