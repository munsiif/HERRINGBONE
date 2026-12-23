import axiosInstance from './axiosInstance';

// ── Categories ────────────────────────────────────────────────────
export const getAdminCategories = async (search = '', page = 1) => {
    const res = await axiosInstance.get('/catalog/admin/categories/', {
        params: { search, page, page_size: 10 },
    });
    return res.data;
};

export const getAllCategoriesForSelect = async () => {
    const res = await axiosInstance.get('/catalog/admin/categories/', {
        params: { all: 'true' },
    });
    return res.data;
};

export const createCategory = async (payload) => {
    const isForm = payload instanceof FormData;
    const res = await axiosInstance.post('/catalog/admin/categories/', payload, {
        headers: isForm ? { 'Content-Type': 'multipart/form-data' } : undefined,
    });
    return res.data;
};

export const updateCategory = async (id, payload) => {
    const isForm = payload instanceof FormData;
    const res = await axiosInstance.put(`/catalog/admin/categories/${id}/`, payload, {
        headers: isForm ? { 'Content-Type': 'multipart/form-data' } : undefined,
    });
    return res.data;
};

export const deleteCategory = async (id) => {
    const res = await axiosInstance.delete(`/catalog/admin/categories/${id}/`);
    return res.data;
};

// ── Products ──────────────────────────────────────────────────────
export const getAdminProducts = async (paramsOrSearch = {}, pageArg = 1) => {
    const params =
        typeof paramsOrSearch === 'string'
            ? { search: paramsOrSearch, page: pageArg, page_size: 10 }
            : { page_size: 10, ...paramsOrSearch };
    const res = await axiosInstance.get('/catalog/admin/products/', { params });
    return res.data;
};

export const getAdminProductDetail = async (id) => {
    const res = await axiosInstance.get(`/catalog/admin/products/${id}/`);
    return res.data;
};

export const createProduct = async (payload) => {
    const res = await axiosInstance.post('/catalog/admin/products/', payload);
    return res.data;
};

export const updateProduct = async (id, payload) => {
    const res = await axiosInstance.patch(`/catalog/admin/products/${id}/`, payload);
    return res.data;
};

export const deleteProduct = async (id, permanent = false) => {
    const res = await axiosInstance.delete(`/catalog/admin/products/${id}/`, {
        params: permanent ? { permanent: 'true' } : undefined,
    });
    return res.data;
};

export const archiveProduct = async (id) => {
    const res = await axiosInstance.post(`/catalog/admin/products/${id}/archive/`);
    return res.data;
};

export const restoreProduct = async (id) => {
    const res = await axiosInstance.post(`/catalog/admin/products/${id}/restore/`);
    return res.data;
};

export const bulkProductAction = async (action, productIds, payload = {}) => {
    const res = await axiosInstance.post('/catalog/admin/products/bulk/', {
        action,
        product_ids: productIds,
        payload,
    });
    return res.data;
};

// ── Product Variants ──────────────────────────────────────────────
export const addProductVariant = async (productId, payload) => {
    const res = await axiosInstance.post(`/catalog/admin/products/${productId}/variants/`, payload);
    return res.data;
};

export const updateProductVariant = async (productId, variantId, payload) => {
    const res = await axiosInstance.patch(
        `/catalog/admin/products/${productId}/variants/${variantId}/`,
        payload
    );
    return res.data;
};

export const deleteProductVariant = async (productId, variantId) => {
    const res = await axiosInstance.delete(
        `/catalog/admin/products/${productId}/variants/${variantId}/`
    );
    return res.data;
};

// ── Product Images ────────────────────────────────────────────────
export const uploadProductImages = async (productId, files) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('images', file));
    const res = await axiosInstance.post(
        `/catalog/admin/products/${productId}/images/`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return res.data;
};

export const reorderProductImages = async (productId, imageIds) => {
    const res = await axiosInstance.patch(
        `/catalog/admin/products/${productId}/images/reorder/`,
        { image_ids: imageIds }
    );
    return res.data;
};

export const setPrimaryProductImage = async (productId, imageId) => {
    const res = await axiosInstance.patch(
        `/catalog/admin/products/${productId}/images/${imageId}/`
    );
    return res.data;
};

export const deleteProductImage = async (productId, imageId) => {
    const res = await axiosInstance.delete(
        `/catalog/admin/products/${productId}/images/${imageId}/`
    );
    return res.data;
};
