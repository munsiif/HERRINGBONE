from django.contrib import admin
from .models import (
    Category,
    Product,
    ProductImage,
    CartItem,
    WishlistItem,
    Coupon,
    Order,
    OrderItem,
    RackCollection,
    RackItem,
)

admin.site.register(Coupon)
admin.site.register(Order)
admin.site.register(OrderItem)


class RackItemInline(admin.TabularInline):
    model = RackItem
    extra = 1
    ordering = ('sort_order', 'id')


@admin.register(RackCollection)
class RackCollectionAdmin(admin.ModelAdmin):
    list_display = ('title', 'slug', 'is_active', 'updated_at')
    list_filter = ('is_active',)
    search_fields = ('title', 'slug')
    prepopulated_fields = {'slug': ('title',)}
    inlines = [RackItemInline]
