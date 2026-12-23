import io
import zipfile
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
    ReturnRequest,
    StockMovement,
)

User = get_user_model()


class AdminReportsAnalyticsTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_superuser(
            email='admin@herringbone.test',
            password='Password123!',
            first_name='Atelier',
            last_name='Admin',
        )
        self.cust1 = User.objects.create_user(
            email='arthur@herringbone.test',
            password='Password123!',
            first_name='Arthur',
            last_name='Pendleton',
        )
        self.cust2 = User.objects.create_user(
            email='julian@herringbone.test',
            password='Password123!',
            first_name='Julian',
            last_name='Vance',
        )

    def _auth_admin(self):
        self.client.force_authenticate(user=self.admin)

    def _auth_customer(self):
        self.client.force_authenticate(user=self.cust1)

    def _seed_data(self):
        now = timezone.now()
        self.cat_suits = Category.objects.create(name='Suits')
        self.cat_shirts = Category.objects.create(name='Shirts')

        self.prod_blazer = Product.objects.create(
            category=self.cat_suits,
            name='Herringbone Wool Blazer',
            description='Tailored wool blazer',
            price=Decimal('20000.00'),
            stock=20,
            is_published=True,
        )
        self.prod_shirt = Product.objects.create(
            category=self.cat_shirts,
            name='Egyptian Cotton Shirt',
            description='Crisp shirt',
            price=Decimal('5000.00'),
            discount_price=Decimal('4000.00'),
            stock=5,
            is_published=True,
        )
        self.prod_idle = Product.objects.create(
            category=self.cat_shirts,
            name='Silk Pocket Square',
            description='Unbought accessory',
            price=Decimal('1500.00'),
            stock=60,
            is_published=True,
        )

        self.v_blazer = ProductVariant.objects.create(
            product=self.prod_blazer, size='L', color='Navy', sku='HB-BLZ-L-NVY',
            stock_quantity=12, low_stock_threshold=5,
        )
        self.v_shirt = ProductVariant.objects.create(
            product=self.prod_shirt, size='M', color='White', sku='HB-SHT-M-WHT',
            stock_quantity=3, low_stock_threshold=5,
        )
        self.v_idle = ProductVariant.objects.create(
            product=self.prod_idle, size='OS', color='Burgundy', sku='HB-PSQ-OS-BUR',
            stock_quantity=60, low_stock_threshold=5,
        )

        self.v_oos = ProductVariant.objects.create(
            product=self.prod_blazer, size='XL', color='Charcoal', sku='HB-BLZ-XL-CHR',
            stock_quantity=0, low_stock_threshold=5,
        )

        self.coupon = Coupon.objects.create(
            code='HERITAGE10',
            name='Heritage 10% Off',
            discount_type='percent',
            discount_value=Decimal('10.00'),
            valid_from=now - timedelta(days=5),
            valid_until=now + timedelta(days=30),
            is_active=True,
        )
        self.unused_coupon = Coupon.objects.create(
            code='VIPUNUSED',
            name='Unused VIP',
            discount_type='flat',
            discount_value=Decimal('500.00'),
            valid_from=now - timedelta(days=5),
            valid_until=now + timedelta(days=30),
            is_active=True,
        )

        # 1. Paid & Delivered Order (cust1) with coupon
        self.o_paid1 = Order.objects.create(
            user=self.cust1,
            shipping_full_name='Arthur Pendleton',
            shipping_phone='9999999999',
            shipping_street='1 Savile Row',
            shipping_city='Mumbai',
            shipping_state='MH',
            shipping_postal_code='400001',
            subtotal=Decimal('20000.00'),
            discount_amount=Decimal('2000.00'),
            shipping_charge=Decimal('0.00'),
            tax_amount=Decimal('900.00'),
            total_amount=Decimal('18900.00'),
            coupon_code='HERITAGE10',
            status='delivered',
            payment_method='razorpay',
            payment_status='paid',
        )
        OrderItem.objects.create(
            order=self.o_paid1, product=self.prod_blazer, variant=self.v_blazer,
            product_name=self.prod_blazer.name, sku=self.v_blazer.sku,
            unit_price=Decimal('20000.00'), quantity=1, line_total=Decimal('20000.00'),
        )
        CouponRedemption.objects.create(
            coupon=self.coupon, user=self.cust1, order=self.o_paid1,
            discount_amount=Decimal('2000.00'), status='confirmed',
        )

        # 2. Second Paid & Delivered Order (cust1) -> makes cust1 Returning
        self.o_paid2 = Order.objects.create(
            user=self.cust1,
            shipping_full_name='Arthur Pendleton',
            shipping_phone='9999999999',
            shipping_street='1 Savile Row',
            shipping_city='Mumbai',
            shipping_state='MH',
            shipping_postal_code='400001',
            subtotal=Decimal('8000.00'),
            discount_amount=Decimal('0.00'),
            shipping_charge=Decimal('149.00'),
            tax_amount=Decimal('400.00'),
            total_amount=Decimal('8549.00'),
            status='delivered',
            payment_method='cod',
            payment_status='paid',
        )
        OrderItem.objects.create(
            order=self.o_paid2, product=self.prod_shirt, variant=self.v_shirt,
            product_name=self.prod_shirt.name, sku=self.v_shirt.sku,
            unit_price=Decimal('4000.00'), quantity=2, line_total=Decimal('8000.00'),
        )

        # 3. Refunded & Returned Order (cust2) — MUST NOT count in net revenue
        self.o_refund = Order.objects.create(
            user=self.cust2,
            shipping_full_name='Julian Vance',
            shipping_phone='8888888888',
            shipping_street='2 Bond Street',
            shipping_city='Delhi',
            shipping_state='DL',
            shipping_postal_code='110001',
            subtotal=Decimal('4000.00'),
            discount_amount=Decimal('0.00'),
            shipping_charge=Decimal('0.00'),
            tax_amount=Decimal('200.00'),
            total_amount=Decimal('4200.00'),
            status='delivered',
            payment_method='razorpay',
            payment_status='refunded',
            return_status='completed',
        )
        ReturnRequest.objects.create(
            order=self.o_refund, user=self.cust2, status='completed', reason='Size mismatch',
        )

        # 4. Cancelled Order — MUST NOT count in net revenue
        Order.objects.create(
            user=self.cust2,
            shipping_full_name='Julian Vance',
            shipping_phone='8888888888',
            shipping_street='2 Bond Street',
            shipping_city='Delhi',
            shipping_state='DL',
            shipping_postal_code='110001',
            subtotal=Decimal('5000.00'),
            discount_amount=Decimal('0.00'),
            shipping_charge=Decimal('0.00'),
            tax_amount=Decimal('0.00'),
            total_amount=Decimal('5000.00'),
            status='cancelled',
            payment_method='cod',
            payment_status='pending',
        )

        # 5. Pending Payment / Failed — MUST NOT count in gross or net revenue
        Order.objects.create(
            user=self.cust2,
            shipping_full_name='Julian Vance',
            shipping_phone='8888888888',
            shipping_street='2 Bond Street',
            shipping_city='Delhi',
            shipping_state='DL',
            shipping_postal_code='110001',
            subtotal=Decimal('10000.00'),
            total_amount=Decimal('10000.00'),
            status='pending_payment',
            payment_method='razorpay',
            payment_status='failed',
        )

        # Stock Movement
        StockMovement.objects.create(
            variant=self.v_blazer, order=self.o_paid1,
            operation_type='razorpay_confirm', quantity_delta=-1,
            stock_before=13, stock_after=12, reason='Order confirmed',
        )

        # Reviews (real)
        ProductReview.objects.create(
            user=self.cust1, product=self.prod_blazer, order=self.o_paid1,
            rating=5, title='Impeccable tailoring', description='Worth every rupee',
            status='approved', is_verified_purchase=True,
        )
        ProductReview.objects.create(
            user=self.cust2, product=self.prod_shirt,
            rating=1, title='Delayed delivery', description='Took too long',
            status='approved', is_verified_purchase=False,
        )

    def test_authorization_on_all_report_endpoints(self):
        urls = [
            reverse('admin_reports_filters'),
            reverse('admin_reports_overview'),
            reverse('admin_reports_sales'),
            reverse('admin_reports_products'),
            reverse('admin_reports_customers'),
            reverse('admin_reports_orders'),
            reverse('admin_reports_inventory'),
            reverse('admin_reports_financial'),
            reverse('admin_reports_coupons'),
            reverse('admin_reports_reviews'),
            reverse('admin_reports_export_format', kwargs={'export_format': 'csv'}) + '?report=sales',
        ]
        for url in urls:
            self.assertEqual(self.client.get(url).status_code, status.HTTP_401_UNAUTHORIZED)

        self._auth_customer()
        for url in urls:
            self.assertEqual(self.client.get(url).status_code, status.HTTP_403_FORBIDDEN)

        self._auth_admin()
        for url in urls:
            self.assertEqual(self.client.get(url).status_code, status.HTTP_200_OK)

    def test_parameter_validation(self):
        self._auth_admin()
        self.assertEqual(
            self.client.get(reverse('admin_reports_overview'), {'range': 'bogus'}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.get(
                reverse('admin_reports_sales'),
                {'range': 'custom', 'start_date': '2026-12-20', 'end_date': '2026-12-01'},
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.get(reverse('admin_reports_sales'), {'granularity': 'hourly'}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.get(reverse('admin_reports_export_format', kwargs={'export_format': 'csv'}), {'report': 'invalid'}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_financial_and_overview_accuracy(self):
        self._seed_data()
        self._auth_admin()

        res = self.client.get(reverse('admin_reports_overview'), {'range': '30d'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        metrics = {m['key']: m['value'] for m in res.data['metrics']}
        # Paid non-cancelled = 18900 + 8549 = 27449.00
        self.assertEqual(metrics['net_revenue'], '27449.00')
        # Gross = 18900 + 8549 + 4200 + 5000 = 36649.00 (excludes failed pending_payment 10000)
        self.assertEqual(metrics['total_revenue'], '36649.00')
        self.assertEqual(metrics['total_discounts'], '2000.00')
        self.assertEqual(metrics['total_refunds'], '4200.00')
        self.assertEqual(metrics['products_sold'], 3)
        self.assertEqual(metrics['aov'], '13724.50')
        self.assertEqual(metrics['cancelled_orders'], 1)
        self.assertEqual(metrics['returned_orders'], 1)

        fin = self.client.get(reverse('admin_reports_financial'), {'range': '30d'})
        self.assertEqual(fin.status_code, status.HTTP_200_OK)
        self.assertFalse(fin.data['profit_available'])
        self.assertEqual(fin.data['summary']['net_sales'], '27449.00')
        self.assertEqual(fin.data['summary']['shipping_revenue'], '149.00')
        self.assertEqual(fin.data['summary']['tax_collected'], '1300.00')

    def test_products_customers_orders_inventory_coupons_reviews(self):
        self._seed_data()
        self._auth_admin()

        # Products
        prod = self.client.get(reverse('admin_reports_products'), {'range': '30d'})
        self.assertEqual(prod.status_code, status.HTTP_200_OK)
        self.assertEqual(prod.data['summary']['total_products'], 3)
        self.assertEqual(prod.data['summary']['products_no_sales'], 1)
        self.assertEqual(prod.data['best_selling'][0]['name'], 'Egyptian Cotton Shirt')  # 2 units

        # Customers
        cust = self.client.get(reverse('admin_reports_customers'), {'range': '30d', 'high_value_threshold': '25000'})
        self.assertEqual(cust.status_code, status.HTTP_200_OK)
        self.assertEqual(cust.data['summary']['returning_customers'], 1)
        self.assertEqual(cust.data['summary']['high_value_customers'], 1)
        # Ensure PII like phone is not exposed
        self.assertNotIn('phone', cust.data['items'][0])

        # Orders
        orders = self.client.get(reverse('admin_reports_orders'), {'range': '30d'})
        self.assertEqual(orders.status_code, status.HTTP_200_OK)
        self.assertEqual(orders.data['summary']['total_orders'], 5)
        self.assertEqual(orders.data['summary']['cancelled_orders'], 1)
        self.assertEqual(orders.data['summary']['completed_returns'], 1)

        # Inventory
        inv = self.client.get(reverse('admin_reports_inventory'), {'range': '30d', 'overstock_threshold': '50'})
        self.assertEqual(inv.status_code, status.HTTP_200_OK)
        self.assertEqual(inv.data['summary']['total_units'], 75)  # 12 + 3 + 60 + 0
        self.assertEqual(inv.data['summary']['low_stock_count'], 1)  # shirt (3 <= 5)
        self.assertEqual(inv.data['summary']['out_of_stock_count'], 1)  # blazer XL (0)
        self.assertEqual(inv.data['summary']['overstocked_count'], 1)  # pocket square (60 >= 50)
        # Value: 12*20000 + 3*4000 + 60*1500 = 240000 + 12000 + 90000 = 342000.00
        self.assertEqual(inv.data['summary']['total_inventory_value'], '342000.00')

        # Coupons
        cpn = self.client.get(reverse('admin_reports_coupons'), {'range': '30d'})
        self.assertEqual(cpn.status_code, status.HTTP_200_OK)
        self.assertEqual(cpn.data['summary']['total_coupons_created'], 2)
        self.assertEqual(cpn.data['summary']['total_coupon_usage'], 1)
        self.assertEqual(cpn.data['summary']['total_discount_value'], '2000.00')
        self.assertEqual(cpn.data['summary']['associated_revenue'], '18900.00')

        # Reviews
        rev = self.client.get(reverse('admin_reports_reviews'), {'range': '30d'})
        self.assertEqual(rev.status_code, status.HTTP_200_OK)
        self.assertEqual(rev.data['summary']['total_reviews'], 2)
        self.assertEqual(rev.data['summary']['average_rating'], '3.00')
        self.assertEqual(rev.data['summary']['five_star_reviews'], 1)
        self.assertEqual(rev.data['summary']['one_star_reviews'], 1)

    def test_exports_csv_xlsx_pdf(self):
        self._seed_data()
        self._auth_admin()

        for report in ('sales', 'products', 'customers', 'orders', 'inventory', 'financial', 'coupons'):
            csv_res = self.client.get(reverse('admin_reports_export_format', kwargs={'export_format': 'csv'}), {'report': report})
            self.assertEqual(csv_res.status_code, status.HTTP_200_OK)
            self.assertIn('text/csv', csv_res['Content-Type'])
            self.assertIn(b'HERRINGBONE', csv_res.content)

        xlsx_res = self.client.get(reverse('admin_reports_export_format', kwargs={'export_format': 'xlsx'}), {'report': 'sales'})
        self.assertEqual(xlsx_res.status_code, status.HTTP_200_OK)
        with zipfile.ZipFile(io.BytesIO(xlsx_res.content), 'r') as zf:
            self.assertIn('xl/workbook.xml', zf.namelist())
            self.assertIn('xl/worksheets/sheet1.xml', zf.namelist())

        pdf_res = self.client.get(reverse('admin_reports_export_format', kwargs={'export_format': 'pdf'}), {'report': 'financial'})
        self.assertEqual(pdf_res.status_code, status.HTTP_200_OK)
        self.assertEqual(pdf_res['Content-Type'], 'application/pdf')
        self.assertTrue(pdf_res.content.startswith(b'%PDF-'))
