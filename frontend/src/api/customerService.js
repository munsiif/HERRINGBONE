
import axiosInstance from './axiosInstance';

// Fetch customers with search and pagination
export const getCustomers = async (search = '', page = 1) => {
    const response = await axiosInstance.get('/auth/admin/users/', {
        params: {
            search,
            page,
            page_size: 10,
        },
    });

    return response.data;
};

// Block or unblock a customer
export const toggleCustomerStatus = async (userId, isActive) => {
    const response = await axiosInstance.patch(
        `/auth/admin/users/${userId}/status/`,
        {
            is_active: isActive,
        }
    );

    return response.data;
};
