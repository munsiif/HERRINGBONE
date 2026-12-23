import { useEffect, useState, useCallback } from 'react';
import { Search, Plus, SlidersHorizontal, History, Edit3 } from 'lucide-react';
import {
    getAdminInventory,
    createInventoryVariant,
    updateInventoryVariant,
    adjustInventoryStock,
    getInventoryHistory,
} from '../../api/adminInventoryService';
import { getAdminProducts } from '../../api/productService';
import './AdminOrders.css';

function AdminInventory() {
    const [variants, setVariants] = useState([]);
    const [summary, setSummary] = useState({
        total_skus: 0,
        low_stock_count: 0,
        out_of_stock_count: 0,
        reserved_units: 0,
        needs_allocation_count: 0,
    });
    const [count, setCount] = useState(0);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    const [search, setSearch] = useState('');
    const [stockStatus, setStockStatus] = useState('all');

    // Adjust Stock Modal
    const [adjustVariant, setAdjustVariant] = useState(null);
    const [adjustQty, setAdjustQty] = useState('');
    const [adjustReason, setAdjustReason] = useState('');
    const [busy, setBusy] = useState(false);

    // Edit Variant Modal
    const [editVariant, setEditVariant] = useState(null);
    const [editForm, setEditForm] = useState({
        sku: '',
        size: '',
        color: '',
        low_stock_threshold: 5,
        is_active: true,
    });

    // Add Variant Modal
    const [showAddModal, setShowAddModal] = useState(false);
    const [productOptions, setProductOptions] = useState([]);
    const [addForm, setAddForm] = useState({
        product: '',
        size: '',
        color: '',
        sku: '',
        stock_quantity: 0,
        low_stock_threshold: 5,
    });

    // History Modal
    const [historyVariant, setHistoryVariant] = useState(null);
    const [historyRows, setHistoryRows] = useState([]);
    const [historyLoading, setHistoryLoading] = useState(false);

    const loadInventory = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const params = { page };
            if (search.trim()) params.search = search.trim();
            if (stockStatus !== 'all') params.stock_status = stockStatus;

            const data = await getAdminInventory(params);
            setVariants(data.results || []);
            setCount(data.count || 0);
            if (data.summary) setSummary(data.summary);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load inventory.');
        } finally {
            setLoading(false);
        }
    }, [page, search, stockStatus]);

    useEffect(() => {
        loadInventory();
    }, [loadInventory]);

    const openAdjustModal = (v) => {
        setAdjustVariant(v);
        setAdjustQty(String(v.stock_quantity));
        setAdjustReason('');
        setError('');
    };

    const handleAdjustSubmit = async (e) => {
        e.preventDefault();
        if (!adjustVariant) return;
        setBusy(true);
        setError('');
        setSuccessMsg('');
        try {
            const res = await adjustInventoryStock(adjustVariant.id, {
                new_quantity: Number(adjustQty),
                reason: adjustReason,
            });
            setAdjustVariant(null);
            setSuccessMsg(res.message);
            await loadInventory();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to adjust stock.');
        } finally {
            setBusy(false);
        }
    };

    const openEditModal = (v) => {
        setEditVariant(v);
        setEditForm({
            sku: v.sku,
            size: v.size || '',
            color: v.color || '',
            low_stock_threshold: v.low_stock_threshold,
            is_active: v.is_active,
        });
    };

    const handleEditSubmit = async (e) => {
        e.preventDefault();
        if (!editVariant) return;
        setBusy(true);
        setError('');
        setSuccessMsg('');
        try {
            const res = await updateInventoryVariant(editVariant.id, editForm);
            setEditVariant(null);
            setSuccessMsg(res.message);
            await loadInventory();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to update variant.');
        } finally {
            setBusy(false);
        }
    };

    const openAddModal = async () => {
        setShowAddModal(true);
        try {
            const data = await getAdminProducts('', 1);
            setProductOptions(data.results || []);
        } catch {
            setProductOptions([]);
        }
    };

    const handleAddSubmit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        setSuccessMsg('');
        try {
            const res = await createInventoryVariant(addForm);
            setShowAddModal(false);
            setAddForm({
                product: '',
                size: '',
                color: '',
                sku: '',
                stock_quantity: 0,
                low_stock_threshold: 5,
            });
            setSuccessMsg(res.message);
            await loadInventory();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to create variant.');
        } finally {
            setBusy(false);
        }
    };

    const openHistoryModal = async (v) => {
        setHistoryVariant(v);
        setHistoryLoading(true);
        try {
            const data = await getInventoryHistory(v.id, 1);
            setHistoryRows(data.results || []);
        } catch {
            setHistoryRows([]);
        } finally {
            setHistoryLoading(false);
        }
    };

    const totalPages = Math.max(1, Math.ceil(count / 10));

    return (
        <div className="admin-ops-page">
            <div className="admin-ops-header">
                <div>
                    <h1>Inventory Management</h1>
                    <p>Track variant-level SKUs, stock reservations, low-stock thresholds, and audit movements.</p>
                </div>
                <button type="button" className="admin-ops-btn" onClick={openAddModal}>
                    <Plus size={14} /> Add Variant SKU
                </button>
            </div>

            {/* Summary KPIs */}
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: '16px',
                    marginBottom: '22px',
                }}
            >
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">TOTAL SKUS</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '24px' }}>
                        {summary.total_skus}
                    </h2>
                </div>
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">LOW STOCK</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '24px', color: '#92400E' }}>
                        {summary.low_stock_count}
                    </h2>
                </div>
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">OUT OF STOCK</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '24px', color: '#991B1B' }}>
                        {summary.out_of_stock_count}
                    </h2>
                </div>
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">RESERVED (PENDING PAY)</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '24px' }}>
                        {summary.reserved_units}
                    </h2>
                </div>
            </div>

            {summary.needs_allocation_count > 0 && (
                <div className="admin-ops-alert">
                    {summary.needs_allocation_count} variant(s) were created from multi-option legacy products and
                    require manual stock allocation.
                </div>
            )}

            {successMsg && <div className="admin-ops-success">{successMsg}</div>}
            {error && <div className="admin-ops-alert">{error}</div>}

            <div className="admin-ops-toolbar">
                <div className="admin-ops-search">
                    <Search size={15} />
                    <input
                        type="text"
                        placeholder="Search by SKU, product name, size, or color..."
                        value={search}
                        onChange={(e) => {
                            setPage(1);
                            setSearch(e.target.value);
                        }}
                    />
                </div>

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
                    <option value="needs_allocation">Needs Allocation</option>
                </select>
            </div>

            <div className="admin-ops-card">
                {loading ? (
                    <div className="admin-ops-state">Loading inventory...</div>
                ) : variants.length === 0 ? (
                    <div className="admin-ops-state">No inventory variants found.</div>
                ) : (
                    <table className="admin-ops-table">
                        <thead>
                            <tr>
                                <th>Product</th>
                                <th>Size / Color</th>
                                <th>SKU</th>
                                <th>Available</th>
                                <th>Reserved</th>
                                <th>Threshold</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {variants.map((v) => (
                                <tr key={v.id}>
                                    <td>
                                        <strong>{v.product_name}</strong>
                                        <span className="admin-ops-muted">{v.category_name}</span>
                                    </td>
                                    <td>{[v.size, v.color].filter(Boolean).join(' / ') || 'Standard'}</td>
                                    <td>
                                        <code>{v.sku}</code>
                                    </td>
                                    <td>
                                        <strong>{v.stock_quantity}</strong>
                                    </td>
                                    <td>{v.reserved_quantity}</td>
                                    <td>{v.low_stock_threshold}</td>
                                    <td>
                                        <span className={`hb-badge hb-badge-${v.stock_status}`}>
                                            {v.stock_status.replace(/_/g, ' ')}
                                        </span>
                                        {!v.is_active && (
                                            <span className="admin-ops-muted">Inactive</span>
                                        )}
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                            <button
                                                type="button"
                                                className="admin-ops-btn admin-ops-btn-outline"
                                                onClick={() => openAdjustModal(v)}
                                            >
                                                <SlidersHorizontal size={12} /> Adjust
                                            </button>
                                            <button
                                                type="button"
                                                className="admin-ops-btn admin-ops-btn-outline"
                                                onClick={() => openEditModal(v)}
                                            >
                                                <Edit3 size={12} /> Edit
                                            </button>
                                            <button
                                                type="button"
                                                className="admin-ops-btn admin-ops-btn-outline"
                                                onClick={() => openHistoryModal(v)}
                                            >
                                                <History size={12} /> Log
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}

                {count > 0 && (
                    <div className="admin-ops-pagination">
                        <span>
                            Page {page} of {totalPages} ({count} variants)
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

            {/* Adjust Stock Modal */}
            {adjustVariant && (
                <div className="admin-ops-modal-backdrop">
                    <div className="admin-ops-modal">
                        <h3>Adjust Stock — {adjustVariant.sku}</h3>
                        <p style={{ fontSize: '12.5px', color: '#6b7280', marginBottom: '14px' }}>
                            {adjustVariant.product_name} (
                            {[adjustVariant.size, adjustVariant.color].filter(Boolean).join(' / ') || 'Standard'})
                        </p>
                        <form onSubmit={handleAdjustSubmit}>
                            <div className="admin-ops-field">
                                <label>New Available Quantity *</label>
                                <input
                                    type="number"
                                    min="0"
                                    required
                                    value={adjustQty}
                                    onChange={(e) => setAdjustQty(e.target.value)}
                                />
                            </div>
                            <div className="admin-ops-field">
                                <label>Adjustment Reason</label>
                                <input
                                    type="text"
                                    placeholder="e.g. New atelier batch received / physical count correction"
                                    value={adjustReason}
                                    onChange={(e) => setAdjustReason(e.target.value)}
                                />
                            </div>
                            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                                <button
                                    type="button"
                                    className="admin-ops-btn admin-ops-btn-outline"
                                    onClick={() => setAdjustVariant(null)}
                                >
                                    Cancel
                                </button>
                                <button type="submit" className="admin-ops-btn" disabled={busy}>
                                    Save Stock
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Edit Variant Modal */}
            {editVariant && (
                <div className="admin-ops-modal-backdrop">
                    <div className="admin-ops-modal">
                        <h3>Edit Variant — {editVariant.product_name}</h3>
                        <form onSubmit={handleEditSubmit}>
                            <div className="admin-ops-field">
                                <label>SKU *</label>
                                <input
                                    type="text"
                                    required
                                    value={editForm.sku}
                                    onChange={(e) => setEditForm({ ...editForm, sku: e.target.value })}
                                />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div className="admin-ops-field">
                                    <label>Size</label>
                                    <input
                                        type="text"
                                        value={editForm.size}
                                        onChange={(e) => setEditForm({ ...editForm, size: e.target.value })}
                                    />
                                </div>
                                <div className="admin-ops-field">
                                    <label>Color</label>
                                    <input
                                        type="text"
                                        value={editForm.color}
                                        onChange={(e) => setEditForm({ ...editForm, color: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div className="admin-ops-field">
                                <label>Low Stock Threshold</label>
                                <input
                                    type="number"
                                    min="0"
                                    value={editForm.low_stock_threshold}
                                    onChange={(e) =>
                                        setEditForm({ ...editForm, low_stock_threshold: Number(e.target.value) })
                                    }
                                />
                            </div>
                            <div className="admin-ops-field">
                                <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <input
                                        type="checkbox"
                                        style={{ width: 'auto' }}
                                        checked={editForm.is_active}
                                        onChange={(e) => setEditForm({ ...editForm, is_active: e.target.checked })}
                                    />
                                    Active Variant
                                </label>
                            </div>
                            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                                <button
                                    type="button"
                                    className="admin-ops-btn admin-ops-btn-outline"
                                    onClick={() => setEditVariant(null)}
                                >
                                    Cancel
                                </button>
                                <button type="submit" className="admin-ops-btn" disabled={busy}>
                                    Update Variant
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Add Variant Modal */}
            {showAddModal && (
                <div className="admin-ops-modal-backdrop">
                    <div className="admin-ops-modal">
                        <h3>Add Product Variant SKU</h3>
                        <form onSubmit={handleAddSubmit}>
                            <div className="admin-ops-field">
                                <label>Product *</label>
                                <select
                                    required
                                    value={addForm.product}
                                    onChange={(e) => setAddForm({ ...addForm, product: e.target.value })}
                                >
                                    <option value="">Select Product...</option>
                                    {productOptions.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="admin-ops-field">
                                <label>Unique SKU *</label>
                                <input
                                    type="text"
                                    required
                                    placeholder="e.g. HB-OXF-M-NVY"
                                    value={addForm.sku}
                                    onChange={(e) => setAddForm({ ...addForm, sku: e.target.value })}
                                />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div className="admin-ops-field">
                                    <label>Size</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. M"
                                        value={addForm.size}
                                        onChange={(e) => setAddForm({ ...addForm, size: e.target.value })}
                                    />
                                </div>
                                <div className="admin-ops-field">
                                    <label>Color</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Navy"
                                        value={addForm.color}
                                        onChange={(e) => setAddForm({ ...addForm, color: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div className="admin-ops-field">
                                    <label>Initial Stock</label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={addForm.stock_quantity}
                                        onChange={(e) =>
                                            setAddForm({ ...addForm, stock_quantity: Number(e.target.value) })
                                        }
                                    />
                                </div>
                                <div className="admin-ops-field">
                                    <label>Low Stock Threshold</label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={addForm.low_stock_threshold}
                                        onChange={(e) =>
                                            setAddForm({
                                                ...addForm,
                                                low_stock_threshold: Number(e.target.value),
                                            })
                                        }
                                    />
                                </div>
                            </div>
                            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                                <button
                                    type="button"
                                    className="admin-ops-btn admin-ops-btn-outline"
                                    onClick={() => setShowAddModal(false)}
                                >
                                    Cancel
                                </button>
                                <button type="submit" className="admin-ops-btn" disabled={busy}>
                                    Create Variant
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Stock Movement History Modal */}
            {historyVariant && (
                <div className="admin-ops-modal-backdrop">
                    <div className="admin-ops-modal" style={{ maxWidth: '680px' }}>
                        <h3>Stock Movement Log — {historyVariant.sku}</h3>
                        {historyLoading ? (
                            <p style={{ fontSize: '13px', color: '#6b7280' }}>Loading movements...</p>
                        ) : historyRows.length === 0 ? (
                            <p style={{ fontSize: '13px', color: '#6b7280' }}>No movements recorded yet.</p>
                        ) : (
                            <table className="admin-ops-table" style={{ marginBottom: '16px' }}>
                                <thead>
                                    <tr>
                                        <th>Operation</th>
                                        <th>Delta</th>
                                        <th>Before → After</th>
                                        <th>Reason / Order</th>
                                        <th>Date</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {historyRows.map((m) => (
                                        <tr key={m.id}>
                                            <td>{m.operation_label}</td>
                                            <td>
                                                <strong>
                                                    {m.quantity_delta >= 0
                                                        ? `+${m.quantity_delta}`
                                                        : m.quantity_delta}
                                                </strong>
                                            </td>
                                            <td>
                                                {m.stock_before} → {m.stock_after}
                                            </td>
                                            <td>
                                                {m.order_number ? `${m.order_number} · ` : ''}
                                                {m.reason || '—'}
                                            </td>
                                            <td>{new Date(m.created_at).toLocaleString('en-IN')}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                            <button
                                type="button"
                                className="admin-ops-btn admin-ops-btn-outline"
                                onClick={() => setHistoryVariant(null)}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AdminInventory;
