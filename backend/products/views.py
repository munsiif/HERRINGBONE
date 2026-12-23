from django.shortcuts import get_object_or_404
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import RackCollection
from .serializers import RackCollectionSerializer


class RackCollectionView(APIView):
    """Public endpoint returning an active hanging rack lookbook collection and its ordered items."""

    permission_classes = [AllowAny]

    def get(self, request):
        slug = request.query_params.get('collection', 'classic-collection').strip() or 'classic-collection'
        collection = get_object_or_404(
            RackCollection.objects.prefetch_related('items'),
            slug=slug,
            is_active=True,
        )
        serializer = RackCollectionSerializer(collection, context={'request': request})
        return Response(serializer.data)
