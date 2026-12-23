from django.urls import path
from .Admin_side import views as admin_views
from .User_side import views as user_views

from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)

urlpatterns = [

    # ── Admin Authentication ──────────────────────────────────────
    path('register/', admin_views.register_customer, name='register'),
    path('login/', TokenObtainPairView.as_view(), name='login'),
    path(
        'token/refresh/',
        TokenRefreshView.as_view(),
        name='token_refresh'
    ),

    # ── Admin Dashboard ───────────────────────────────────────────
    path('admin/dashboard/', admin_views.admin_dashboard, name='admin_dashboard'),
    path('admin/users/', admin_views.admin_user_list, name='admin_user_list'),
    path(
        'admin/users/<int:user_id>/status/',
        admin_views.admin_toggle_user_status,
        name='admin_toggle_user_status'
    ),

    # ── Customer Authentication ───────────────────────────────────
    path('user/register/', user_views.customer_register, name='customer_register'),
    path('user/verify-otp/', user_views.verify_otp, name='verify_otp'),
    path('user/resend-otp/', user_views.resend_otp, name='resend_otp'),
    path('user/login/', user_views.customer_login, name='customer_login'),
    path('user/login/request-otp/', user_views.customer_login_request_otp, name='customer_login_request_otp'),
    path('user/login/verify-otp/', user_views.customer_login_verify_otp, name='customer_login_verify_otp'),
    path('user/google-login/', user_views.customer_google_login, name='customer_google_login'),

    # ── Customer Password Management ──────────────────────────────
    path('user/forgot-password/', user_views.forgot_password, name='forgot_password'),
    path('user/reset-password/', user_views.reset_password, name='reset_password'),
    path('user/change-password/', user_views.change_password, name='change_password'),

    # ── Customer Profile ──────────────────────────────────────────
    path('user/profile/', user_views.customer_profile, name='customer_profile'),
    path('user/profile/image/', user_views.profile_image, name='profile_image'),
    path('user/change-email/request/', user_views.change_email_request, name='change_email_request'),
    path('user/change-email/verify/', user_views.change_email_verify, name='change_email_verify'),

    # ── Customer Addresses ────────────────────────────────────────
    path('user/addresses/', user_views.address_list_create, name='address_list_create'),
    path('user/addresses/<int:address_id>/', user_views.address_detail, name='address_detail'),
    path('user/addresses/<int:address_id>/default/', user_views.address_set_default, name='address_set_default'),

]
