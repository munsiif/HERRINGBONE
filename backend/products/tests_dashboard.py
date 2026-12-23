from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from .models import (
    Category,
    Coupon,
    CouponRedemption,
    Order,
    OrderItem,
    Product,
    ProductReview,
    ProductVariant,
)

User = get_user_model()


class AdminDashboardAnalyticsTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_superuser(
            email='admin@herringbone.test',
            password='Password123!',
            first_name='Admin',
            last_name='User',
        )
        self.customer1 = User.objects.create_user(
            email='cust1@herringbone.test',
            password='Password123!',
            first_name='Arthur',
            last_name='Pendleton',
        )
        self.customer2 = User.objects.create_user(
            email='cust2@herringbone.test',
            password='Password123!',
            first_name='Julian',
            last_name='Vance',
            is_active=False,
        )

    def _auth_admin(self):
        self.client.force_authenticate(user=self.admin)

    def _auth_customer(self):
        self.client.force_authenticate(user=self.customer1)

    def test_authorization_enforced_on_all_dashboard_endpoints(self):
        urls = [
            reverse('admin_dashboard_summary'),
            reverse('admin_dashboard_revenue_analytics'),
            reverse('admin_dashboard_top_products'),
            reverse('admin_dashboard_customer_analytics'),
            reverse('admin_dashboard_orders'),
        ]
        # Unauthenticated
        for url in urls:
            res = self.client.get(url)
            self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Customer forbidden
        self._auth_customer()
        for url in urls:
            res = self.client.get(url)
            self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Admin allowed
        self._auth_admin()
        for url in urls:
            res = self.client.get(url)
            self.assertEqual(res.status_code, status.HTTP_200_OK)

    def test_empty_database_handling(self):
        self._auth_admin()
        res = self.client.get(reverse('admin_dashboard_summary'))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        kpis = res.data['kpis']
        self.assertEqual(kpis['period_net_revenue'], '0.00')
        self.assertEqual(kpis['average_order_value'], '0.00')
        self.assertEqual(kpis['total_orders'], 0)
        self.assertEqual(kpis['total_customers'], 2)
        self.assertEqual(kpis['active_customers'], 1)
        self.assertEqual(res.data['review_overview']['average_rating'], '0.00')
        self.assertIsNone(res.data['comparisons']['revenue_pct'])

    def test_date_range_validation(self):
        self._auth_admin()
        res = self.client.get(reverse('admin_dashboard_summary'), {'range': 'invalid'})
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

        res2 = self.client.get(
            reverse('admin_dashboard_summary'),
            {'range': 'custom', 'start_date': '2026-12-10', 'end_date': '2026-12-01'},
        )
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)

    def test_comprehensive_business_metrics_and_exclusions(self):
        cat = Category.objects.create(name='Tailoring')
        prod_active = Product.objects.create(
            category=cat,
            name='Savile Row Blazer',
            description='Wool blazer',
            price=Decimal('25000.00'),
            stock=10,
            is_published=True,
        )
        prod_inactive = Product.objects.create(
            category=cat,
            name='Draft Cashmere Coat',
            description='Draft coat',
            price=Decimal('40000.00'),
            stock=5,
            is_published=False,
        )
        v_low = ProductVariant.objects.create(
            product=prod_active,
            size='M',
            color='Navy',
            sku='SRB-M-NVY',
            stock_quantity=3,
            low_stock_threshold=5,
        )
        v_oos = ProductVariant.objects.create(
            product=prod_active,
            size='L',
            color='Navy',
            sku='SRB-L-NVY',
            stock_quantity=0,
            low_stock_threshold=5,
        )

        # 1. Paid & delivered order -> counted in net revenue & AOV & best-sellers
        o_paid_1 = Order.objects.create(
            user=self.customer1,
            shipping_full_name='Arthur Pendleton',
            shipping_phone='9999999999',
            shipping_street='10 Savile Row',
            shipping_city='Mumbai',
            shipping_state='MH',
            shipping_postal_code='400001',
            total_amount=Decimal('25000.00'),
            status='delivered',
            payment_status='paid',
        )
        OrderItem.objects.create(
            order=o_paid_1,
            product=prod_active,
            variant=v_low,
            product_name=prod_active.name,
            unit_price=Decimal('25000.00'),
            quantity=1,
            line_total=Decimal('25000.00'),
        )

        # 2. Second eligible order for customer1 (makes customer1 a returning customer)
        o_paid_2 = Order.objects.create(
            user=self.customer1,
            shipping_full_name='Arthur Pendleton',
            shipping_phone='9999999999',
            shipping_street='10 Savile Row',
            shipping_city='Mumbai',
            shipping_state='MH',
            shipping_postal_code='400001',
            total_amount=Decimal('50000.00'),
            status='confirmed',
            payment_status='paid',
        )
        OrderItem.objects.create(
            order=o_paid_2,
            product=prod_active,
            variant=v_low,
            product_name=prod_active.name,
            unit_price=Decimal('25000.00'),
            quantity=2,
            line_total=Decimal('50000.00'),
        )

        # 3. Cancelled order -> MUST NOT count in net revenue or top-selling units
        o_cancelled = Order.objects.create(
            user=self.customer1,
            shipping_full_name='Arthur Pendleton',
            shipping_phone='9999999999',
            shipping_street='10 Savile Row',
            shipping_city='Mumbai',
            shipping_state='MH',
            shipping_postal_code='400001',
            total_amount=Decimal('15000.00'),
            status='cancelled',
            payment_status='failed',
        )
        OrderItem.objects.create(
            order=o_cancelled,
            product=prod_inactive,
            product_name=prod_inactive.name,
            unit_price=Decimal('15000.00'),
            quantity=5,
            line_total=Decimal('75000.00'),
        )

        # 4. Refunded order -> tracked in refunded_amount, excluded from net_revenue
        Order.objects.create(
            user=self.customer2,
            shipping_full_name='Julian Vance',
            shipping_phone='8888888888',
            shipping_street='22 Bond St',
            shipping_city='Delhi',
            shipping_state='DL',
            shipping_postal_code='110001',
            total_amount=Decimal('10000.00'),
            status='delivered',
            payment_status='refunded',
        )

        # Coupons
        now = timezone.now()
        coupon = Coupon.objects.create(
            code='HERITAGE10',
            name='Heritage 10% Off',
            discount_type='percent',
            discount_value=Decimal('10.00'),
            valid_from=now - timedelta(days=1),
            valid_until=now + timedelta(days=10),
            used_count=1,
        )
        CouponRedemption.objects.create(
            coupon=coupon,
            user=self.customer1,
            order=o_paid_1,
            discount_amount=Decimal('2500.00'),
            status='confirmed',
        )

        # Reviews: 1 approved (5 stars), 1 pending (1 star - must NOT affect avg rating!)
        ProductReview.objects.create(
            user=self.customer1,
            product=prod_active,
            order=o_paid_1,
            rating=5,
            title='Impeccable',
            description='Superb drape',
            status='approved',
            is_verified_purchase=True,
        )
        ProductReview.objects.create(
            user=self.customer2,
            product=prod_active,
            rating=1,
            title='Pending review',
            description='Unmoderated',
            status='pending',
        )

        self._auth_admin()

        # 1. Summary assertions
        sum_res = self.client.get(reverse('admin_dashboard_summary'), {'range': '30d'})
        self.assertEqual(sum_res.status_code, status.HTTP_200_OK)
        kpis = sum_res.data['kpis']

        # Net revenue = 25000 + 50000 = 75000 (excludes cancelled 15000 and refunded 10000)
        self.assertEqual(kpis['period_net_revenue'], '75000.00')
        self.assertEqual(kpis['period_refunded_amount'], '10000.00')
        # AOV = 75000 / 2 paid orders = 37500.00
        self.assertEqual(kpis['period_average_order_value'], '37500.00')
        self.assertEqual(kpis['returning_customers'], 1)
        self.assertEqual(kpis['total_products'], 2)
        self.assertEqual(kpis['active_products'], 1)
        self.assertEqual(kpis['inactive_products'], 1)
        self.assertEqual(kpis['low_stock_products'], 1)
        self.assertEqual(kpis['out_of_stock_products'], 1)
        self.assertEqual(kpis['pending_reviews'], 1)

        # Reviews: only approved review (5.00) counts toward average
        self.assertEqual(sum_res.data['review_overview']['average_rating'], '5.00')
        self.assertEqual(sum_res.data['review_overview']['pending_reviews'], 1)

        # Coupons
        self.assertEqual(sum_res.data['coupon_overview']['active_coupons'], 1)
        self.assertEqual(sum_res.data['coupon_overview']['total_redemptions'], 1)
        self.assertEqual(sum_res.data['coupon_overview']['total_discount_given'], '2500.00')

        # 2. Top-selling products excludes cancelled order
        top_res = self.client.get(reverse('admin_dashboard_top_products'), {'range': '30d'})
        self.assertEqual(top_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(top_res.data['results']), 1)
        self.assertEqual(top_res.data['results'][0]['name'], 'Savile Row Blazer')
        self.assertEqual(top_res.data['results'][0]['units_sold'], 3)
        self.assertEqual(top_res.data['results'][0]['revenue'], '75000.00')

        # 3. Revenue analytics across granularities
        for gran in ('daily', 'weekly', 'monthly', 'yearly'):
            rev_res = self.client.get(
                reverse('admin_dashboard_revenue_analytics'),
                {'range': '30d', 'granularity': gran},
            )
            self.assertEqual(rev_res.status_code, status.HTTP_200_OK)
            self.assertEqual(rev_res.data['totals']['net_revenue'], '75000.00')
            self.assertGreaterEqual(len(rev_res.data['series']), 1)

        # 4. Orders search & status filter
        ord_res = self.client.get(reverse('admin_dashboard_orders'), {'status': 'delivered'})
        self.assertEqual(ord_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(ord_res.data['results']), 2)
