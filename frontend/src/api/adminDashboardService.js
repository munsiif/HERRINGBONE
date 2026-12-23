import axiosInstance from './axiosInstance';

export const getDashboardSummary = async (params = {}) => {
    const res = await axiosInstance.get('/catalog/admin/dashboard/summary/', { params });
    return res.data;
};

export const getDashboardRevenueAnalytics = async (params = {}) => {
    const res = await axiosInstance.get('/catalog/admin/dashboard/revenue-analytics/', { params });
    return res.data;
};

export const getDashboardTopProducts = async (params = {}) => {
    const res = await axiosInstance.get('/catalog/admin/dashboard/top-products/', { params });
    return res.data;
};

export const getDashboardCustomerAnalytics = async (params = {}) => {
    const res = await axiosInstance.get('/catalog/admin/dashboard/customer-analytics/', { params });
    return res.data;
};

export const getDashboardOrders = async (params = {}) => {
    const res = await axiosInstance.get('/catalog/admin/dashboard/orders/', { params });
    return res.data;
};
