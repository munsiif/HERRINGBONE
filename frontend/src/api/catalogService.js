import customerAxios from './customerAxios';

export const getStoreCategories = async () => {
    const res = await customerAxios.get('/catalog/categories/');
    return res.data;
};

export const getStoreProducts = async (params = {}) => {
    const cleanParams = Object.fromEntries(
        Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
    );
    const res = await customerAxios.get('/catalog/products/', { params: cleanParams });
    return res.data;
};

export const getStoreProductDetail = async (slug) => {
    const res = await customerAxios.get(`/catalog/products/${slug}/`);
    return res.data;
};