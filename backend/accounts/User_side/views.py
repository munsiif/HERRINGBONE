
from rest_framework import status
from rest_framework.decorators import (
    api_view,
    permission_classes,
    throttle_classes,
    parser_classes,
)
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework_simplejwt.tokens import RefreshToken

from django.core.mail import send_mail
from django.core.validators import validate_email
from django.core.exceptions import ValidationError as DjangoValidationError
from django.contrib.auth.models import update_last_login

from ..models import User, OTP, Address
from ..permissions import IsCustomerUser
from ..throttles import (
    LoginRateThrottle,
    RegisterRateThrottle,
    OTPRateThrottle,
)

from .serializers import (
    CustomerRegisterSerializer,
    VerifyOTPSerializer,
    ResendOTPSerializer,
    ForgotPasswordSerializer,
    ResetPasswordSerializer,
    ChangePasswordSerializer,
    CustomerProfileSerializer,
    ProfileImageSerializer,
    ChangeEmailRequestSerializer,
    ChangeEmailVerifySerializer,
    AddressSerializer,
)


from django.conf import settings
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests

# ══════════════════════════════════════════════════════════════════
#  CUSTOMER AUTHENTICATION
# ══════════════════════════════════════════════════════════════════


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([RegisterRateThrottle])
def customer_register(request):

    serializer = CustomerRegisterSerializer(data=request.data)

    if serializer.is_valid():
        user = serializer.save()

        # Generate and send OTP
        otp = OTP.generate(user.email, 'register')
        try:
            send_mail(
                subject='HERRINGBONE — Verify Your Email',
                message=(
                    f'Your verification code is: {otp.code}\n\n'
                    f'This code expires in 5 minutes.'
                ),
                from_email=None,
                recipient_list=[user.email],
                fail_silently=False,
            )
        except Exception as mail_err:
            print(f'[SMTP WARNING] Email failed for {user.email}: {mail_err} | OTP: {otp.code}')

        return Response(
            {
                'message': 'Registration successful. Please verify your email with the OTP sent.',
                'email': user.email,
            },
            status=status.HTTP_201_CREATED,
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST,
    )


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([OTPRateThrottle])
def verify_otp(request):

    serializer = VerifyOTPSerializer(data=request.data)

    if serializer.is_valid():
        email = serializer.validated_data['email'].strip().lower()
        code = serializer.validated_data['otp']
        otp_type = serializer.validated_data.get('otp_type', 'register')

        otp = OTP.objects.filter(
            email__iexact=email,
            code=code,
            otp_type=otp_type,
            is_used=False,
        ).order_by('-created_at').first()

        if not otp:
            return Response(
                {'error': 'Invalid OTP.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if otp.is_expired():
            return Response(
                {'error': 'OTP has expired. Please request a new one.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        otp.is_used = True
        otp.save(update_fields=['is_used'])

        # Activate user on registration verification
        if otp_type == 'register':
            try:
                user = User.objects.get(email__iexact=email)
                user.is_active = True
                user.save(update_fields=['is_active'])
            except User.DoesNotExist:
                return Response(
                    {'error': 'User not found.'},
                    status=status.HTTP_404_NOT_FOUND,
                )

        return Response({
            'message': 'OTP verified successfully.',
        })

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST,
    )


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([OTPRateThrottle])
def resend_otp(request):

    serializer = ResendOTPSerializer(data=request.data)

    if serializer.is_valid():
        email = serializer.validated_data['email'].strip().lower()
        otp_type = serializer.validated_data.get('otp_type', 'register')

        # Check cooldown — at least 60 seconds between OTPs
        from django.utils import timezone
        from datetime import timedelta

        recent_otp = OTP.objects.filter(
            email__iexact=email,
            otp_type=otp_type,
            created_at__gte=timezone.now() - timedelta(seconds=60),
        ).exists()

        if recent_otp:
            return Response(
                {'error': 'Please wait before requesting a new OTP.'},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        # Validate that the user exists for this OTP type
        if otp_type == 'register':
            if not User.objects.filter(
                email__iexact=email,
                is_active=False,
            ).exists():
                return Response(
                    {'error': 'No pending registration found for this email.'},
                    status=status.HTTP_404_NOT_FOUND,
                )

        elif otp_type == 'login':
            if not User.objects.filter(
                email__iexact=email,
                is_active=True,
                is_staff=False,
            ).exists():
                return Response(
                    {'error': 'No active customer account found for this email.'},
                    status=status.HTTP_404_NOT_FOUND,
                )

        elif otp_type == 'password_reset':
            if not User.objects.filter(
                email__iexact=email,
                is_staff=False,
            ).exists():
                # Don't reveal if email exists
                return Response({
                    'message': 'If an account exists, a new OTP has been sent.',
                })

        otp = OTP.generate(email, otp_type)

        subject_map = {
            'register': 'HERRINGBONE — Verify Your Email',
            'login': 'HERRINGBONE — Sign-In Verification Code',
            'password_reset': 'HERRINGBONE — Password Reset Code',
        }

        send_mail(
            subject=subject_map.get(otp_type, 'HERRINGBONE — Verification Code'),
            message=(
                f'Your verification code is: {otp.code}\n\n'
                f'This code expires in 5 minutes.'
            ),
            from_email=None,
            recipient_list=[email],
            fail_silently=False,
        )

        return Response({
            'message': 'OTP sent successfully.',
        })

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST,
    )


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([LoginRateThrottle])
def customer_login(request):

    email = request.data.get('email', '').strip().lower()
    password = request.data.get('password', '')

    if not email or not password:
        return Response(
            {'error': 'Email and password are required.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        validate_email(email)
    except DjangoValidationError:
        return Response(
            {'error': 'Please enter a valid email address.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        user = User.objects.get(email__iexact=email)
    except User.DoesNotExist:
        return Response(
            {'error': 'Invalid email or password.'},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    # Reject admin/staff accounts from customer login
    if user.is_staff or user.is_superuser:
        return Response(
            {'error': 'Invalid email or password.'},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    if not user.is_active:
        return Response(
            {'error': 'Your account has been deactivated. Please contact support.'},
            status=status.HTTP_403_FORBIDDEN,
        )

    if not user.check_password(password):
        return Response(
            {'error': 'Invalid email or password.'},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    update_last_login(None, user)
    refresh = RefreshToken.for_user(user)

    return Response({
        'message': 'Login successful.',
        'access': str(refresh.access_token),
        'refresh': str(refresh),
        'user': {
            'id': user.id,
            'email': user.email,
            'first_name': user.first_name,
            'last_name': user.last_name,
        },
    })


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([OTPRateThrottle])
def customer_login_request_otp(request):

    email = request.data.get('email', '').strip().lower()

    if not email:
        return Response(
            {'error': 'Email address is required.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        validate_email(email)
    except DjangoValidationError:
        return Response(
            {'error': 'Please enter a valid email address.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        user = User.objects.get(email__iexact=email)
    except User.DoesNotExist:
        return Response(
            {'error': 'No customer account found with this email.'},
            status=status.HTTP_404_NOT_FOUND,
        )

    if user.is_staff or user.is_superuser:
        return Response(
            {'error': 'No customer account found with this email.'},
            status=status.HTTP_404_NOT_FOUND,
        )

    if not user.is_active:
        return Response(
            {'error': 'Your account has been deactivated. Please contact support.'},
            status=status.HTTP_403_FORBIDDEN,
        )

    otp = OTP.generate(user.email, 'login')

    send_mail(
        subject='HERRINGBONE — Sign-In Verification Code',
        message=(
            f'Your HERRINGBONE sign-in verification code is: {otp.code}\n\n'
            f'This code expires in 5 minutes. If you did not attempt to sign in, '
            f'please secure your account immediately.'
        ),
        from_email=None,
        recipient_list=[user.email],
        fail_silently=False,
    )

    return Response({
        'requires_otp': True,
        'message': 'Verification code sent to your email.',
        'email': user.email,
    })


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([OTPRateThrottle])
def customer_login_verify_otp(request):

    email = request.data.get('email', '').strip().lower()
    code = request.data.get('otp', '').strip()

    if not email or not code:
        return Response(
            {'error': 'Email and OTP code are required.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    otp = OTP.objects.filter(
        email__iexact=email,
        code=code,
        otp_type='login',
        is_used=False,
    ).order_by('-created_at').first()

    if not otp:
        return Response(
            {'error': 'Invalid verification code.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if otp.is_expired():
        return Response(
            {'error': 'Verification code has expired. Please request a new one.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        user = User.objects.get(email__iexact=email, is_staff=False, is_superuser=False)
    except User.DoesNotExist:
        return Response(
            {'error': 'Account not found.'},
            status=status.HTTP_404_NOT_FOUND,
        )

    if not user.is_active:
        return Response(
            {'error': 'Your account has been deactivated. Please contact support.'},
            status=status.HTTP_403_FORBIDDEN,
        )

    otp.is_used = True
    otp.save(update_fields=['is_used'])
    update_last_login(None, user)

    refresh = RefreshToken.for_user(user)

    return Response({
        'message': 'Login successful.',
        'access': str(refresh.access_token),
        'refresh': str(refresh),
        'user': {
            'id': user.id,
            'email': user.email,
            'first_name': user.first_name,
            'last_name': user.last_name,
        },
    })
# google customer login

@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([LoginRateThrottle])
def customer_google_login(request):

    token = request.data.get('credential', '').strip()
    if not token:
        return Response(
            {'error': 'Google credential token is required.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if not settings.GOOGLE_CLIENT_ID:
        return Response(
            {'error': 'Google login is not configured on the server.'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    try:
        idinfo = id_token.verify_oauth2_token(
            token,
            google_requests.Request(),
            settings.GOOGLE_CLIENT_ID,
        )
    except ValueError:
        return Response(
            {'error': 'Invalid or expired Google token.'},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    if not idinfo.get('email_verified'):
        return Response(
            {'error': 'Your Google email address is not verified.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    email = idinfo.get('email', '').strip().lower()
    first_name = idinfo.get('given_name', '').strip()
    last_name = idinfo.get('family_name', '').strip()

    user = User.objects.filter(email__iexact=email).first()

    if user:
        if user.is_staff or user.is_superuser:
            return Response(
                {'error': 'Admin accounts cannot sign in here.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        if not user.is_active:
            # If never logged in before (unverified OTP signup), activate via Google
            if user.last_login is None:
                user.is_active = True
                user.save(update_fields=['is_active'])
            else:
                return Response(
                    {'error': 'Your account has been deactivated. Please contact support.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
    else:
        user = User.objects.create_user(
            email=email,
            first_name=first_name,
            last_name=last_name,
            is_active=True,
        )
        user.set_unusable_password()
        user.save(update_fields=['password'])

    update_last_login(None, user)
    refresh = RefreshToken.for_user(user)

    return Response({
        'message': 'Google login successful.',
        'access': str(refresh.access_token),
        'refresh': str(refresh),
        'user': {
            'id': user.id,
            'email': user.email,
            'first_name': user.first_name,
            'last_name': user.last_name,
        },
    })






# ══════════════════════════════════════════════════════════════════
#  PASSWORD MANAGEMENT
# ══════════════════════════════════════════════════════════════════


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([OTPRateThrottle])
def forgot_password(request):

    serializer = ForgotPasswordSerializer(data=request.data)

    if serializer.is_valid():
        email = serializer.validated_data['email'].strip().lower()

        # Always return success to prevent email enumeration
        try:
            user = User.objects.get(email__iexact=email, is_staff=False)

            otp = OTP.generate(email, 'password_reset')

            send_mail(
                subject='HERRINGBONE — Password Reset Code',
                message=(
                    f'Your password reset code is: {otp.code}\n\n'
                    f'This code expires in 5 minutes.'
                ),
                from_email=None,
                recipient_list=[email],
                fail_silently=False,
            )

        except User.DoesNotExist:
            pass

        return Response({
            'message': 'If an account exists with this email, a reset code has been sent.',
        })

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST,
    )


@api_view(['POST'])
@permission_classes([AllowAny])
def reset_password(request):

    serializer = ResetPasswordSerializer(data=request.data)

    if serializer.is_valid():
        email = serializer.validated_data['email'].strip().lower()
        code = serializer.validated_data['otp']
        new_password = serializer.validated_data['new_password']

        otp = OTP.objects.filter(
            email__iexact=email,
            code=code,
            otp_type='password_reset',
            is_used=False,
        ).order_by('-created_at').first()

        if not otp or not otp.is_valid():
            return Response(
                {'error': 'Invalid or expired OTP.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            user = User.objects.get(email__iexact=email, is_staff=False)
        except User.DoesNotExist:
            return Response(
                {'error': 'User not found.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        otp.is_used = True
        otp.save(update_fields=['is_used'])

        user.set_password(new_password)
        user.save(update_fields=['password'])

        return Response({
            'message': 'Password reset successfully.',
        })

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST,
    )


@api_view(['POST'])
@permission_classes([IsCustomerUser])
def change_password(request):

    serializer = ChangePasswordSerializer(
        data=request.data,
        context={'request': request},
    )

    if serializer.is_valid():
        user = request.user
        user.set_password(serializer.validated_data['new_password'])
        user.save(update_fields=['password'])

        return Response({
            'message': 'Password changed successfully.',
        })

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST,
    )


# ══════════════════════════════════════════════════════════════════
#  CUSTOMER PROFILE
# ══════════════════════════════════════════════════════════════════


@api_view(['GET', 'PUT'])
@permission_classes([IsCustomerUser])
def customer_profile(request):

    if request.method == 'GET':
        serializer = CustomerProfileSerializer(
            request.user,
            context={'request': request},
        )

        return Response(serializer.data)

    elif request.method == 'PUT':
        serializer = CustomerProfileSerializer(
            request.user,
            data=request.data,
            partial=True,
            context={'request': request},
        )

        if serializer.is_valid():
            serializer.save()

            return Response({
                'message': 'Profile updated successfully.',
                'user': serializer.data,
            })

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST,
        )


@api_view(['POST', 'DELETE'])
@permission_classes([IsCustomerUser])
@parser_classes([MultiPartParser, FormParser])
def profile_image(request):

    user = request.user

    if request.method == 'POST':
        serializer = ProfileImageSerializer(user, data=request.data)

        if serializer.is_valid():
            # Delete old image if it exists
            if user.profile_image:
                user.profile_image.delete(save=False)

            serializer.save()

            return Response({
                'message': 'Profile image updated successfully.',
                'profile_image': request.build_absolute_uri(
                    user.profile_image.url
                ),
            })

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST,
        )

    elif request.method == 'DELETE':
        if user.profile_image:
            user.profile_image.delete(save=True)

        return Response({
            'message': 'Profile image removed successfully.',
        })


# ══════════════════════════════════════════════════════════════════
#  EMAIL CHANGE
# ══════════════════════════════════════════════════════════════════


@api_view(['POST'])
@permission_classes([IsCustomerUser])
@throttle_classes([OTPRateThrottle])
def change_email_request(request):

    serializer = ChangeEmailRequestSerializer(
        data=request.data,
        context={'request': request},
    )

    if serializer.is_valid():
        new_email = serializer.validated_data['new_email']

        otp = OTP.generate(new_email, 'email_change')

        send_mail(
            subject='HERRINGBONE — Email Change Verification',
            message=(
                f'Your email change verification code is: {otp.code}\n\n'
                f'This code expires in 5 minutes.'
            ),
            from_email=None,
            recipient_list=[new_email],
            fail_silently=False,
        )

        return Response({
            'message': 'Verification code sent to your new email address.',
        })

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST,
    )


@api_view(['POST'])
@permission_classes([IsCustomerUser])
def change_email_verify(request):

    serializer = ChangeEmailVerifySerializer(data=request.data)

    if serializer.is_valid():
        new_email = serializer.validated_data['new_email'].strip().lower()
        code = serializer.validated_data['otp']

        otp = OTP.objects.filter(
            email__iexact=new_email,
            code=code,
            otp_type='email_change',
            is_used=False,
        ).order_by('-created_at').first()

        if not otp or not otp.is_valid():
            return Response(
                {'error': 'Invalid or expired OTP.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Double-check the new email isn't taken
        if User.objects.filter(
            email__iexact=new_email
        ).exclude(pk=request.user.pk).exists():
            return Response(
                {'error': 'This email is already in use.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        otp.is_used = True
        otp.save(update_fields=['is_used'])

        user = request.user
        user.email = new_email
        user.save(update_fields=['email'])

        return Response({
            'message': 'Email changed successfully.',
            'email': new_email,
        })

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST,
    )


# ══════════════════════════════════════════════════════════════════
#  CUSTOMER ADDRESSES
# ══════════════════════════════════════════════════════════════════


@api_view(['GET', 'POST'])
@permission_classes([IsCustomerUser])
def address_list_create(request):

    if request.method == 'GET':
        addresses = Address.objects.filter(user=request.user)
        serializer = AddressSerializer(addresses, many=True)
        return Response(serializer.data)

    elif request.method == 'POST':
        serializer = AddressSerializer(data=request.data)

        if serializer.is_valid():
            serializer.save(user=request.user)

            return Response(
                {
                    'message': 'Address added successfully.',
                    'address': serializer.data,
                },
                status=status.HTTP_201_CREATED,
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST,
        )


@api_view(['GET', 'PUT', 'DELETE'])
@permission_classes([IsCustomerUser])
def address_detail(request, address_id):

    try:
        address = Address.objects.get(
            id=address_id,
            user=request.user,
        )
    except Address.DoesNotExist:
        return Response(
            {'error': 'Address not found.'},
            status=status.HTTP_404_NOT_FOUND,
        )

    if request.method == 'GET':
        serializer = AddressSerializer(address)
        return Response(serializer.data)

    elif request.method == 'PUT':
        serializer = AddressSerializer(
            address,
            data=request.data,
            partial=True,
        )

        if serializer.is_valid():
            serializer.save()

            return Response({
                'message': 'Address updated successfully.',
                'address': serializer.data,
            })

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST,
        )

    elif request.method == 'DELETE':
        was_default = address.is_default
        address.delete()

        # If deleted address was default, make the next one default
        if was_default:
            next_address = Address.objects.filter(
                user=request.user
            ).first()

            if next_address:
                next_address.is_default = True
                next_address.save(update_fields=['is_default'])

        return Response({
            'message': 'Address deleted successfully.',
        })


@api_view(['PATCH'])
@permission_classes([IsCustomerUser])
def address_set_default(request, address_id):

    try:
        address = Address.objects.get(
            id=address_id,
            user=request.user,
        )
    except Address.DoesNotExist:
        return Response(
            {'error': 'Address not found.'},
            status=status.HTTP_404_NOT_FOUND,
        )

    address.is_default = True
    address.save()

    return Response({
        'message': 'Default address updated successfully.',
    })
