import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { createProduct, uploadProductImages } from '../../api/productService';
import ProductForm from '../components/ProductForm';
import './AdminOrders.css';

function ProductCreate() {
    const navigate = useNavigate();

    const handleCreate = async (payload, queuedImages) => {
        const res = await createProduct(payload);
        const productId = res.product?.id;
        if (queuedImages?.length > 0 && productId) {
            await uploadProductImages(productId, queuedImages);
        }
        navigate(`/admin/products/${productId}`);
        return res.product;
    };

    return (
        <div className="admin-ops-page">
            <div className="admin-ops-header">
                <div>
                    <Link
                        to="/admin/products"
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
                        <ArrowLeft size={13} /> Back to Products
                    </Link>
                    <h1>Create New Product</h1>
                    <p>Configure garment details, pricing, independent size/color SKUs, attributes, and imagery.</p>
                </div>
            </div>

            <ProductForm
                onSubmitProduct={handleCreate}
                submitLabel="Create Product"
                onCancel={() => navigate('/admin/products')}
            />
        </div>
    );
}

export default ProductCreate;
