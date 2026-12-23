import axiosInstance from './axiosInstance';

export const getAdminCoupons = async (params = {}) => {
    const res = await axiosInstance.get('/catalog/admin/coupons/', { params });
    return res.data;
};

export const getAdminCouponDetail = async (couponId) => {
    const res = await axiosInstance.get(`/catalog/admin/coupons/${couponId}/`);
    return res.data;
};

export const createAdminCoupon = async (payload) => {
    const res = await axiosInstance.post('/catalog/admin/coupons/', payload);
    return res.data;
};

export const updateAdminCoupon = async (couponId, payload) => {
    const res = await axiosInstance.patch(`/catalog/admin/coupons/${couponId}/`, payload);
    return res.data;
};

export const deleteAdminCoupon = async (couponId) => {
    const res = await axiosInstance.delete(`/catalog/admin/coupons/${couponId}/`);
    return res.data;
};

export const toggleAdminCoupon = async (couponId) => {
    const res = await axiosInstance.post(`/catalog/admin/coupons/${couponId}/toggle/`);
    return res.data;
};

export const getAdminCouponRedemptions = async (couponId, params = {}) => {
    const res = await axiosInstance.get(`/catalog/admin/coupons/${couponId}/redemptions/`, {
        params,
    });
    return res.data;
};
