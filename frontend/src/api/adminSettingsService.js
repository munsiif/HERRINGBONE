import axiosInstance from './axiosInstance';

const BASE = '/settings';

const adminSettingsService = {
    getAll: async () => {
        const { data } = await axiosInstance.get(`${BASE}/`);
        return data;
    },

    getSection: async (section) => {
        const { data } = await axiosInstance.get(`${BASE}/${section}/`);
        return data;
    },

    updateSection: async (section, payload, isMultipart = false) => {
        const config = isMultipart
            ? { headers: { 'Content-Type': 'multipart/form-data' } }
            : undefined;
        const { data } = await axiosInstance.patch(`${BASE}/${section}/`, payload, config);
        return data;
    },

    updateAdminProfile: async (payload, isMultipart = false) => {
        const config = isMultipart
            ? { headers: { 'Content-Type': 'multipart/form-data' } }
            : undefined;
        const { data } = await axiosInstance.patch(`${BASE}/admin-profile/`, payload, config);
        return data;
    },

    changeAdminPassword: async (payload) => {
        const { data } = await axiosInstance.post(`${BASE}/admin-profile/change-password/`, payload);
        return data;
    },

    getSecurityInfo: async () => {
        const { data } = await axiosInstance.get(`${BASE}/security/`);
        return data;
    },

    getSystemInfo: async () => {
        const { data } = await axiosInstance.get(`${BASE}/system/`);
        return data;
    },

    getAuditLogs: async (params = {}) => {
        const { data } = await axiosInstance.get(`${BASE}/audit-logs/`, { params });
        return data;
    },
};

export default adminSettingsService;
