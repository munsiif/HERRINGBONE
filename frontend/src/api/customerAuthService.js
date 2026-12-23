import customerAxios from './customerAxios';

export const customerLogin = async (email, password) => {
    const response = await customerAxios.post('/auth/user/login/', {
        email,
        password,
    });
    return response.data;
};

export const requestLoginOtp = async (email) => {
    const response = await customerAxios.post('/auth/user/login/request-otp/', {
        email,
    });
    return response.data;
};

export const verifyLoginOtp = async (email, otp) => {
    const response = await customerAxios.post('/auth/user/login/verify-otp/', {
        email,
        otp,
    });
    return response.data;
};

export const customerRegister = async (payload) => {
    const response = await customerAxios.post('/auth/user/register/', payload);
    return response.data;
};

export const verifyOtp = async (email, otp, otpType = 'register') => {
    const response = await customerAxios.post('/auth/user/verify-otp/', {
        email,
        otp,
        otp_type: otpType,
    });
    return response.data;
};

export const resendOtp = async (email, otpType = 'register') => {
    const response = await customerAxios.post('/auth/user/resend-otp/', {
        email,
        otp_type: otpType,
    });
    return response.data;
};

export const forgotPassword = async (email) => {
    const response = await customerAxios.post('/auth/user/forgot-password/', {
        email,
    });
    return response.data;
};

export const resetPassword = async (payload) => {
    const response = await customerAxios.post('/auth/user/reset-password/', payload);
    return response.data;
};

export const getCustomerProfile = async () => {
    const response = await customerAxios.get('/auth/user/profile/');
    return response.data;
};

export const updateCustomerProfile = async (payload) => {
    const response = await customerAxios.put('/auth/user/profile/', payload);
    return response.data;
};

export const uploadProfileImage = async (file) => {
    const formData = new FormData();
    formData.append('profile_image', file);
    const response = await customerAxios.post('/auth/user/profile/image/', formData, {
        headers: {
            'Content-Type': 'multipart/form-data',
        },
    });
    return response.data;
};

export const deleteProfileImage = async () => {
    const response = await customerAxios.delete('/auth/user/profile/image/');
    return response.data;
};

export const changePassword = async (payload) => {
    const response = await customerAxios.post('/auth/user/change-password/', payload);
    return response.data;
};

export const requestEmailChange = async (newEmail) => {
    const response = await customerAxios.post('/auth/user/change-email/request/', {
        new_email: newEmail,
    });
    return response.data;
};

export const verifyEmailChange = async (newEmail, otp) => {
    const response = await customerAxios.post('/auth/user/change-email/verify/', {
        new_email: newEmail,
        otp,
    });
    return response.data;
};

export const getAddresses = async () => {
    const response = await customerAxios.get('/auth/user/addresses/');
    return response.data;
};

export const createAddress = async (payload) => {
    const response = await customerAxios.post('/auth/user/addresses/', payload);
    return response.data;
};

export const updateAddress = async (addressId, payload) => {
    const response = await customerAxios.put(`/auth/user/addresses/${addressId}/`, payload);
    return response.data;
};

export const deleteAddress = async (addressId) => {
    const response = await customerAxios.delete(`/auth/user/addresses/${addressId}/`);
    return response.data;
};

export const setDefaultAddress = async (addressId) => {
    const response = await customerAxios.patch(`/auth/user/addresses/${addressId}/default/`);
    return response.data;
};

// google login

export const googleLogin = async (credential) => {
    const response = await customerAxios.post('/auth/user/google-login/', {
        credential,
    });
    return response.data;
};
