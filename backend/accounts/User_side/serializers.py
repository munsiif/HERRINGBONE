
import re
from rest_framework import serializers
from ..models import User, Address
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError


NAME_REGEX = re.compile(r"^[A-Za-zÀ-ÖØ-öø-ÿ]+(?:[ '\-][A-Za-zÀ-ÖØ-öø-ÿ]+)*$")
PHONE_REGEX = re.compile(r"^\+?[0-9]{7,15}$")


def validate_person_name(value, label='Name'):
    cleaned = ' '.join(value.strip().split())
    if not cleaned:
        raise serializers.ValidationError(f'{label} is required.')
    if len(cleaned) < 2 or len(cleaned) > 50:
        raise serializers.ValidationError(f'{label} must be between 2 and 50 characters.')
    if not NAME_REGEX.match(cleaned):
        raise serializers.ValidationError(
            f'{label} may only contain letters, spaces, hyphens, or apostrophes.'
        )
    return cleaned


def validate_phone_number(value):
    cleaned = value.replace(' ', '').strip()
    if cleaned and not PHONE_REGEX.match(cleaned):
        raise serializers.ValidationError(
            'Enter a valid phone number (7 to 15 digits, optional leading +).'
        )
    return cleaned


# ── Registration ──────────────────────────────────────────────────

class CustomerRegisterSerializer(serializers.ModelSerializer):

    confirm_password = serializers.CharField(
        write_only=True,
        required=True
    )

    class Meta:
        model = User
        fields = [
            'first_name',
            'last_name',
            'email',
            'phone',
            'password',
            'confirm_password',
        ]

        extra_kwargs = {
            'password': {'write_only': True},
            'first_name': {'required': True},
            'last_name': {'required': True},
            'phone': {'required': True, 'allow_blank': False},
        }

    def validate_email(self, value):
        email = value.strip().lower()

        if User.objects.filter(email__iexact=email, is_active=True).exists():
            raise serializers.ValidationError(
                'An account with this email already exists.'
            )

        # Allow re-registration for unverified accounts
        inactive_user = User.objects.filter(
            email__iexact=email,
            is_active=False
        ).first()

        if inactive_user:
            if inactive_user.last_login is not None:
                # Admin-blocked user — don't allow re-registration
                raise serializers.ValidationError(
                    'An account with this email already exists.'
                )
            else:
                # Never verified — delete and allow re-registration
                inactive_user.delete()

        return email

    def validate_first_name(self, value):
        return validate_person_name(value, 'First name')

    def validate_last_name(self, value):
        return validate_person_name(value, 'Last name')

    def validate_phone(self, value):
        cleaned = value.replace(' ', '').strip()
        if not cleaned:
            raise serializers.ValidationError('Mobile number is required.')
        if not re.match(r'^\+?[0-9]{10,15}$', cleaned):
            raise serializers.ValidationError(
                'Enter a valid mobile number (10 to 15 digits, optional leading +).'
            )
        return cleaned

    def validate_password(self, value):
        try:
            validate_password(value)
        except ValidationError as e:
            raise serializers.ValidationError(list(e.messages))
        return value

    def validate(self, data):
        if data['password'] != data['confirm_password']:
            raise serializers.ValidationError({
                'confirm_password': 'Passwords do not match.'
            })
        return data

    def create(self, validated_data):
        validated_data.pop('confirm_password')

        user = User.objects.create_user(
            is_active=False,
            **validated_data
        )

        return user


# ── OTP Verification ─────────────────────────────────────────────

class VerifyOTPSerializer(serializers.Serializer):
    email = serializers.EmailField(required=True)
    otp = serializers.CharField(
        required=True,
        max_length=6,
        min_length=6
    )
    otp_type = serializers.ChoiceField(
        choices=['register', 'login', 'password_reset', 'email_change'],
        default='register'
    )


class ResendOTPSerializer(serializers.Serializer):
    email = serializers.EmailField(required=True)
    otp_type = serializers.ChoiceField(
        choices=['register', 'login', 'password_reset'],
        default='register'
    )


# ── Password Management ──────────────────────────────────────────

class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField(required=True)


class ResetPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField(required=True)
    otp = serializers.CharField(
        required=True,
        max_length=6,
        min_length=6
    )
    new_password = serializers.CharField(
        required=True,
        write_only=True
    )
    confirm_password = serializers.CharField(
        required=True,
        write_only=True
    )

    def validate_new_password(self, value):
        try:
            validate_password(value)
        except ValidationError as e:
            raise serializers.ValidationError(list(e.messages))
        return value

    def validate(self, data):
        if data['new_password'] != data['confirm_password']:
            raise serializers.ValidationError({
                'confirm_password': 'Passwords do not match.'
            })
        return data


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(required=True)
    new_password = serializers.CharField(required=True)
    confirm_password = serializers.CharField(required=True)

    def validate_old_password(self, value):
        user = self.context['request'].user

        if not user.check_password(value):
            raise serializers.ValidationError(
                'Current password is incorrect.'
            )

        return value

    def validate_new_password(self, value):
        try:
            validate_password(value)
        except ValidationError as e:
            raise serializers.ValidationError(list(e.messages))
        return value

    def validate(self, data):
        if data['new_password'] != data['confirm_password']:
            raise serializers.ValidationError({
                'confirm_password': 'Passwords do not match.'
            })

        if data['old_password'] == data['new_password']:
            raise serializers.ValidationError({
                'new_password': 'New password must be different from current password.'
            })

        return data


# ── Profile ───────────────────────────────────────────────────────

class CustomerProfileSerializer(serializers.ModelSerializer):

    profile_image = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id',
            'first_name',
            'last_name',
            'email',
            'phone',
            'profile_image',
            'date_joined',
        ]

        read_only_fields = ['id', 'email', 'date_joined']

    def validate_first_name(self, value):
        return validate_person_name(value, 'First name')

    def validate_last_name(self, value):
        return validate_person_name(value, 'Last name')

    def validate_phone(self, value):
        cleaned = value.replace(' ', '').strip()
        if not cleaned:
            raise serializers.ValidationError('Mobile number is required.')
        if not re.match(r'^\+?[0-9]{10,15}$', cleaned):
            raise serializers.ValidationError(
                'Enter a valid mobile number (10 to 15 digits, optional leading +).'
            )
        return cleaned

    def get_profile_image(self, obj):
        if obj.profile_image:
            request = self.context.get('request')

            if request:
                return request.build_absolute_uri(obj.profile_image.url)

            return obj.profile_image.url

        return None


class ProfileImageSerializer(serializers.ModelSerializer):

    class Meta:
        model = User
        fields = ['profile_image']

    def validate_profile_image(self, value):
        # 5MB limit
        if value.size > 5 * 1024 * 1024:
            raise serializers.ValidationError(
                'Image file size must be under 5MB.'
            )

        allowed_types = ['image/jpeg', 'image/png', 'image/webp']

        if value.content_type not in allowed_types:
            raise serializers.ValidationError(
                'Only JPEG, PNG, and WebP images are allowed.'
            )

        return value


# ── Email Change ──────────────────────────────────────────────────

class ChangeEmailRequestSerializer(serializers.Serializer):
    new_email = serializers.EmailField(required=True)

    def validate_new_email(self, value):
        value = value.strip().lower()
        request = self.context.get('request')

        if request and request.user.email == value:
            raise serializers.ValidationError(
                'This is already your current email.'
            )

        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                'This email is already in use.'
            )

        return value


class ChangeEmailVerifySerializer(serializers.Serializer):
    new_email = serializers.EmailField(required=True)
    otp = serializers.CharField(
        required=True,
        max_length=6,
        min_length=6
    )


# ── Addresses ─────────────────────────────────────────────────────

class AddressSerializer(serializers.ModelSerializer):

    class Meta:
        model = Address
        fields = [
            'id',
            'full_name',
            'phone',
            'street_address',
            'city',
            'state',
            'postal_code',
            'country',
            'is_default',
            'created_at',
            'updated_at',
        ]

        read_only_fields = ['id', 'created_at', 'updated_at']
