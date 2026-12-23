
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from .serializers import RegisterSerializer
from ..permissions import IsAdminUser
from ..models import User
from .serializers import RegisterSerializer, UserListSerializer
from django.db.models import Q
from rest_framework.pagination import PageNumberPagination


@api_view(['POST'])
@permission_classes([AllowAny])
def register_customer(request):

    serializer = RegisterSerializer(data=request.data)

    if serializer.is_valid():
        user = serializer.save()

        return Response(
            {
                "message": "Customer registered successfully!",
                "email": user.email
            },
            status=status.HTTP_201_CREATED
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


#  Admin DASHBOARD

@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_dashboard(request):

    return Response({
        "message": "Welcome to HERRINGBONE Admin Dashboard!",
        "admin": request.user.email
    })

# FIND how many  users list




# Pagination

class AdminUserPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = 'page_size'
    max_page_size = 50


# Admin User List, Search and Pagination

@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_user_list(request):

    search = request.query_params.get('search', '')

    users = User.objects.filter(
        is_staff=False,
        is_superuser=False
    )

    if search:
        users = users.filter(
            Q(first_name__icontains=search) |
            Q(last_name__icontains=search) |
            Q(email__icontains=search) |
            Q(phone__icontains=search)
        )

    users = users.order_by('-date_joined')

    paginator = AdminUserPagination()
    paginated_users = paginator.paginate_queryset(users, request)

    serializer = UserListSerializer(
        paginated_users,
        many=True
    )

    return paginator.get_paginated_response(serializer.data)


# Block and unblock Customer acounts


@api_view(['PATCH'])
@permission_classes([IsAdminUser])
def admin_toggle_user_status(request, user_id):

    try:
        user = User.objects.get(
            id=user_id,
            is_staff=False,
            is_superuser=False
        )

    except User.DoesNotExist:
        return Response(
            {"error": "Customer not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    is_active = request.data.get('is_active')

    if not isinstance(is_active, bool):
        return Response(
            {"error": "is_active must be true or false"},
            status=status.HTTP_400_BAD_REQUEST
        )

    user.is_active = is_active
    user.save(update_fields=['is_active'])

    return Response({
        "message": "Customer status updated successfully",
        "user_id": user.id,
        "email": user.email,
        "is_active": user.is_active
    })
