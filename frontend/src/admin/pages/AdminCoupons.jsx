import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Plus, Eye, Edit3, Power, Trash2, X } from 'lucide-react';
import {
    getAdminCoupons,
    toggleAdminCoupon,
    deleteAdminCoupon,
} from '../../api/adminCouponService';
import './AdminOrders.css';

function AdminCoupons() {
    const navigate = useNavigate();

    const [coupons, setCoupons] = useState([]);
    const [summary, setSummary] = useState({
        total_coupons: 0,
        active_coupons: 0,
        scheduled_coupons: 0,
        expired_coupons: 0,
        disabled_coupons: 0,
        total_redemptions: 0,
        total_discount_given: '0.00',
    });
    const [count, setCount] = useState(0);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [busy, setBusy] = useState(false);

    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [discountType, setDiscountType] = useState('all');
    const [expiryFilter, setExpiryFilter] = useState('all');
    const [sortBy, setSortBy] = useState('newest');

    const loadCoupons = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const params = { page, sort: sortBy };
            if (search.trim()) params.search = search.trim();
            if (statusFilter !== 'all') params.status = statusFilter;
            if (discountType !== 'all') params.discount_type = discountType;
            if (expiryFilter !== 'all') params.expiry = expiryFilter;

            const data = await getAdminCoupons(params);
            setCoupons(data.results || []);
            setCount(data.count || 0);
            if (data.summary) setSummary(data.summary);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load coupons.');
        } finally {
            setLoading(false);
        }
    }, [page, search, statusFilter, discountType, expiryFilter, sortBy]);

    useEffect(() => {
        loadCoupons();
    }, [loadCoupons]);

    const handleClearFilters = () => {
        setSearch('');
        setStatusFilter('all');
        setDiscountType('all');
        setExpiryFilter('all');
        setSortBy('newest');
        setPage(1);
    };

    const handleToggle = async (c) => {
        setBusy(true);
        setError('');
        setSuccessMsg('');
        try {
            const res = await toggleAdminCoupon(c.id);
            setSuccessMsg(res.message);
            await loadCoupons();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to toggle coupon.');
        } finally {
            setBusy(false);
        }
    };

    const handleDelete = async (c) => {
        if (
            !window.confirm(
                `Delete coupon "${c.code}"? Coupons with redemption history cannot be deleted and should be disabled instead.`
            )
        ) {
            return;
        }
        setBusy(true);
        setError('');
        setSuccessMsg('');
        try {
            const res = await deleteAdminCoupon(c.id);
            setSuccessMsg(res.message);
            await loadCoupons();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to delete coupon.');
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

    const statusBadgeClass = (st) => {
        if (st === 'active') return 'hb-badge-delivered';
        if (st === 'scheduled') return 'hb-badge-confirmed';
        if (st === 'disabled') return 'hb-badge-pending';
        return 'hb-badge-cancelled';
    };

    const totalPages = Math.max(1, Math.ceil(count / 10));

    return (
        <div className="admin-ops-page">
            <div className="admin-ops-header">
                <div>
                    <h1>Promotions &amp; Coupons</h1>
                    <p>Configure atelier privileges, eligibility rules, usage limits, and redemption analytics.</p>
                </div>
                <Link to="/admin/coupons/new" className="admin-ops-btn">
                    <Plus size={15} /> Create Coupon
                </Link>
            </div>

            {/* Dashboard Statistics */}
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                    gap: '14px',
                    marginBottom: '22px',
                }}
            >
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">TOTAL COUPONS</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '22px' }}>
                        {summary.total_coupons}
                    </h2>
                </div>
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">ACTIVE</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '22px', color: '#065F46' }}>
                        {summary.active_coupons}
                    </h2>
                </div>
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">SCHEDULED</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '22px' }}>
                        {summary.scheduled_coupons}
                    </h2>
                </div>
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">EXPIRED</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '22px', color: '#991B1B' }}>
                        {summary.expired_coupons}
                    </h2>
                </div>
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">DISABLED</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '22px' }}>
                        {summary.disabled_coupons}
                    </h2>
                </div>
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">REDEMPTIONS</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '22px' }}>
                        {summary.total_redemptions}
                    </h2>
                </div>
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">DISCOUNT GIVEN</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '22px' }}>
                        ₹{Number(summary.total_discount_given || 0).toLocaleString('en-IN')}
                    </h2>
                </div>
            </div>

            {successMsg && <div className="admin-ops-success">{successMsg}</div>}
            {error && <div className="admin-ops-alert">{error}</div>}

            {/* Toolbar */}
            <div className="admin-ops-toolbar">
                <div className="admin-ops-search">
                    <Search size={15} />
                    <input
                        type="text"
                        placeholder="Search by coupon code or name..."
                        value={search}
                        onChange={(e) => {
                            setPage(1);
                            setSearch(e.target.value);
                        }}
                    />
                </div>

                <select
                    className="admin-ops-select"
                    value={statusFilter}
                    onChange={(e) => {
                        setPage(1);
                        setStatusFilter(e.target.value);
                    }}
                >
                    <option value="all">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="expired">Expired</option>
                    <option value="disabled">Disabled</option>
                    <option value="exhausted">Exhausted</option>
                </select>

                <select
                    className="admin-ops-select"
                    value={discountType}
                    onChange={(e) => {
                        setPage(1);
                        setDiscountType(e.target.value);
                    }}
                >
                    <option value="all">All Discount Types</option>
                    <option value="percent">Percentage</option>
                    <option value="flat">Fixed Amount</option>
                    <option value="free_shipping">Free Shipping</option>
                </select>

                <select
                    className="admin-ops-select"
                    value={expiryFilter}
                    onChange={(e) => {
                        setPage(1);
                        setExpiryFilter(e.target.value);
                    }}
                >
                    <option value="all">All Expiry Periods</option>
                    <option value="expiring_soon">Expiring Within 7 Days</option>
                    <option value="expired">Already Expired</option>
                </select>

                <select
                    className="admin-ops-select"
                    value={sortBy}
                    onChange={(e) => {
                        setPage(1);
                        setSortBy(e.target.value);
                    }}
                >
                    <option value="newest">Created: Newest</option>
                    <option value="oldest">Created: Oldest</option>
                    <option value="expiry_asc">Expiry: Soonest</option>
                    <option value="expiry_desc">Expiry: Latest</option>
                </select>

                <button
                    type="button"
                    className="admin-ops-btn admin-ops-btn-outline"
                    onClick={handleClearFilters}
                >
                    <X size={13} /> Clear
                </button>
            </div>

            {/* Table */}
            <div className="admin-ops-card">
                {loading ? (
                    <div className="admin-ops-state">Loading coupons...</div>
                ) : coupons.length === 0 ? (
                    <div className="admin-ops-state">No coupons match your filters.</div>
                ) : (
                    <table className="admin-ops-table">
                        <thead>
                            <tr>
                                <th>Code &amp; Name</th>
                                <th>Discount</th>
                                <th>Min Order</th>
                                <th>Max Cap</th>
                                <th>Usage (Used / Limit)</th>
                                <th>Remaining</th>
                                <th>Validity</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {coupons.map((c) => (
                                <tr key={c.id}>
                                    <td>
                                        <code>
                                            <strong>{c.code}</strong>
                                        </code>
                                        <span className="admin-ops-muted">{c.name}</span>
                                    </td>
                                    <td>
                                        {c.discount_type === 'free_shipping'
                                            ? 'Free Shipping'
                                            : c.discount_type === 'percent'
                                            ? `${Number(c.discount_value)}%`
                                            : `₹${Number(c.discount_value).toLocaleString('en-IN')}`}
                                        <span className="admin-ops-muted">{c.discount_type_label}</span>
                                    </td>
                                    <td>₹{Number(c.min_order_amount).toLocaleString('en-IN')}</td>
                                    <td>
                                        {c.max_discount
                                            ? `₹${Number(c.max_discount).toLocaleString('en-IN')}`
                                            : '—'}
                                    </td>
                                    <td>
                                        {c.used_count} / {c.usage_limit ?? '∞'}
                                    </td>
                                    <td>{c.remaining_uses ?? '∞'}</td>
                                    <td>
                                        <span>{formatDate(c.valid_from)}</span>
                                        <span className="admin-ops-muted">to {formatDate(c.valid_until)}</span>
                                    </td>
                                    <td>
                                        <span className={`hb-badge ${statusBadgeClass(c.status)}`}>
                                            {c.status}
                                        </span>
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                            <button
                                                type="button"
                                                className="admin-ops-btn admin-ops-btn-outline"
                                                title="View Analytics"
                                                onClick={() => navigate(`/admin/coupons/${c.id}`)}
                                            >
                                                <Eye size={13} />
                                            </button>
                                            <button
                                                type="button"
                                                className="admin-ops-btn admin-ops-btn-outline"
                                                title="Edit Coupon"
                                                onClick={() => navigate(`/admin/coupons/${c.id}/edit`)}
                                            >
                                                <Edit3 size={13} />
                                            </button>
                                            <button
                                                type="button"
                                                className="admin-ops-btn admin-ops-btn-outline"
                                                title={c.is_active ? 'Disable' : 'Enable'}
                                                disabled={busy}
                                                onClick={() => handleToggle(c)}
                                            >
                                                <Power size={13} />
                                            </button>
                                            <button
                                                type="button"
                                                className="admin-ops-btn admin-ops-btn-danger"
                                                title="Delete Coupon"
                                                disabled={busy}
                                                onClick={() => handleDelete(c)}
                                            >
                                                <Trash2 size={13} />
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
                            Page {page} of {totalPages} ({count} coupons)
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

export default AdminCoupons;
