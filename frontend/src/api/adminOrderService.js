import axiosInstance from './axiosInstance';

export const getAdminOrders = async (params = {}) => {
    const res = await axiosInstance.get('/catalog/admin/orders/', { params });
    return res.data;
};

export const getAdminOrderDetail = async (orderId) => {
    const res = await axiosInstance.get(`/catalog/admin/orders/${orderId}/`);
    return res.data;
};

export const updateAdminOrderStatus = async (orderId, payload) => {
    const res = await axiosInstance.patch(`/catalog/admin/orders/${orderId}/status/`, payload);
    return res.data;
};

export const confirmAdminCodPayment = async (orderId, note = '') => {
    const res = await axiosInstance.post(
        `/catalog/admin/orders/${orderId}/confirm-cod-payment/`,
        { note }
    );
    return res.data;
};

export const confirmAdminRefund = async (orderId, payload) => {
    const res = await axiosInstance.post(
        `/catalog/admin/orders/${orderId}/confirm-refund/`,
        payload
    );
    return res.data;
};

export const getAdminReturns = async (params = {}) => {
    const res = await axiosInstance.get('/catalog/admin/returns/', { params });
    return res.data;
};

export const decideAdminReturn = async (returnId, payload) => {
    const res = await axiosInstance.patch(
        `/catalog/admin/returns/${returnId}/decision/`,
        payload
    );
    return res.data;
};

export const receiveAdminReturn = async (returnId, payload) => {
    const res = await axiosInstance.post(
        `/catalog/admin/returns/${returnId}/receive/`,
        payload
    );
    return res.data;
};
