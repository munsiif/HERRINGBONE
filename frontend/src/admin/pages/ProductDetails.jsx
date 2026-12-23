import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit3, Archive, RotateCcw, Eye, EyeOff, Warehouse } from 'lucide-react';
import {
    getAdminProductDetail,
    updateProduct,
    archiveProduct,
    restoreProduct,
} from '../../api/productService';
import './AdminOrders.css';

function ProductDetails() {
    const { productId } = useParams();
    const navigate = useNavigate();
    const [product, setProduct] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [busy, setBusy] = useState(false);

    const loadProduct = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const data = await getAdminProductDetail(productId);
            setProduct(data);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load product.');
        } finally {
            setLoading(false);
        }
    }, [productId]);

    useEffect(() => {
        loadProduct();
    }, [loadProduct]);

    const handleTogglePublish = async () => {
        if (!product) return;
        setBusy(true);
        setError('');
        setSuccessMsg('');
        try {
            const res = await updateProduct(product.id, { is_published: !product.is_published });
            setProduct(res.product);
            setSuccessMsg(
                res.product.is_published ? 'Product published to storefront.' : 'Product moved to draft.'
            );
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to update publication status.');
        } finally {
            setBusy(false);
        }
    };

    const handleArchiveRestore = async () => {
        if (!product) return;
        const msg = product.is_deleted
            ? `Restore "${product.name}"?`
            : `Archive "${product.name}"? It will be hidden from the storefront without affecting historical orders or inventory.`;
        if (!window.confirm(msg)) return;

        setBusy(true);
        setError('');
        setSuccessMsg('');
        try {
            const res = product.is_deleted
                ? await restoreProduct(product.id)
                : await archiveProduct(product.id);
            setProduct(res.product);
            setSuccessMsg(res.message);
        } catch (err) {
            setError(err.response?.data?.error || 'Lifecycle operation failed.');
        } finally {
            setBusy(false);
        }
    };

    if (loading) {
        return (
            <div className="admin-ops-page">
                <div className="admin-ops-state">Loading product dossier...</div>
            </div>
        );
    }

    if (!product) {
        return (
            <div className="admin-ops-page">
                <div className="admin-ops-alert">{error || 'Product not found.'}</div>
                <Link to="/admin/products" className="admin-ops-btn admin-ops-btn-outline">
                    <ArrowLeft size={14} /> Back to Products
                </Link>
            </div>
        );
    }

    const attrEntries = Object.entries(product.attributes || {}).filter(([, v]) => Boolean(v));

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
                    <h1>{product.name}</h1>
                    <p>
                        ID #{product.id} · {product.category_name} · Slug: <code>{product.slug}</code>
                    </p>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {!product.is_deleted && (
                        <>
                            <button
                                type="button"
                                className="admin-ops-btn admin-ops-btn-outline"
                                disabled={busy}
                                onClick={handleTogglePublish}
                            >
                                {product.is_published ? <EyeOff size={14} /> : <Eye size={14} />}
                                <span>{product.is_published ? 'Unpublish' : 'Publish'}</span>
                            </button>
                            <button
                                type="button"
                                className="admin-ops-btn"
                                onClick={() => navigate(`/admin/products/${product.id}/edit`)}
                            >
                                <Edit3 size={14} /> Edit Product
                            </button>
                        </>
                    )}
                    <button
                        type="button"
                        className={`admin-ops-btn ${product.is_deleted ? '' : 'admin-ops-btn-danger'}`}
                        disabled={busy}
                        onClick={handleArchiveRestore}
                    >
                        {product.is_deleted ? <RotateCcw size={14} /> : <Archive size={14} />}
                        <span>{product.is_deleted ? 'Restore' : 'Archive'}</span>
                    </button>
                </div>
            </div>

            {successMsg && <div className="admin-ops-success">{successMsg}</div>}
            {error && <div className="admin-ops-alert">{error}</div>}

            <div className="admin-od-grid">
                <div>
                    {/* Gallery */}
                    <div className="admin-od-panel">
                        <h2>Product Imagery ({product.images?.length || 0})</h2>
                        {product.images?.length === 0 ? (
                            <p style={{ fontSize: '13px', color: '#6b7280' }}>No images uploaded.</p>
                        ) : (
                            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                                {product.images.map((img) => (
                                    <div
                                        key={img.id}
                                        style={{
                                            border: img.is_primary ? '2px solid #142B49' : '1px solid #e9e3d9',
                                            padding: '4px',
                                            width: '120px',
                                        }}
                                    >
                                        <img
                                            src={img.image_url}
                                            alt={product.name}
                                            style={{ width: '100%', height: '140px', objectFit: 'cover' }}
                                        />
                                        {img.is_primary && (
                                            <span
                                                style={{
                                                    display: 'block',
                                                    textAlign: 'center',
                                                    fontSize: '10px',
                                                    letterSpacing: '1px',
                                                    marginTop: '4px',
                                                    fontWeight: 600,
                                                }}
                                            >
                                                PRIMARY
                                            </span>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Variants */}
                    <div className="admin-od-panel">
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                marginBottom: '12px',
                            }}
                        >
                            <h2 style={{ margin: 0, border: 'none', padding: 0 }}>
                                Variants &amp; Stock ({product.variants?.length || 0})
                            </h2>
                            <Link to="/admin/inventory" className="admin-ops-btn admin-ops-btn-outline">
                                <Warehouse size={13} /> Adjust in Inventory
                            </Link>
                        </div>
                        <table className="admin-ops-table">
                            <thead>
                                <tr>
                                    <th>SKU</th>
                                    <th>Size</th>
                                    <th>Color</th>
                                    <th>Available</th>
                                    <th>Reserved</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {product.variants?.map((v) => (
                                    <tr key={v.id}>
                                        <td>
                                            <code>{v.sku}</code>
                                        </td>
                                        <td>{v.size || '—'}</td>
                                        <td>{v.color || '—'}</td>
                                        <td>
                                            <strong>{v.stock_quantity}</strong>
                                        </td>
                                        <td>{v.reserved_quantity}</td>
                                        <td>
                                            <span className={`hb-badge hb-badge-${v.stock_status}`}>
                                                {v.stock_status.replace(/_/g, ' ')}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Description & Attributes */}
                    <div className="admin-od-panel">
                        <h2>Editorial Details</h2>
                        {product.short_description && (
                            <p style={{ fontSize: '13.5px', fontWeight: 500, marginBottom: '10px' }}>
                                {product.short_description}
                            </p>
                        )}
                        <p style={{ fontSize: '13px', lineHeight: 1.7, color: '#374151', whiteSpace: 'pre-line' }}>
                            {product.description}
                        </p>

                        {attrEntries.length > 0 && (
                            <div className="admin-od-kv" style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid #f0ebe1' }}>
                                {attrEntries.map(([k, v]) => (
                                    <div key={k} style={{ display: 'contents' }}>
                                        <span>{k.replace(/_/g, ' ')}</span>
                                        <div>{v}</div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                <div>
                    <div className="admin-od-panel">
                        <h2>Status &amp; Pricing</h2>
                        <div className="admin-od-kv">
                            <span>Lifecycle</span>
                            <div>
                                <span
                                    className={`hb-badge ${
                                        product.is_deleted
                                            ? 'hb-badge-cancelled'
                                            : product.is_published
                                            ? 'hb-badge-delivered'
                                            : 'hb-badge-pending'
                                    }`}
                                >
                                    {product.is_deleted
                                        ? 'Archived'
                                        : product.is_published
                                        ? 'Published'
                                        : 'Draft'}
                                </span>
                            </div>
                            <span>Regular Price</span>
                            <div>₹{Number(product.price).toLocaleString('en-IN')}</div>
                            <span>Discount Price</span>
                            <div>
                                {product.discount_price
                                    ? `₹${Number(product.discount_price).toLocaleString('en-IN')} (${product.discount_percent}% OFF)`
                                    : '—'}
                            </div>
                            <span>Total Stock</span>
                            <div>
                                <strong>{product.stock}</strong>
                            </div>
                            <span>Tags</span>
                            <div>{product.tags || '—'}</div>
                            <span>Created</span>
                            <div>{new Date(product.created_at).toLocaleString('en-IN')}</div>
                            <span>Updated</span>
                            <div>{new Date(product.updated_at).toLocaleString('en-IN')}</div>
                        </div>
                    </div>

                    <div className="admin-od-panel">
                        <h2>SEO Metadata</h2>
                        <div className="admin-od-kv">
                            <span>SEO Title</span>
                            <div>{product.seo_title || '—'}</div>
                            <span>Meta Desc</span>
                            <div>{product.seo_description || '—'}</div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default ProductDetails;
