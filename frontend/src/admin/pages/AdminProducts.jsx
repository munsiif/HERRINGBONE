import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Search,
    Plus,
    Eye,
    Edit3,
    Archive,
    RotateCcw,
    Globe,
    EyeOff,
} from 'lucide-react';
import {
    getAdminProducts,
    getAllCategoriesForSelect,
    updateProduct,
    archiveProduct,
    restoreProduct,
    bulkProductAction,
} from '../../api/productService';
import './AdminOrders.css';

function AdminProducts() {
    const navigate = useNavigate();

    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    // Server-side query state
    const [search, setSearch] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('active');
    const [stockStatus, setStockStatus] = useState('all');
    const [discountedOnly, setDiscountedOnly] = useState(false);
    const [sortBy, setSortBy] = useState('newest');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [totalCount, setTotalCount] = useState(0);

    // Bulk selection state
    const [selectedIds, setSelectedIds] = useState([]);
    const [bulkAction, setBulkAction] = useState('');
    const [bulkCategory, setBulkCategory] = useState('');
    const [bulkDiscountPct, setBulkDiscountPct] = useState('');
    const [busy, setBusy] = useState(false);

    const loadProducts = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const params = {
                page,
                page_size: pageSize,
                status: statusFilter,
                sort: sortBy,
            };
            if (search.trim()) params.search = search.trim();
            if (categoryFilter !== 'all') params.category = categoryFilter;
            if (stockStatus !== 'all') params.stock_status = stockStatus;
            if (discountedOnly) params.discounted = 'true';

            const data = await getAdminProducts(params);
            setProducts(data.results || []);
            setTotalCount(data.count || 0);
            setSelectedIds([]);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load products.');
        } finally {
            setLoading(false);
        }
    }, [page, pageSize, search, categoryFilter, statusFilter, stockStatus, discountedOnly, sortBy]);

    useEffect(() => {
        loadProducts();
    }, [loadProducts]);

    useEffect(() => {
        getAllCategoriesForSelect().then(setCategories).catch(() => {});
    }, []);

    const toggleSelectAll = (checked) => {
        if (checked) {
            setSelectedIds(products.map((p) => p.id));
        } else {
            setSelectedIds([]);
        }
    };

    const toggleSelectOne = (id) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
        );
    };

    const handleTogglePublish = async (prod) => {
        setBusy(true);
        setError('');
        setSuccessMsg('');
        try {
            await updateProduct(prod.id, { is_published: !prod.is_published });
            setSuccessMsg(
                prod.is_published ? `"${prod.name}" moved to draft.` : `"${prod.name}" published.`
            );
            await loadProducts();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to update publication status.');
        } finally {
            setBusy(false);
        }
    };

    const handleArchiveRestore = async (prod) => {
        const msg = prod.is_deleted
            ? `Restore "${prod.name}"?`
            : `Archive "${prod.name}"? It will be hidden from the customer storefront.`;
        if (!window.confirm(msg)) return;

        setBusy(true);
        setError('');
        setSuccessMsg('');
        try {
            const res = prod.is_deleted ? await restoreProduct(prod.id) : await archiveProduct(prod.id);
            setSuccessMsg(res.message);
            await loadProducts();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to update archive state.');
        } finally {
            setBusy(false);
        }
    };

    const handleExecuteBulk = async () => {
        if (!bulkAction || selectedIds.length === 0) return;
        if (
            !window.confirm(
                `Apply "${bulkAction.replace('_', ' ')}" to ${selectedIds.length} selected product(s)?`
            )
        ) {
            return;
        }

        setBusy(true);
        setError('');
        setSuccessMsg('');
        try {
            const payload = {};
            if (bulkAction === 'assign_category') payload.category_id = Number(bulkCategory);
            if (bulkAction === 'apply_discount') payload.discount_percent = bulkDiscountPct;

            const res = await bulkProductAction(bulkAction, selectedIds, payload);
            setSuccessMsg(res.message);
            if (res.failed?.length > 0) {
                setError(res.failed.map((f) => `#${f.id}: ${f.error}`).join(' | '));
            }
            setBulkAction('');
            await loadProducts();
        } catch (err) {
            setError(err.response?.data?.error || 'Bulk operation failed.');
        } finally {
            setBusy(false);
        }
    };

    const formatDate = (iso) =>
        iso
            ? new Date(iso).toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
              })
            : '—';

    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

    return (
        <div className="admin-ops-page">
            <div className="admin-ops-header">
                <div>
                    <h1>Product Management</h1>
                    <p>Manage luxury menswear catalog, variants, imagery, pricing, and publication lifecycle.</p>
                </div>
                <Link to="/admin/products/new" className="admin-ops-btn">
                    <Plus size={15} /> Create Product
                </Link>
            </div>

            {successMsg && <div className="admin-ops-success">{successMsg}</div>}
            {error && <div className="admin-ops-alert">{error}</div>}

            {/* Search, Filter & Sort Toolbar */}
            <div className="admin-ops-toolbar">
                <div className="admin-ops-search">
                    <Search size={15} />
                    <input
                        type="text"
                        placeholder="Search by Name, Product ID, SKU, or Category..."
                        value={search}
                        onChange={(e) => {
                            setPage(1);
                            setSearch(e.target.value);
                        }}
                    />
                </div>

                <select
                    className="admin-ops-select"
                    value={categoryFilter}
                    onChange={(e) => {
                        setPage(1);
                        setCategoryFilter(e.target.value);
                    }}
                >
                    <option value="all">All Categories</option>
                    {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                            {cat.name}
                        </option>
                    ))}
                </select>

                <select
                    className="admin-ops-select"
                    value={statusFilter}
                    onChange={(e) => {
                        setPage(1);
                        setStatusFilter(e.target.value);
                    }}
                >
                    <option value="active">Active (Published &amp; Draft)</option>
                    <option value="published">Published Only</option>
                    <option value="draft">Draft / Unpublished</option>
                    <option value="archived">Archived</option>
                    <option value="all">All Products</option>
                </select>

                <select
                    className="admin-ops-select"
                    value={stockStatus}
                    onChange={(e) => {
                        setPage(1);
                        setStockStatus(e.target.value);
                    }}
                >
                    <option value="all">All Stock Levels</option>
                    <option value="in_stock">In Stock</option>
                    <option value="low_stock">Low Stock</option>
                    <option value="out_of_stock">Out of Stock</option>
                </select>

                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px' }}>
                    <input
                        type="checkbox"
                        checked={discountedOnly}
                        onChange={(e) => {
                            setPage(1);
                            setDiscountedOnly(e.target.checked);
                        }}
                    />
                    Discounted
                </label>

                <select
                    className="admin-ops-select"
                    value={sortBy}
                    onChange={(e) => {
                        setPage(1);
                        setSortBy(e.target.value);
                    }}
                >
                    <option value="newest">Newest First</option>
                    <option value="oldest">Oldest First</option>
                    <option value="name_asc">Name A–Z</option>
                    <option value="name_desc">Name Z–A</option>
                    <option value="price_desc">Highest Price</option>
                    <option value="price_asc">Lowest Price</option>
                    <option value="stock_desc">Highest Stock</option>
                    <option value="stock_asc">Lowest Stock</option>
                </select>

                <select
                    className="admin-ops-select"
                    value={pageSize}
                    onChange={(e) => {
                        setPage(1);
                        setPageSize(Number(e.target.value));
                    }}
                >
                    <option value={10}>10 / page</option>
                    <option value={20}>20 / page</option>
                    <option value={50}>50 / page</option>
                </select>
            </div>

            {/* Bulk Action Bar */}
            {selectedIds.length > 0 && (
                <div className="admin-ops-toolbar" style={{ background: '#FAF6EE' }}>
                    <strong>{selectedIds.length} selected</strong>
                    <select
                        className="admin-ops-select"
                        value={bulkAction}
                        onChange={(e) => setBulkAction(e.target.value)}
                    >
                        <option value="">Choose Bulk Action...</option>
                        <option value="publish">Bulk Publish</option>
                        <option value="unpublish">Bulk Unpublish</option>
                        <option value="archive">Bulk Archive</option>
                        <option value="restore">Bulk Restore</option>
                        <option value="assign_category">Bulk Assign Category</option>
                        <option value="apply_discount">Bulk Discount (%)</option>
                    </select>

                    {bulkAction === 'assign_category' && (
                        <select
                            className="admin-ops-select"
                            value={bulkCategory}
                            onChange={(e) => setBulkCategory(e.target.value)}
                        >
                            <option value="">Target Category...</option>
                            {categories.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name}
                                </option>
                            ))}
                        </select>
                    )}

                    {bulkAction === 'apply_discount' && (
                        <input
                            type="number"
                            min="0"
                            max="99"
                            placeholder="Discount % (0 clears)"
                            className="admin-ops-select"
                            style={{ width: '160px' }}
                            value={bulkDiscountPct}
                            onChange={(e) => setBulkDiscountPct(e.target.value)}
                        />
                    )}

                    <button
                        type="button"
                        className="admin-ops-btn"
                        disabled={!bulkAction || busy}
                        onClick={handleExecuteBulk}
                    >
                        Apply
                    </button>
                </div>
            )}

            {/* Table */}
            <div className="admin-ops-card">
                {loading ? (
                    <div className="admin-ops-state">Loading products...</div>
                ) : products.length === 0 ? (
                    <div className="admin-ops-state">No products match your search or filters.</div>
                ) : (
                    <table className="admin-ops-table">
                        <thead>
                            <tr>
                                <th>
                                    <input
                                        type="checkbox"
                                        checked={
                                            products.length > 0 &&
                                            selectedIds.length === products.length
                                        }
                                        onChange={(e) => toggleSelectAll(e.target.checked)}
                                    />
                                </th>
                                <th>Product</th>
                                <th>SKUs / Variants</th>
                                <th>Category</th>
                                <th>Pricing</th>
                                <th>Stock</th>
                                <th>Status</th>
                                <th>Dates</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {products.map((prod) => {
                                const thumb =
                                    prod.images?.find((i) => i.is_primary)?.image_url ||
                                    prod.images?.[0]?.image_url;
                                const primarySku = prod.variants?.[0]?.sku;

                                return (
                                    <tr key={prod.id}>
                                        <td>
                                            <input
                                                type="checkbox"
                                                checked={selectedIds.includes(prod.id)}
                                                onChange={() => toggleSelectOne(prod.id)}
                                            />
                                        </td>
                                        <td>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                {thumb ? (
                                                    <img
                                                        src={thumb}
                                                        alt={prod.name}
                                                        style={{
                                                            width: '40px',
                                                            height: '50px',
                                                            objectFit: 'cover',
                                                            border: '1px solid #e9e3d9',
                                                        }}
                                                    />
                                                ) : (
                                                    <div
                                                        style={{
                                                            width: '40px',
                                                            height: '50px',
                                                            background: '#FAF6EE',
                                                            border: '1px solid #e9e3d9',
                                                        }}
                                                    />
                                                )}
                                                <div>
                                                    <strong>{prod.name}</strong>
                                                    <span className="admin-ops-muted">ID #{prod.id}</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td>
                                            <code>{primarySku || '—'}</code>
                                            <span className="admin-ops-muted">
                                                {prod.variant_count || prod.variants?.length || 0} variant(s)
                                            </span>
                                        </td>
                                        <td>{prod.category_name}</td>
                                        <td>
                                            <strong>₹{Number(prod.price).toLocaleString('en-IN')}</strong>
                                            {prod.discount_price && (
                                                <span className="admin-ops-muted" style={{ color: '#065F46' }}>
                                                    Sale: ₹{Number(prod.discount_price).toLocaleString('en-IN')} (
                                                    {prod.discount_percent}% off)
                                                </span>
                                            )}
                                        </td>
                                        <td>
                                            <strong>{prod.stock}</strong>
                                            <span className="admin-ops-muted">
                                                {prod.stock === 0 ? 'Out of stock' : 'Available'}
                                            </span>
                                        </td>
                                        <td>
                                            <span
                                                className={`hb-badge ${
                                                    prod.is_deleted
                                                        ? 'hb-badge-cancelled'
                                                        : prod.is_published
                                                        ? 'hb-badge-delivered'
                                                        : 'hb-badge-pending'
                                                }`}
                                            >
                                                {prod.is_deleted
                                                    ? 'Archived'
                                                    : prod.is_published
                                                    ? 'Published'
                                                    : 'Draft'}
                                            </span>
                                        </td>
                                        <td>
                                            <span>{formatDate(prod.created_at)}</span>
                                            <span className="admin-ops-muted">
                                                Upd: {formatDate(prod.updated_at)}
                                            </span>
                                        </td>
                                        <td>
                                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                                <button
                                                    type="button"
                                                    className="admin-ops-btn admin-ops-btn-outline"
                                                    title="View Dossier"
                                                    onClick={() => navigate(`/admin/products/${prod.id}`)}
                                                >
                                                    <Eye size={13} />
                                                </button>
                                                {!prod.is_deleted && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className="admin-ops-btn admin-ops-btn-outline"
                                                            title="Edit Product"
                                                            onClick={() =>
                                                                navigate(`/admin/products/${prod.id}/edit`)
                                                            }
                                                        >
                                                            <Edit3 size={13} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="admin-ops-btn admin-ops-btn-outline"
                                                            title={
                                                                prod.is_published
                                                                    ? 'Unpublish'
                                                                    : 'Publish'
                                                            }
                                                            disabled={busy}
                                                            onClick={() => handleTogglePublish(prod)}
                                                        >
                                                            {prod.is_published ? (
                                                                <EyeOff size={13} />
                                                            ) : (
                                                                <Globe size={13} />
                                                            )}
                                                        </button>
                                                    </>
                                                )}
                                                <button
                                                    type="button"
                                                    className={`admin-ops-btn ${
                                                        prod.is_deleted
                                                            ? 'admin-ops-btn-outline'
                                                            : 'admin-ops-btn-danger'
                                                    }`}
                                                    title={prod.is_deleted ? 'Restore' : 'Archive'}
                                                    disabled={busy}
                                                    onClick={() => handleArchiveRestore(prod)}
                                                >
                                                    {prod.is_deleted ? (
                                                        <RotateCcw size={13} />
                                                    ) : (
                                                        <Archive size={13} />
                                                    )}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}

                {totalCount > 0 && (
                    <div className="admin-ops-pagination">
                        <span>
                            Page {page} of {totalPages} ({totalCount} products)
                        </span>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                                type="button"
                                className="admin-ops-btn admin-ops-btn-outline"
                                disabled={page <= 1}
                                onClick={() => setPage((p) => p - 1)}
                            >
                                Previous
                            </button>
                            <button
                                type="button"
                                className="admin-ops-btn admin-ops-btn-outline"
                                disabled={page >= totalPages}
                                onClick={() => setPage((p) => p + 1)}
                            >
                                Next
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

export default AdminProducts;
