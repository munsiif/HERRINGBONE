import axiosInstance from './axiosInstance';

export const getAdminReviews = async (params = {}) => {
    const res = await axiosInstance.get('/catalog/admin/reviews/', { params });
    return res.data;
};

export const getAdminReviewDetail = async (reviewId) => {
    const res = await axiosInstance.get(`/catalog/admin/reviews/${reviewId}/`);
    return res.data;
};

export const moderateAdminReview = async (reviewId, payload) => {
    const res = await axiosInstance.patch(`/catalog/admin/reviews/${reviewId}/moderate/`, payload);
    return res.data;
};

export const respondAdminReview = async (reviewId, adminResponse) => {
    const res = await axiosInstance.post(`/catalog/admin/reviews/${reviewId}/respond/`, {
        admin_response: adminResponse,
    });
    return res.data;
};
