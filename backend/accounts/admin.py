
from django.contrib import admin
from .models import User, OTP, Address


@admin.register(User)
class UserAdmin(admin.ModelAdmin):

    # Columns displayed in the user list
    list_display = (
        'email',
        'first_name',
        'last_name',
        'phone',
        'is_active',
        'is_staff',
        'date_joined',
    )

    # Filters on the right side
    list_filter = (
        'is_active',
        'is_staff',
        'date_joined',
    )

    # Search users
    search_fields = (
        'email',
        'first_name',
        'last_name',
        'phone',
    )

    # Latest registered users first
    ordering = ('-date_joined',)

    # Prevent accidental password or date editing
    readonly_fields = (
        'password',
        'last_login',
        'date_joined',
    )

    # Display user details
    fields = (
        'email',
        'first_name',
        'last_name',
        'phone',
        'profile_image',
        'is_active',
        'is_staff',
        'is_superuser',
        'groups',
        'user_permissions',
        'password',
        'last_login',
        'date_joined',
    )

    # User creation will be handled through our APIs
    def has_add_permission(self, request):
        return False

    # Avoid accidental deletion
    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(OTP)
class OTPAdmin(admin.ModelAdmin):
    list_display = ('email', 'otp_type', 'code', 'is_used', 'created_at', 'expires_at')
    list_filter = ('otp_type', 'is_used')
    search_fields = ('email',)
    ordering = ('-created_at',)
    readonly_fields = ('code', 'created_at', 'expires_at')

    def has_add_permission(self, request):
        return False


@admin.register(Address)
class AddressAdmin(admin.ModelAdmin):
    list_display = ('full_name', 'user', 'city', 'state', 'is_default', 'created_at')
    list_filter = ('is_default', 'state', 'country')
    search_fields = ('full_name', 'user__email', 'city')
    ordering = ('-created_at',)
