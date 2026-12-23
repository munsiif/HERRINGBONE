from django.urls import path
from . import (
    views_admin,
    views_admin_coupons,
    views_admin_dashboard,
    views_admin_inventory,
    views_admin_orders,
    views_admin_reports,
    views_admin_reviews,
    views_customer,
    views_cart,
    views_wishlist,
    views_checkout,
    views_reviews,
)

urlpatterns = [
    # Admin Dashboard Analytics
    path('admin/dashboard/summary/', views_admin_dashboard.admin_dashboard_summary, name='admin_dashboard_summary'),
    path('admin/dashboard/revenue-analytics/', views_admin_dashboard.admin_dashboard_revenue_analytics, name='admin_dashboard_revenue_analytics'),
    path('admin/dashboard/top-products/', views_admin_dashboard.admin_dashboard_top_products, name='admin_dashboard_top_products'),
    path('admin/dashboard/customer-analytics/', views_admin_dashboard.admin_dashboard_customer_analytics, name='admin_dashboard_customer_analytics'),
    path('admin/dashboard/orders/', views_admin_dashboard.admin_dashboard_orders, name='admin_dashboard_orders'),

    # Admin Reports & Analytics
    path('admin/reports/filters/', views_admin_reports.admin_reports_filters, name='admin_reports_filters'),
    path('admin/reports/overview/', views_admin_reports.admin_reports_overview, name='admin_reports_overview'),
    path('admin/reports/sales/', views_admin_reports.admin_reports_sales, name='admin_reports_sales'),
    path('admin/reports/products/', views_admin_reports.admin_reports_products, name='admin_reports_products'),
    path('admin/reports/customers/', views_admin_reports.admin_reports_customers, name='admin_reports_customers'),
    path('admin/reports/orders/', views_admin_reports.admin_reports_orders, name='admin_reports_orders'),
    path('admin/reports/inventory/', views_admin_reports.admin_reports_inventory, name='admin_reports_inventory'),
    path('admin/reports/financial/', views_admin_reports.admin_reports_financial, name='admin_reports_financial'),
    path('admin/reports/coupons/', views_admin_reports.admin_reports_coupons, name='admin_reports_coupons'),
    path('admin/reports/reviews/', views_admin_reports.admin_reports_reviews, name='admin_reports_reviews'),
    path('admin/reports/export/', views_admin_reports.admin_reports_export, name='admin_reports_export'),
    path('admin/reports/export/<str:export_format>/', views_admin_reports.admin_reports_export, name='admin_reports_export_format'),

    # Admin Categories
    path('admin/categories/', views_admin.admin_category_list_create, name='admin_categories'),
    path('admin/categories/<int:category_id>/', views_admin.admin_category_detail, name='admin_category_detail'),

    # Admin Products & Images
    path('admin/products/', views_admin.admin_product_list_create, name='admin_products'),
    path('admin/products/bulk/', views_admin.admin_product_bulk, name='admin_product_bulk'),
    path('admin/products/<int:product_id>/', views_admin.admin_product_detail, name='admin_product_detail'),
    path('admin/products/<int:product_id>/archive/', views_admin.admin_product_archive, name='admin_product_archive'),
    path('admin/products/<int:product_id>/restore/', views_admin.admin_product_restore, name='admin_product_restore'),
    path('admin/products/<int:product_id>/variants/', views_admin.admin_product_add_variant, name='admin_product_add_variant'),
    path('admin/products/<int:product_id>/variants/<int:variant_id>/', views_admin.admin_product_manage_variant, name='admin_product_manage_variant'),
    path('admin/products/<int:product_id>/images/', views_admin.admin_product_upload_images, name='admin_product_images'),
    path('admin/products/<int:product_id>/images/reorder/', views_admin.admin_product_reorder_images, name='admin_product_reorder_images'),
    path('admin/products/<int:product_id>/images/<int:image_id>/', views_admin.admin_product_image_manage, name='admin_product_image_manage'),

    # Admin Orders & Returns
    path('admin/orders/', views_admin_orders.admin_order_list, name='admin_orders'),
    path('admin/orders/<int:order_id>/', views_admin_orders.admin_order_detail, name='admin_order_detail'),
    path('admin/orders/<int:order_id>/status/', views_admin_orders.admin_order_status_update, name='admin_order_status_update'),
    path('admin/orders/<int:order_id>/confirm-cod-payment/', views_admin_orders.admin_order_confirm_cod_payment, name='admin_order_confirm_cod_payment'),
    path('admin/orders/<int:order_id>/confirm-refund/', views_admin_orders.admin_order_confirm_refund, name='admin_order_confirm_refund'),
    path('admin/returns/', views_admin_orders.admin_return_list, name='admin_returns'),
    path('admin/returns/<int:return_id>/decision/', views_admin_orders.admin_return_decision, name='admin_return_decision'),
    path('admin/returns/<int:return_id>/receive/', views_admin_orders.admin_return_receive, name='admin_return_receive'),

    # Admin Inventory
    path('admin/inventory/', views_admin_inventory.admin_inventory_list_create, name='admin_inventory'),
    path('admin/inventory/<int:variant_id>/', views_admin_inventory.admin_inventory_detail, name='admin_inventory_detail'),
    path('admin/inventory/<int:variant_id>/adjust/', views_admin_inventory.admin_inventory_adjust, name='admin_inventory_adjust'),
    path('admin/inventory/<int:variant_id>/history/', views_admin_inventory.admin_inventory_history, name='admin_inventory_history'),

    # Admin Coupons
    path('admin/coupons/', views_admin_coupons.admin_coupon_list_create, name='admin_coupons'),
    path('admin/coupons/<int:coupon_id>/', views_admin_coupons.admin_coupon_detail, name='admin_coupon_detail'),
    path('admin/coupons/<int:coupon_id>/toggle/', views_admin_coupons.admin_coupon_toggle, name='admin_coupon_toggle'),
    path('admin/coupons/<int:coupon_id>/redemptions/', views_admin_coupons.admin_coupon_redemptions, name='admin_coupon_redemptions'),

    # Admin Reviews
    path('admin/reviews/', views_admin_reviews.admin_review_list, name='admin_reviews'),
    path('admin/reviews/<int:review_id>/', views_admin_reviews.admin_review_detail, name='admin_review_detail'),
    path('admin/reviews/<int:review_id>/moderate/', views_admin_reviews.admin_review_moderate, name='admin_review_moderate'),
    path('admin/reviews/<int:review_id>/respond/', views_admin_reviews.admin_review_respond, name='admin_review_respond'),

    # Public & Customer Reviews
    path('products/<slug:slug>/reviews/', views_reviews.public_product_reviews, name='public_product_reviews'),
    path('reviews/', views_reviews.customer_reviews, name='customer_reviews'),
    path('reviews/<int:review_id>/', views_reviews.customer_review_detail, name='customer_review_detail'),
    path('reviews/<int:review_id>/helpful/', views_reviews.review_toggle_helpful, name='review_toggle_helpful'),
    path('reviews/<int:review_id>/report/', views_reviews.review_report, name='review_report'),

    # Customer Storefront Catalog
    path('categories/', views_customer.customer_category_list, name='customer_categories'),
    path('products/', views_customer.customer_product_list, name='customer_products'),
    path('products/<slug:slug>/', views_customer.customer_product_detail, name='customer_product_detail'),

    # Customer Cart
    path('cart/', views_cart.get_cart, name='get_cart'),
    path('cart/add/', views_cart.add_to_cart, name='add_to_cart'),
    path('cart/items/<int:item_id>/', views_cart.manage_cart_item, name='manage_cart_item'),

    # Customer Wishlist
    path('wishlist/', views_wishlist.get_wishlist, name='get_wishlist'),
    path('wishlist/toggle/', views_wishlist.toggle_wishlist, name='toggle_wishlist'),

# Customer Checkout & Orders
    path('checkout/preview/', views_checkout.checkout_preview, name='checkout_preview'),
    path('checkout/', views_checkout.checkout, name='checkout'),
    path('checkout/verify-payment/', views_checkout.verify_razorpay_payment, name='verify_razorpay_payment'),
    path('checkout/payment-failed/', views_checkout.mark_payment_failed, name='mark_payment_failed'),
    path('orders/', views_checkout.order_list, name='order_list'),
    path('orders/<int:order_id>/', views_checkout.order_detail, name='order_detail'),
    path('orders/<int:order_id>/retry-payment/', views_checkout.retry_razorpay_payment, name='retry_razorpay_payment'),
    path('orders/<int:order_id>/cancel/', views_checkout.cancel_order, name='cancel_order'),
    path('orders/<int:order_id>/return/', views_checkout.request_order_return, name='request_order_return'),
    path('orders/<int:order_id>/invoice/', views_checkout.download_order_invoice, name='download_order_invoice'),]