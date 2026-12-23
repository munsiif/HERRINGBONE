from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from products.models import RackCollection, RackItem


class RackCollectionAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.collection = RackCollection.objects.create(
            title='THE CLASSIC COLLECTION',
            slug='classic-collection',
            cta_label='EXPLORE THE COLLECTION',
            cta_url='/shop',
            is_active=True,
        )
        RackItem.objects.create(
            collection=self.collection,
            product_slug='second-garment',
            title='Second Garment',
            subtitle='Cashmere',
            sort_order=2,
        )
        RackItem.objects.create(
            collection=self.collection,
            product_slug='first-garment',
            title='First Garment',
            subtitle='Virgin Wool',
            sort_order=1,
        )

    def test_get_active_rack_collection_returns_ordered_items(self):
        res = self.client.get('/api/v1/rack/', {'collection': 'classic-collection'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['slug'], 'classic-collection')
        titles = [item['title'] for item in res.data['items']]
        self.assertEqual(titles, ['First Garment', 'Second Garment'])

    def test_inactive_collection_returns_404(self):
        self.collection.is_active = False
        self.collection.save(update_fields=['is_active'])
        res = self.client.get('/api/v1/rack/', {'collection': 'classic-collection'})
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
