import customerAxios from './customerAxios';

export const fetchWishlist = async () => {
    const res = await customerAxios.get('/catalog/wishlist/');
    return res.data;
};

export const toggleWishlistApi = async (productId) => {
    const res = await customerAxios.post('/catalog/wishlist/toggle/', {
        product_id: productId,
    });
    return res.data;
};
