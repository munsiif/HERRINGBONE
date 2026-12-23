import axiosInstance from './axiosInstance';

export const getAdminInventory = async (params = {}) => {
    const res = await axiosInstance.get('/catalog/admin/inventory/', { params });
    return res.data;
};

export const createInventoryVariant = async (payload) => {
    const res = await axiosInstance.post('/catalog/admin/inventory/', payload);
    return res.data;
};

export const updateInventoryVariant = async (variantId, payload) => {
    const res = await axiosInstance.patch(`/catalog/admin/inventory/${variantId}/`, payload);
    return res.data;
};

export const adjustInventoryStock = async (variantId, payload) => {
    const res = await axiosInstance.post(`/catalog/admin/inventory/${variantId}/adjust/`, payload);
    return res.data;
};

export const getInventoryHistory = async (variantId, page = 1) => {
    const res = await axiosInstance.get(`/catalog/admin/inventory/${variantId}/history/`, {
        params: { page },
    });
    return res.data;
};
