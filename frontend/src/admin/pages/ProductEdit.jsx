import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { getAdminProductDetail, updateProduct } from '../../api/productService';
import ProductForm from '../components/ProductForm';
import './AdminOrders.css';

function ProductEdit() {
    const { productId } = useParams();
    const navigate = useNavigate();
    const [product, setProduct] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        setLoading(true);
        getAdminProductDetail(productId)
            .then(setProduct)
            .catch((err) => setError(err.response?.data?.error || 'Failed to load product.'))
            .finally(() => setLoading(false));
    }, [productId]);

    const handleUpdate = async (payload) => {
        const res = await updateProduct(productId, payload);
        navigate(`/admin/products/${productId}`);
        return res.product;
    };

    if (loading) {
        return (
            <div className="admin-ops-page">
                <div className="admin-ops-state">Loading product...</div>
            </div>
        );
    }

    if (error || !product) {
        return (
            <div className="admin-ops-page">
                <div className="admin-ops-alert">{error || 'Product not found.'}</div>
                <Link to="/admin/products" className="admin-ops-btn admin-ops-btn-outline">
                    <ArrowLeft size={14} /> Back to Products
                </Link>
            </div>
        );
    }

    return (
        <div className="admin-ops-page">
            <div className="admin-ops-header">
                <div>
                    <Link
                        to={`/admin/products/${productId}`}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontSize: '11px',
                            letterSpacing: '1.2px',
                            textTransform: 'uppercase',
                            color: '#6b7280',
                            textDecoration: 'none',
                            marginBottom: '8px',
                        }}
                    >
                        <ArrowLeft size={13} /> Back to Product Dossier
                    </Link>
                    <h1>Edit: {product.name}</h1>
                    <p>Product ID #{product.id} · Slug: {product.slug}</p>
                </div>
            </div>

            <ProductForm
                initialProduct={product}
                onSubmitProduct={handleUpdate}
                submitLabel="Save Changes"
                onCancel={() => navigate(`/admin/products/${productId}`)}
            />
        </div>
    );
}

export default ProductEdit;
