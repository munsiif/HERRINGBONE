from django.urls import path
from . import views

urlpatterns = [
    path('public/', views.public_store_settings, name='public_store_settings'),
    path('', views.all_settings_overview, name='all_settings_overview'),
    path('general/', views.general_settings_view, name='general_settings'),
    path('storefront/', views.storefront_settings_view, name='storefront_settings'),
    path('orders/', views.order_settings_view, name='order_settings'),
    path('payments/', views.payment_settings_view, name='payment_settings'),
    path('shipping/', views.shipping_settings_view, name='shipping_settings'),
    path('tax/', views.tax_settings_view, name='tax_settings'),
    path('notifications/', views.notification_settings_view, name='notification_settings'),
    path('admin-profile/', views.admin_profile_view, name='admin_profile_settings'),
    path('admin-profile/change-password/', views.admin_change_password_view, name='admin_change_password'),
    path('security/', views.security_settings_view, name='security_settings'),
    path('system/', views.system_information_view, name='system_information'),
    path('audit-logs/', views.audit_logs_view, name='settings_audit_logs'),
]
