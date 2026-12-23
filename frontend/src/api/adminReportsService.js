import axiosInstance from './axiosInstance';

const BASE = '/catalog/admin/reports';

const cleanParams = (params = {}) => {
    const out = {};
    Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && String(v).trim() !== '') {
            out[k] = v;
        }
    });
    return out;
};

export const getReportFilters = async () => {
    const res = await axiosInstance.get(`${BASE}/filters/`);
    return res.data;
};

export const getOverviewReport = async (params = {}) => {
    const res = await axiosInstance.get(`${BASE}/overview/`, { params: cleanParams(params) });
    return res.data;
};

export const getSalesReport = async (params = {}) => {
    const res = await axiosInstance.get(`${BASE}/sales/`, { params: cleanParams(params) });
    return res.data;
};

export const getProductsReport = async (params = {}) => {
    const res = await axiosInstance.get(`${BASE}/products/`, { params: cleanParams(params) });
    return res.data;
};

export const getCustomersReport = async (params = {}) => {
    const res = await axiosInstance.get(`${BASE}/customers/`, { params: cleanParams(params) });
    return res.data;
};

export const getOrdersReport = async (params = {}) => {
    const res = await axiosInstance.get(`${BASE}/orders/`, { params: cleanParams(params) });
    return res.data;
};

export const getInventoryReport = async (params = {}) => {
    const res = await axiosInstance.get(`${BASE}/inventory/`, { params: cleanParams(params) });
    return res.data;
};

export const getFinancialReport = async (params = {}) => {
    const res = await axiosInstance.get(`${BASE}/financial/`, { params: cleanParams(params) });
    return res.data;
};

export const getCouponsReport = async (params = {}) => {
    const res = await axiosInstance.get(`${BASE}/coupons/`, { params: cleanParams(params) });
    return res.data;
};

export const getReviewsReport = async (params = {}) => {
    const res = await axiosInstance.get(`${BASE}/reviews/`, { params: cleanParams(params) });
    return res.data;
};

export const exportReport = async ({ report, format, params = {} }) => {
    const res = await axiosInstance.get(`${BASE}/export/${format}/`, {
        params: cleanParams({ ...params, report }),
        responseType: 'blob',
    });

    const disposition = res.headers['content-disposition'] || '';
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match ? match[1] : `herringbone-${report}-report.${format}`;

    const blobUrl = window.URL.createObjectURL(res.data);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
    return filename;
};

export default {
    getReportFilters,
    getOverviewReport,
    getSalesReport,
    getProductsReport,
    getCustomersReport,
    getOrdersReport,
    getInventoryReport,
    getFinancialReport,
    getCouponsReport,
    getReviewsReport,
    exportReport,
};
