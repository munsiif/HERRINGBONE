import customerAxios from './customerAxios';

export const getProductReviews = async (slug, params = {}) => {
    const res = await customerAxios.get(`/catalog/products/${slug}/reviews/`, { params });
    return res.data;
};

export const getMyReviews = async () => {
    const res = await customerAxios.get('/catalog/reviews/');
    return res.data;
};

export const submitProductReview = async ({ productId, rating, title, description, images = [] }) => {
    const fd = new FormData();
    fd.append('product_id', productId);
    fd.append('rating', rating);
    fd.append('title', title);
    fd.append('description', description);
    images.forEach((img) => fd.append('images', img));

    const res = await customerAxios.post('/catalog/reviews/', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
};

export const updateMyReview = async (reviewId, payload) => {
    const res = await customerAxios.patch(`/catalog/reviews/${reviewId}/`, payload);
    return res.data;
};

export const deleteMyReview = async (reviewId) => {
    const res = await customerAxios.delete(`/catalog/reviews/${reviewId}/`);
    return res.data;
};

export const toggleReviewHelpful = async (reviewId) => {
    const res = await customerAxios.post(`/catalog/reviews/${reviewId}/helpful/`);
    return res.data;
};

export const reportProductReview = async (reviewId, reason) => {
    const res = await customerAxios.post(`/catalog/reviews/${reviewId}/report/`, { reason });
    return res.data;
};
