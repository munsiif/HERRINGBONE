from datetime import timedelta
from decimal import Decimal
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import Address
from products.models import (
    CartItem,
    Category,
    Order,
    OrderItem,
    Product,
    ProductVariant,
    ReturnRequest,
    StockMovement,
)
from products.services import inventory_service

User = get_user_model()


class AdminOrderAndInventoryTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            email='admin@herringbone.com',
            password='AdminPassword123!',
            first_name='Atelier',
            last_name='Admin',
        )
        self.customer = User.objects.create_user(
            email='patron@herringbone.com',
            password='PatronPassword123!',
            first_name='Alistair',
            last_name='Vance',
            phone='9876543210',
        )
        self.address = Address.objects.create(
            user=self.customer,
            full_name='Alistair Vance',
            phone='9876543210',
            street_address='14 Savile Row',
            city='Mumbai',
            state='Maharashtra',
            postal_code='400001',
            country='India',
            is_default=True,
        )
        self.category = Category.objects.create(name='Shirts')
        self.product = Product.objects.create(
            category=self.category,
            name='Garment-Dyed Oxford Shirt',
            description='Fine Italian cotton oxford shirt.',
            price=Decimal('4500.00'),
            sizes='M, L',
            colors='Navy',
            stock=10,
            is_published=True,
        )
        self.variant_m = ProductVariant.objects.create(
            product=self.product,
            size='M',
            color='Navy',
            sku='HB-OXF-M-NVY',
            stock_quantity=5,
            low_stock_threshold=2,
        )
        self.variant_l = ProductVariant.objects.create(
            product=self.product,
            size='L',
            color='Navy',
            sku='HB-OXF-L-NVY',
            stock_quantity=5,
            low_stock_threshold=2,
        )

        self.admin_client = APIClient()
        self.admin_client.force_authenticate(user=self.admin)

        self.customer_client = APIClient()
        self.customer_client.force_authenticate(user=self.customer)

    def _create_cod_order_via_checkout(self, variant=None, qty=2):
        v = variant or self.variant_m
        CartItem.objects.create(
            user=self.customer,
            product=self.product,
            selected_size=v.size,
            selected_color=v.color,
            quantity=qty,
        )
        res = self.customer_client.post(
            '/api/v1/catalog/checkout/',
            {'address_id': self.address.id, 'payment_method': 'cod'},
            format='json',
        )
        return res

    # ── 1. PERMISSIONS ───────────────────────────────────────────────
    def test_admin_endpoints_require_admin_role(self):
        anon = APIClient()
        self.assertEqual(anon.get('/api/v1/catalog/admin/orders/').status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(
            self.customer_client.get('/api/v1/catalog/admin/orders/').status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.customer_client.get('/api/v1/catalog/admin/inventory/').status_code,
            status.HTTP_403_FORBIDDEN,
        )

    # ── 2. COD CHECKOUT STOCK DEDUCTION & IDEMPOTENCY ────────────────
    def test_cod_checkout_deducts_variant_stock_and_is_idempotent(self):
        res = self._create_cod_order_via_checkout(self.variant_m, qty=2)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        self.variant_m.refresh_from_db()
        self.product.refresh_from_db()
        self.assertEqual(self.variant_m.stock_quantity, 3)
        self.assertEqual(self.product.stock, 8)  # 3 (M) + 5 (L)

        order = Order.objects.get(pk=res.data['order']['id'])
        # Calling deduct again must be a no-op due to idempotency_key
        inventory_service.deduct_for_cod_order(order, actor=self.customer)
        self.variant_m.refresh_from_db()
        self.assertEqual(self.variant_m.stock_quantity, 3)

    def test_checkout_rejects_insufficient_variant_stock(self):
        res = self._create_cod_order_via_checkout(self.variant_m, qty=6)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.variant_m.refresh_from_db()
        self.assertEqual(self.variant_m.stock_quantity, 5)

    # ── 3. RAZORPAY RESERVATION, FAILURE, EXPIRY, VERIFICATION ───────
    @patch('products.views_checkout._get_razorpay_client')
    def test_razorpay_reservation_failure_and_expiry(self, mock_get_client):
        mock_client = MagicMock()
        mock_client.order.create.return_value = {'id': 'order_rzp_123'}
        mock_get_client.return_value = mock_client

        CartItem.objects.create(
            user=self.customer,
            product=self.product,
            selected_size='M',
            selected_color='Navy',
            quantity=2,
        )
        res = self.customer_client.post(
            '/api/v1/catalog/checkout/',
            {'address_id': self.address.id, 'payment_method': 'razorpay'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        order_id = res.data['order']['id']

        self.variant_m.refresh_from_db()
        self.assertEqual(self.variant_m.stock_quantity, 3)
        self.assertEqual(self.variant_m.reserved_quantity, 2)

        # Admin cannot manually confirm unpaid Razorpay order
        bad_confirm = self.admin_client.patch(
            f'/api/v1/catalog/admin/orders/{order_id}/status/',
            {'status': 'confirmed'},
            format='json',
        )
        self.assertEqual(bad_confirm.status_code, status.HTTP_400_BAD_REQUEST)

        # Payment failure releases reservation
        fail_res = self.customer_client.post(
            '/api/v1/catalog/checkout/payment-failed/',
            {'order_id': order_id},
            format='json',
        )
        self.assertEqual(fail_res.status_code, status.HTTP_200_OK)
        self.variant_m.refresh_from_db()
        self.assertEqual(self.variant_m.stock_quantity, 5)
        self.assertEqual(self.variant_m.reserved_quantity, 0)

        # Retry re-reserves and expiry releases safely
        mock_client.order.create.return_value = {'id': 'order_rzp_456'}
        retry_res = self.customer_client.post(
            f'/api/v1/catalog/orders/{order_id}/retry-payment/',
            {},
            format='json',
        )
        self.assertEqual(retry_res.status_code, status.HTTP_200_OK)
        self.variant_m.refresh_from_db()
        self.assertEqual(self.variant_m.stock_quantity, 3)
        self.assertEqual(self.variant_m.reserved_quantity, 2)

        # Simulate expiration
        Order.objects.filter(pk=order_id).update(
            reservation_expires_at=timezone.now() - timedelta(minutes=5)
        )
        released = inventory_service.release_expired_razorpay_reservations()
        self.assertEqual(released, 1)

        order = Order.objects.get(pk=order_id)
        self.assertEqual(order.status, 'cancelled')
        self.variant_m.refresh_from_db()
        self.assertEqual(self.variant_m.stock_quantity, 5)
        self.assertEqual(self.variant_m.reserved_quantity, 0)

    @patch('products.views_checkout._get_razorpay_client')
    def test_razorpay_verify_and_paid_cancellation_triggers_refund_pending(self, mock_get_client):
        mock_client = MagicMock()
        mock_client.order.create.return_value = {'id': 'order_rzp_999'}
        mock_client.utility.verify_payment_signature.return_value = True
        mock_get_client.return_value = mock_client

        CartItem.objects.create(
            user=self.customer,
            product=self.product,
            selected_size='L',
            selected_color='Navy',
            quantity=2,
        )
        res = self.customer_client.post(
            '/api/v1/catalog/checkout/',
            {'address_id': self.address.id, 'payment_method': 'razorpay'},
            format='json',
        )
        order_id = res.data['order']['id']

        verify_res = self.customer_client.post(
            '/api/v1/catalog/checkout/verify-payment/',
            {
                'order_id': order_id,
                'razorpay_order_id': 'order_rzp_999',
                'razorpay_payment_id': 'pay_rzp_111',
                'razorpay_signature': 'sig_ok',
            },
            format='json',
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertEqual(verify_res.data['order']['status'], 'confirmed')
        self.assertEqual(verify_res.data['order']['payment_status'], 'paid')

        self.variant_l.refresh_from_db()
        self.assertEqual(self.variant_l.stock_quantity, 3)
        self.assertEqual(self.variant_l.reserved_quantity, 0)

        # Admin cancels pre-shipment -> stock restored, payment_status becomes refund_pending
        cancel_res = self.admin_client.patch(
            f'/api/v1/catalog/admin/orders/{order_id}/status/',
            {'status': 'cancelled', 'cancel_reason': 'Customer requested cancellation'},
            format='json',
        )
        self.assertEqual(cancel_res.status_code, status.HTTP_200_OK)
        self.assertEqual(cancel_res.data['order']['status'], 'cancelled')
        self.assertEqual(cancel_res.data['order']['payment_status'], 'refund_pending')

        self.variant_l.refresh_from_db()
        self.assertEqual(self.variant_l.stock_quantity, 5)

        # Confirm gateway refund requires reference
        bad_ref = self.admin_client.post(
            f'/api/v1/catalog/admin/orders/{order_id}/confirm-refund/',
            {'refund_reference': ''},
            format='json',
        )
        self.assertEqual(bad_ref.status_code, status.HTTP_400_BAD_REQUEST)

        ok_ref = self.admin_client.post(
            f'/api/v1/catalog/admin/orders/{order_id}/confirm-refund/',
            {'refund_reference': 'rfnd_12345'},
            format='json',
        )
        self.assertEqual(ok_ref.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_ref.data['order']['payment_status'], 'refunded')

    # ── 4. ORDER STATUS TRANSITIONS & COD PAYMENT SEPARATION ─────────
    def test_order_transitions_and_cod_payment_separation(self):
        res = self._create_cod_order_via_checkout(self.variant_m, qty=1)
        order_id = res.data['order']['id']

        # Invalid skip: placed -> delivered rejected
        bad = self.admin_client.patch(
            f'/api/v1/catalog/admin/orders/{order_id}/status/',
            {'status': 'delivered'},
            format='json',
        )
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid progression: placed -> confirmed -> shipped -> out_for_delivery -> delivered
        for st in ('confirmed', 'shipped', 'out_for_delivery', 'delivered'):
            r = self.admin_client.patch(
                f'/api/v1/catalog/admin/orders/{order_id}/status/',
                {'status': st},
                format='json',
            )
            self.assertEqual(r.status_code, status.HTTP_200_OK)

        order = Order.objects.get(pk=order_id)
        self.assertEqual(order.status, 'delivered')
        # Marking COD delivered must NOT automatically mark payment_status='paid'
        self.assertEqual(order.payment_status, 'pending')

        # Explicit COD confirmation
        cod_res = self.admin_client.post(
            f'/api/v1/catalog/admin/orders/{order_id}/confirm-cod-payment/',
            {'note': 'Collected by courier'},
            format='json',
        )
        self.assertEqual(cod_res.status_code, status.HTTP_200_OK)
        self.assertEqual(cod_res.data['order']['payment_status'], 'paid')

    # ── 5. RETURN WINDOW, APPROVAL, RECEIPT & RESTOCKING ─────────────
    def test_return_workflow_and_restock_controls(self):
        res = self._create_cod_order_via_checkout(self.variant_m, qty=2)
        order_id = res.data['order']['id']
        for st in ('confirmed', 'shipped', 'out_for_delivery', 'delivered'):
            self.admin_client.patch(
                f'/api/v1/catalog/admin/orders/{order_id}/status/',
                {'status': st},
                format='json',
            )

        order_item = OrderItem.objects.get(order_id=order_id)

        # Over-quantity return rejected
        over_qty = self.customer_client.post(
            f'/api/v1/catalog/orders/{order_id}/return/',
            {
                'reason': 'Too tight across shoulders',
                'items': [{'order_item_id': order_item.id, 'quantity': 3}],
            },
            format='json',
        )
        self.assertEqual(over_qty.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid partial return (1 of 2)
        ret_res = self.customer_client.post(
            f'/api/v1/catalog/orders/{order_id}/return/',
            {
                'reason': 'Size mismatch on one shirt',
                'items': [{'order_item_id': order_item.id, 'quantity': 1}],
            },
            format='json',
        )
        self.assertEqual(ret_res.status_code, status.HTTP_200_OK)
        return_id = ret_res.data['return_request_id']

        # Duplicate active return rejected
        dup_res = self.customer_client.post(
            f'/api/v1/catalog/orders/{order_id}/return/',
            {'reason': 'Another return attempt'},
            format='json',
        )
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Approve return -> must NOT restore stock yet
        app_res = self.admin_client.patch(
            f'/api/v1/catalog/admin/returns/{return_id}/decision/',
            {'decision': 'approved', 'admin_note': 'Approved for pickup'},
            format='json',
        )
        self.assertEqual(app_res.status_code, status.HTTP_200_OK)
        self.variant_m.refresh_from_db()
        self.assertEqual(self.variant_m.stock_quantity, 3)

        # Physical receipt & inspection with restock=True -> restores 1 unit
        ret_req = ReturnRequest.objects.get(pk=return_id)
        ret_item = ret_req.items.first()
        rec_res = self.admin_client.post(
            f'/api/v1/catalog/admin/returns/{return_id}/receive/',
            {
                'items': [{'return_item_id': ret_item.id, 'restock': True}],
                'inspection_note': 'Unworn with tags intact',
            },
            format='json',
        )
        self.assertEqual(rec_res.status_code, status.HTTP_200_OK)
        self.variant_m.refresh_from_db()
        self.assertEqual(self.variant_m.stock_quantity, 4)

        # Re-submitting receipt must fail (prevent duplicate stock restoration)
        dup_rec = self.admin_client.post(
            f'/api/v1/catalog/admin/returns/{return_id}/receive/',
            {'items': [{'return_item_id': ret_item.id, 'restock': True}]},
            format='json',
        )
        self.assertEqual(dup_rec.status_code, status.HTTP_400_BAD_REQUEST)
        self.variant_m.refresh_from_db()
        self.assertEqual(self.variant_m.stock_quantity, 4)

    def test_expired_return_window_rejected(self):
        res = self._create_cod_order_via_checkout(self.variant_m, qty=1)
        order_id = res.data['order']['id']
        for st in ('confirmed', 'shipped', 'out_for_delivery', 'delivered'):
            self.admin_client.patch(
                f'/api/v1/catalog/admin/orders/{order_id}/status/',
                {'status': st},
                format='json',
            )
        Order.objects.filter(pk=order_id).update(
            delivered_at=timezone.now() - timedelta(days=8)
        )
        late = self.customer_client.post(
            f'/api/v1/catalog/orders/{order_id}/return/',
            {'reason': 'Trying to return after 7 days'},
            format='json',
        )
        self.assertEqual(late.status_code, status.HTTP_400_BAD_REQUEST)

    # ── 6. ADMIN ORDER SEARCH, FILTER, SORT, INVENTORY ADJUST ────────
    def test_admin_order_search_filter_sort_and_inventory_adjust(self):
        self._create_cod_order_via_checkout(self.variant_m, qty=1)
        list_res = self.admin_client.get(
            '/api/v1/catalog/admin/orders/',
            {'search': 'patron@herringbone.com', 'status': 'placed', 'sort': 'amount_desc'},
        )
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(list_res.data['count'], 1)

        adj_res = self.admin_client.post(
            f'/api/v1/catalog/admin/inventory/{self.variant_m.id}/adjust/',
            {'new_quantity': 12, 'reason': 'Restock from Milan'},
            format='json',
        )
        self.assertEqual(adj_res.status_code, status.HTTP_200_OK)
        self.variant_m.refresh_from_db()
        self.assertEqual(self.variant_m.stock_quantity, 12)
        self.assertTrue(
            StockMovement.objects.filter(
                variant=self.variant_m, operation_type='admin_adjust'
            ).exists()
        )


class EnterpriseProductManagementTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            email='prodadmin@herringbone.com',
            password='AdminPassword123!',
            first_name='Atelier',
            last_name='Lead',
        )
        self.customer = User.objects.create_user(
            email='shopper@herringbone.com',
            password='PatronPassword123!',
            first_name='Julian',
            last_name='Mercer',
        )
        self.address = Address.objects.create(
            user=self.customer,
            full_name='Julian Mercer',
            phone='9876543210',
            street_address='22 Conduit St',
            city='Mumbai',
            state='Maharashtra',
            postal_code='400001',
            country='India',
            is_default=True,
        )
        self.category = Category.objects.create(name='Trousers', description='Tailored trousers')
        self.admin_client = APIClient()
        self.admin_client.force_authenticate(user=self.admin)
        self.customer_client = APIClient()
        self.customer_client.force_authenticate(user=self.customer)

    def test_product_create_edit_variants_archive_and_storefront_visibility(self):
        # Create product with 2 variants
        res = self.admin_client.post(
            '/api/v1/catalog/admin/products/',
            {
                'name': 'Flannel Pleated Trouser',
                'slug': 'flannel-pleated-trouser',
                'short_description': 'Italian wool flannel.',
                'description': 'Double-pleated tailored wool flannel trousers.',
                'category': self.category.id,
                'price': '8500.00',
                'discount_price': '7200.00',
                'tags': 'wool,trousers,tailored',
                'attributes': {'material': '100% Virgin Wool', 'fit': 'Relaxed Tailored'},
                'is_published': False,
                'variants': [
                    {'size': '32', 'color': 'Charcoal', 'sku': 'HB-TR-32-CHR', 'stock_quantity': 4},
                    {'size': '34', 'color': 'Charcoal', 'sku': 'HB-TR-34-CHR', 'stock_quantity': 6},
                ],
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        prod_id = res.data['product']['id']
        self.assertEqual(res.data['product']['stock'], 10)
        self.assertEqual(res.data['product']['discount_percent'], 15)

        # Draft product hidden from customer storefront
        pub_list = self.customer_client.get('/api/v1/catalog/products/')
        self.assertEqual(pub_list.data['count'], 0)

        # Duplicate slug rejected
        dup_slug = self.admin_client.post(
            '/api/v1/catalog/admin/products/',
            {
                'name': 'Another Trouser',
                'slug': 'flannel-pleated-trouser',
                'description': 'Duplicate slug test.',
                'category': self.category.id,
                'price': '5000.00',
            },
            format='json',
        )
        self.assertEqual(dup_slug.status_code, status.HTTP_400_BAD_REQUEST)

        # Invalid discount >= price rejected
        bad_price = self.admin_client.patch(
            f'/api/v1/catalog/admin/products/{prod_id}/',
            {'discount_price': '9000.00'},
            format='json',
        )
        self.assertEqual(bad_price.status_code, status.HTTP_400_BAD_REQUEST)

        # Ordinary product edit cannot silently overwrite stock, and publishes product
        edit_res = self.admin_client.patch(
            f'/api/v1/catalog/admin/products/{prod_id}/',
            {'stock': 999, 'is_published': True},
            format='json',
        )
        self.assertEqual(edit_res.status_code, status.HTTP_200_OK)
        self.assertEqual(edit_res.data['product']['stock'], 10)

        # Now visible in customer storefront
        pub_list2 = self.customer_client.get('/api/v1/catalog/products/')
        self.assertEqual(pub_list2.data['count'], 1)
        detail_res = self.customer_client.get('/api/v1/catalog/products/flannel-pleated-trouser/')
        self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(detail_res.data['variants']), 2)

        # Duplicate SKU rejected when adding variant
        dup_sku = self.admin_client.post(
            f'/api/v1/catalog/admin/products/{prod_id}/variants/',
            {'size': '36', 'color': 'Charcoal', 'sku': 'HB-TR-32-CHR', 'stock_quantity': 2},
            format='json',
        )
        self.assertEqual(dup_sku.status_code, status.HTTP_400_BAD_REQUEST)

        # Duplicate size/color rejected
        dup_combo = self.admin_client.post(
            f'/api/v1/catalog/admin/products/{prod_id}/variants/',
            {'size': '32', 'color': 'Charcoal', 'sku': 'HB-TR-NEW', 'stock_quantity': 2},
            format='json',
        )
        self.assertEqual(dup_combo.status_code, status.HTTP_400_BAD_REQUEST)

        # Archive & Restore without altering stock
        arch_res = self.admin_client.post(f'/api/v1/catalog/admin/products/{prod_id}/archive/')
        self.assertEqual(arch_res.status_code, status.HTTP_200_OK)
        self.assertTrue(arch_res.data['product']['is_deleted'])
        self.assertEqual(arch_res.data['product']['stock'], 10)

        # Archived hidden from storefront
        self.assertEqual(self.customer_client.get('/api/v1/catalog/products/').data['count'], 0)

        rest_res = self.admin_client.post(f'/api/v1/catalog/admin/products/{prod_id}/restore/')
        self.assertEqual(rest_res.status_code, status.HTTP_200_OK)
        self.assertFalse(rest_res.data['product']['is_deleted'])

    def test_category_protection_bulk_actions_and_images(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from PIL import Image
        import io

        p = Product.objects.create(
            category=self.category,
            name='Cashmere Crewneck',
            description='Pure Scottish cashmere.',
            price=Decimal('12000.00'),
            stock=5,
            is_published=False,
        )
        ProductVariant.objects.create(
            product=p, size='M', color='Cream', sku='HB-CSH-M-CRM', stock_quantity=5
        )

        # Category deletion blocked when active product exists
        del_cat = self.admin_client.delete(f'/api/v1/catalog/admin/categories/{self.category.id}/')
        self.assertEqual(del_cat.status_code, status.HTTP_400_BAD_REQUEST)

        # Bulk publish & bulk discount
        bulk_pub = self.admin_client.post(
            '/api/v1/catalog/admin/products/bulk/',
            {'action': 'publish', 'product_ids': [p.id]},
            format='json',
        )
        self.assertEqual(bulk_pub.status_code, status.HTTP_200_OK)
        self.assertEqual(bulk_pub.data['succeeded'], [p.id])

        bulk_disc = self.admin_client.post(
            '/api/v1/catalog/admin/products/bulk/',
            {'action': 'apply_discount', 'product_ids': [p.id], 'payload': {'discount_percent': 10}},
            format='json',
        )
        self.assertEqual(bulk_disc.status_code, status.HTTP_200_OK)
        p.refresh_from_db()
        self.assertEqual(p.discount_price, Decimal('10800.00'))

        # Invalid image upload rejected
        bad_file = SimpleUploadedFile('evil.txt', b'not an image', content_type='text/plain')
        bad_img_res = self.admin_client.post(
            f'/api/v1/catalog/admin/products/{p.id}/images/',
            {'images': [bad_file]},
            format='multipart',
        )
        self.assertEqual(bad_img_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid JPEG image upload, reorder & delete
        buf = io.BytesIO()
        Image.new('RGB', (10, 10), color='navy').save(buf, format='JPEG')
        buf.seek(0)
        good_file = SimpleUploadedFile('knit.jpg', buf.read(), content_type='image/jpeg')
        good_img_res = self.admin_client.post(
            f'/api/v1/catalog/admin/products/{p.id}/images/',
            {'images': [good_file]},
            format='multipart',
        )
        self.assertEqual(good_img_res.status_code, status.HTTP_201_CREATED)
        img_id = good_img_res.data['images'][0]['id']

        del_img = self.admin_client.delete(
            f'/api/v1/catalog/admin/products/{p.id}/images/{img_id}/'
        )
        self.assertEqual(del_img.status_code, status.HTTP_200_OK)

        # Historical order blocks permanent product delete
        CartItem.objects.create(
            user=self.customer, product=p, selected_size='M', selected_color='Cream', quantity=1
        )
        self.customer_client.post(
            '/api/v1/catalog/checkout/',
            {'address_id': self.address.id, 'payment_method': 'cod'},
            format='json',
        )
        perm_del = self.admin_client.delete(
            f'/api/v1/catalog/admin/products/{p.id}/?permanent=true'
        )
        self.assertEqual(perm_del.status_code, status.HTTP_400_BAD_REQUEST)


class PromotionCouponSystemTests(TestCase):
    def setUp(self):
        from products.models import Coupon

        self.Coupon = Coupon
        self.admin = User.objects.create_superuser(
            email='promoadmin@herringbone.com',
            password='AdminPassword123!',
            first_name='Promo',
            last_name='Admin',
        )
        self.customer = User.objects.create_user(
            email='vip@herringbone.com',
            password='PatronPassword123!',
            first_name='Arthur',
            last_name='Pendelton',
        )
        self.address = Address.objects.create(
            user=self.customer,
            full_name='Arthur Pendelton',
            phone='9876543210',
            street_address='10 Jermyn St',
            city='Mumbai',
            state='Maharashtra',
            postal_code='400001',
            country='India',
            is_default=True,
        )
        self.cat_shirts = Category.objects.create(name='Bespoke Shirts')
        self.cat_ties = Category.objects.create(name='Silk Ties')
        self.shirt = Product.objects.create(
            category=self.cat_shirts,
            name='Sea Island Cotton Shirt',
            description='Tailored cotton shirt.',
            price=Decimal('2000.00'),
            stock=10,
            is_published=True,
        )
        self.shirt_var = ProductVariant.objects.create(
            product=self.shirt, size='M', color='White', sku='HB-SIC-M-WHT', stock_quantity=10
        )
        self.tie = Product.objects.create(
            category=self.cat_ties,
            name='Jacquard Silk Tie',
            description='Hand-rolled silk tie.',
            price=Decimal('1000.00'),
            stock=10,
            is_published=True,
        )
        self.tie_var = ProductVariant.objects.create(
            product=self.tie, size='STD', color='Burgundy', sku='HB-JST-STD-BRG', stock_quantity=10
        )

        self.admin_client = APIClient()
        self.admin_client.force_authenticate(user=self.admin)
        self.customer_client = APIClient()
        self.customer_client.force_authenticate(user=self.customer)

    def test_admin_coupon_crud_permissions_and_stats(self):
        # Customer cannot access admin coupons
        self.assertEqual(
            self.customer_client.get('/api/v1/catalog/admin/coupons/').status_code,
            status.HTTP_403_FORBIDDEN,
        )

        now = timezone.now()
        res = self.admin_client.post(
            '/api/v1/catalog/admin/coupons/',
            {
                'code': 'SAVILE20',
                'name': 'Savile 20% Off',
                'discount_type': 'percent',
                'discount_value': '20.00',
                'max_discount': '500.00',
                'min_order_amount': '1500.00',
                'valid_from': (now - timedelta(hours=1)).isoformat(),
                'valid_until': (now + timedelta(days=10)).isoformat(),
                'usage_limit': 50,
                'per_user_limit': 1,
                'eligible_categories': [self.cat_shirts.id],
                'excluded_products': [self.tie.id],
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        coupon_id = res.data['coupon']['id']

        list_res = self.admin_client.get('/api/v1/catalog/admin/coupons/', {'status': 'active'})
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(list_res.data['summary']['active_coupons'], 1)

        # Toggle disable
        tog = self.admin_client.post(f'/api/v1/catalog/admin/coupons/{coupon_id}/toggle/')
        self.assertEqual(tog.status_code, status.HTTP_200_OK)
        self.assertFalse(tog.data['coupon']['is_active'])

    def test_coupon_eligibility_calculation_redemption_and_release(self):
        from products.models import CouponRedemption
        from products.services import coupon_service

        now = timezone.now()
        # 20% off capped at 300, only on Shirts, min order 1500, per_user_limit=1, first_time_only=True
        coupon = self.Coupon.objects.create(
            code='FIRST20',
            name='First Time Privilege',
            discount_type='percent',
            discount_value=Decimal('20.00'),
            max_discount=Decimal('300.00'),
            min_order_amount=Decimal('1500.00'),
            min_cart_quantity=1,
            valid_from=now - timedelta(hours=1),
            valid_until=now + timedelta(days=5),
            usage_limit=5,
            per_user_limit=1,
            first_time_only=True,
            is_active=True,
        )
        coupon.eligible_categories.add(self.cat_shirts)

        # Cart with ONLY Tie -> ineligible
        CartItem.objects.create(
            user=self.customer, product=self.tie, selected_size='STD', selected_color='Burgundy', quantity=2
        )
        prev_tie = self.customer_client.post(
            '/api/v1/catalog/checkout/preview/', {'coupon_code': 'FIRST20'}, format='json'
        )
        self.assertIn('does not apply', prev_tie.data['coupon_error'])

        # Add Shirt (2000) -> 20% of 2000 = 400, capped at 300
        CartItem.objects.create(
            user=self.customer, product=self.shirt, selected_size='M', selected_color='White', quantity=1
        )
        prev_ok = self.customer_client.post(
            '/api/v1/catalog/checkout/preview/', {'coupon_code': 'FIRST20'}, format='json'
        )
        self.assertIsNone(prev_ok.data['coupon_error'])
        self.assertEqual(prev_ok.data['discount_amount'], '300.00')

        # Place COD order -> redemption recorded & used_count=1
        order_res = self.customer_client.post(
            '/api/v1/catalog/checkout/',
            {'address_id': self.address.id, 'payment_method': 'cod', 'coupon_code': 'FIRST20'},
            format='json',
        )
        self.assertEqual(order_res.status_code, status.HTTP_201_CREATED)
        order_id = order_res.data['order']['id']
        self.assertEqual(order_res.data['order']['discount_amount'], '300.00')

        coupon.refresh_from_db()
        self.assertEqual(coupon.used_count, 1)

        # Idempotency: calling redeem_coupon_for_order again does not increment used_count
        order = Order.objects.get(pk=order_id)
        coupon_service.redeem_coupon_for_order(
            coupon=coupon, user=self.customer, order=order, discount_amount=Decimal('300.00')
        )
        coupon.refresh_from_db()
        self.assertEqual(coupon.used_count, 1)

        # Deleting coupon with redemption history must be blocked
        del_res = self.admin_client.delete(f'/api/v1/catalog/admin/coupons/{coupon.id}/')
        self.assertEqual(del_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Second attempt by same customer blocked by per_user_limit / first_time_only
        CartItem.objects.create(
            user=self.customer, product=self.shirt, selected_size='M', selected_color='White', quantity=1
        )
        prev_dup = self.customer_client.post(
            '/api/v1/catalog/checkout/preview/', {'coupon_code': 'FIRST20'}, format='json'
        )
        self.assertIsNotNone(prev_dup.data['coupon_error'])

        # Cancel order -> redemption released & used_count decremented back to 0
        cancel_res = self.customer_client.post(f'/api/v1/catalog/orders/{order_id}/cancel/', {})
        self.assertEqual(cancel_res.status_code, status.HTTP_200_OK)
        coupon.refresh_from_db()
        self.assertEqual(coupon.used_count, 0)
        self.assertEqual(
            CouponRedemption.objects.get(coupon=coupon, order=order).status, 'released'
        )

    def test_free_shipping_expired_and_future_coupons(self):
        now = timezone.now()
        self.Coupon.objects.create(
            code='FREESHIP',
            discount_type='free_shipping',
            discount_value=Decimal('0.00'),
            valid_from=now - timedelta(hours=1),
            valid_until=now + timedelta(days=1),
            is_active=True,
        )
        self.Coupon.objects.create(
            code='EXPIRED10',
            discount_type='flat',
            discount_value=Decimal('100.00'),
            valid_from=now - timedelta(days=10),
            valid_until=now - timedelta(days=1),
            is_active=True,
        )
        self.Coupon.objects.create(
            code='FUTURE10',
            discount_type='flat',
            discount_value=Decimal('100.00'),
            valid_from=now + timedelta(days=1),
            valid_until=now + timedelta(days=10),
            is_active=True,
        )

        # Tie is ₹1000 (< ₹2999 free shipping threshold)
        CartItem.objects.create(
            user=self.customer, product=self.tie, selected_size='STD', selected_color='Burgundy', quantity=1
        )
        ship_res = self.customer_client.post(
            '/api/v1/catalog/checkout/preview/', {'coupon_code': 'FREESHIP'}, format='json'
        )
        self.assertIsNone(ship_res.data['coupon_error'])
        self.assertEqual(ship_res.data['shipping_charge'], '0.00')

        exp_res = self.customer_client.post(
            '/api/v1/catalog/checkout/preview/', {'coupon_code': 'EXPIRED10'}, format='json'
        )
        self.assertIn('expired', exp_res.data['coupon_error'].lower())

        fut_res = self.customer_client.post(
            '/api/v1/catalog/checkout/preview/', {'coupon_code': 'FUTURE10'}, format='json'
        )
        self.assertIn('not yet active', fut_res.data['coupon_error'].lower())


class ProductReviewSystemTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            email='revadmin@herringbone.com',
            password='AdminPassword123!',
            first_name='Review',
            last_name='Admin',
        )
        self.buyer = User.objects.create_user(
            email='buyer@herringbone.com',
            password='PatronPassword123!',
            first_name='Oliver',
            last_name='Sterling',
        )
        self.other = User.objects.create_user(
            email='other@herringbone.com',
            password='PatronPassword123!',
            first_name='Henry',
            last_name='Grant',
        )
        self.address = Address.objects.create(
            user=self.buyer,
            full_name='Oliver Sterling',
            phone='9876543210',
            street_address='5 Burlington Gardens',
            city='Mumbai',
            state='Maharashtra',
            postal_code='400001',
            country='India',
            is_default=True,
        )
        self.category = Category.objects.create(name='Outerwear')
        self.product = Product.objects.create(
            category=self.category,
            name='Double-Breasted Cashmere Overcoat',
            description='Hand-finished Italian cashmere overcoat.',
            price=Decimal('45000.00'),
            stock=5,
            is_published=True,
        )
        self.variant = ProductVariant.objects.create(
            product=self.product, size='L', color='Camel', sku='HB-OVC-L-CML', stock_quantity=5
        )

        self.admin_client = APIClient()
        self.admin_client.force_authenticate(user=self.admin)
        self.buyer_client = APIClient()
        self.buyer_client.force_authenticate(user=self.buyer)
        self.other_client = APIClient()
        self.other_client.force_authenticate(user=self.other)

    def test_verified_purchase_moderation_aggregation_and_security(self):
        # Unauthorized admin review access rejected
        self.assertEqual(
            self.buyer_client.get('/api/v1/catalog/admin/reviews/').status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Create & deliver an order for buyer
        CartItem.objects.create(
            user=self.buyer, product=self.product, selected_size='L', selected_color='Camel', quantity=1
        )
        ord_res = self.buyer_client.post(
            '/api/v1/catalog/checkout/',
            {'address_id': self.address.id, 'payment_method': 'cod'},
            format='json',
        )
        order_id = ord_res.data['order']['id']
        for st in ('confirmed', 'shipped', 'out_for_delivery', 'delivered'):
            self.admin_client.patch(
                f'/api/v1/catalog/admin/orders/{order_id}/status/',
                {'status': st},
                format='json',
            )

        # Other customer cannot spoof buyer's order_id
        spoof = self.other_client.post(
            '/api/v1/catalog/reviews/',
            {
                'product_id': self.product.id,
                'order_id': order_id,
                'rating': 5,
                'title': 'Spoofed order',
                'description': 'Trying to use someone else order ID.',
            },
            format='json',
        )
        self.assertEqual(spoof.status_code, status.HTTP_400_BAD_REQUEST)

        # Invalid rating rejected
        bad_rating = self.buyer_client.post(
            '/api/v1/catalog/reviews/',
            {
                'product_id': self.product.id,
                'rating': 6,
                'title': 'Too high',
                'description': 'Invalid rating value should fail.',
            },
            format='json',
        )
        self.assertEqual(bad_rating.status_code, status.HTTP_400_BAD_REQUEST)

        # Buyer submits valid review -> starts pending, verified purchase auto-detected
        rev_res = self.buyer_client.post(
            '/api/v1/catalog/reviews/',
            {
                'product_id': self.product.id,
                'rating': 5,
                'title': 'Impeccable drape and weight',
                'description': 'The cashmere handfeel and horn buttons are extraordinary.',
            },
            format='json',
        )
        self.assertEqual(rev_res.status_code, status.HTTP_201_CREATED)
        rev_id = rev_res.data['review']['id']
        self.assertTrue(rev_res.data['review']['is_verified_purchase'])
        self.assertEqual(rev_res.data['review']['status'], 'pending')

        # Duplicate review for same delivered order rejected
        dup_rev = self.buyer_client.post(
            '/api/v1/catalog/reviews/',
            {
                'product_id': self.product.id,
                'rating': 4,
                'title': 'Second review',
                'description': 'Trying to submit twice for same order.',
            },
            format='json',
        )
        self.assertEqual(dup_rev.status_code, status.HTTP_400_BAD_REQUEST)

        # Pending review must NOT appear publicly or affect product rating
        pub1 = self.other_client.get(f'/api/v1/catalog/products/{self.product.slug}/reviews/')
        self.assertEqual(pub1.data['count'], 0)
        self.product.refresh_from_db()
        self.assertEqual(self.product.review_count, 0)

        # Admin approves review & adds brand response
        app_res = self.admin_client.patch(
            f'/api/v1/catalog/admin/reviews/{rev_id}/moderate/',
            {'status': 'approved', 'reason': 'Verified quality feedback'},
            format='json',
        )
        self.assertEqual(app_res.status_code, status.HTTP_200_OK)

        resp_res = self.admin_client.post(
            f'/api/v1/catalog/admin/reviews/{rev_id}/respond/',
            {'admin_response': 'Thank you for your patronage, Mr. Sterling.'},
            format='json',
        )
        self.assertEqual(resp_res.status_code, status.HTTP_200_OK)

        # Now visible publicly and product average_rating updated
        pub2 = self.other_client.get(f'/api/v1/catalog/products/{self.product.slug}/reviews/')
        self.assertEqual(pub2.data['count'], 1)
        self.assertEqual(pub2.data['summary']['average_rating'], '5.00')
        self.product.refresh_from_db()
        self.assertEqual(self.product.average_rating, Decimal('5.00'))
        self.assertEqual(self.product.review_count, 1)

        # Helpful vote & report by other user
        vote_res = self.other_client.post(f'/api/v1/catalog/reviews/{rev_id}/helpful/')
        self.assertEqual(vote_res.status_code, status.HTTP_200_OK)
        self.assertEqual(vote_res.data['helpful_count'], 1)

        rep_res = self.other_client.post(
            f'/api/v1/catalog/reviews/{rev_id}/report/',
            {'reason': 'Test report reason'},
            format='json',
        )
        self.assertEqual(rep_res.status_code, status.HTTP_200_OK)

        # Duplicate report rejected
        dup_rep = self.other_client.post(
            f'/api/v1/catalog/reviews/{rev_id}/report/',
            {'reason': 'Duplicate report'},
            format='json',
        )
        self.assertEqual(dup_rep.status_code, status.HTTP_400_BAD_REQUEST)

        # Other user cannot edit buyer's review
        unauth_edit = self.other_client.patch(
            f'/api/v1/catalog/reviews/{rev_id}/',
            {'title': 'Hacked'},
            format='json',
        )
        self.assertEqual(unauth_edit.status_code, status.HTTP_404_NOT_FOUND)

        # Rejecting review removes it from public and resets product rating
        rej_res = self.admin_client.patch(
            f'/api/v1/catalog/admin/reviews/{rev_id}/moderate/',
            {'status': 'rejected', 'reason': 'Policy violation'},
            format='json',
        )
        self.assertEqual(rej_res.status_code, status.HTTP_200_OK)
        self.product.refresh_from_db()
        self.assertEqual(self.product.review_count, 0)
        self.assertEqual(self.product.average_rating, Decimal('0.00'))
