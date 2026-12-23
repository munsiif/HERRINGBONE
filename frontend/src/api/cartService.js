import customerAxios from './customerAxios';

export const fetchCart = async () => {
    const res = await customerAxios.get('/catalog/cart/');
    return res.data;
};

export const addCartItem = async (productId, quantity = 1, selectedSize = '', selectedColor = '') => {
    const res = await customerAxios.post('/catalog/cart/add/', {
        product_id: productId,
        quantity,
        selected_size: selectedSize,
        selected_color: selectedColor,
    });
    return res.data;
};

export const updateCartItemQty = async (itemId, quantity) => {
    const res = await customerAxios.patch(`/catalog/cart/items/${itemId}/`, {
        quantity,
    });
    return res.data;
};

export const removeCartItem = async (itemId) => {
    const res = await customerAxios.delete(`/catalog/cart/items/${itemId}/`);
    return res.data;
};

export const checkoutOrder = async (addressId = null) => {
    const payload = addressId ? { address_id: addressId } : {};
    const res = await customerAxios.post('/catalog/checkout/', payload);
    return res.data;
};