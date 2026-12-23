import customerAxios from './customerAxios';

export const fetchCheckoutPreview = async (couponCode = '') => {
    const res = await customerAxios.post('/catalog/checkout/preview/', {
        coupon_code: couponCode,
    });
    return res.data;
};

export const placeOrder = async ({ addressId, paymentMethod, couponCode = '' }) => {
    const res = await customerAxios.post('/catalog/checkout/', {
        address_id: addressId,
        payment_method: paymentMethod,
        coupon_code: couponCode,
    });
    return res.data;
};

export const verifyRazorpayPayment = async (payload) => {
    const res = await customerAxios.post('/catalog/checkout/verify-payment/', payload);
    return res.data;
};

export const recordPaymentFailure = async (orderId) => {
    const res = await customerAxios.post('/catalog/checkout/payment-failed/', {
        order_id: orderId,
    });
    return res.data;
};

export const retryOrderPayment = async (orderId) => {
    const res = await customerAxios.post(`/catalog/orders/${orderId}/retry-payment/`);
    return res.data;
};

export const fetchOrderDetail = async (orderId) => {
    const res = await customerAxios.get(`/catalog/orders/${orderId}/`);
    return res.data;
};

export const loadRazorpayScript = () => {
    return new Promise((resolve) => {
        if (window.Razorpay) {
            resolve(true);
            return;
        }
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
    });
};

export const fetchOrders = async ({ search = '', status = 'all' } = {}) => {
    const params = {};
    if (search.trim()) params.search = search.trim();
    if (status && status !== 'all') params.status = status;
    const res = await customerAxios.get('/catalog/orders/', { params });
    return res.data;
};

export const cancelOrder = async (orderId, reason = '') => {
    const res = await customerAxios.post(`/catalog/orders/${orderId}/cancel/`, {
        reason,
    });
    return res.data;
};

export const requestOrderReturn = async (orderId, reason) => {
    const res = await customerAxios.post(`/catalog/orders/${orderId}/return/`, {
        reason,
    });
    return res.data;
};

export const downloadOrderInvoice = async (orderId, orderNumber = '') => {
    const res = await customerAxios.get(`/catalog/orders/${orderId}/invoice/`, {
        responseType: 'blob',
    });
    const blob = new Blob([res.data], { type: 'application/pdf' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Herringbone-Invoice-${orderNumber || orderId}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
};