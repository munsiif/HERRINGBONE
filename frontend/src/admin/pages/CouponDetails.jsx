import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit3, Power } from 'lucide-react';
import {
    getAdminCouponDetail,
    getAdminCouponRedemptions,
    toggleAdminCoupon,
} from '../../api/adminCouponService';
import './AdminOrders.css';

function CouponDetails() {
    const { couponId } = useParams();
    const navigate = useNavigate();

    const [coupon, setCoupon] = useState(null);
    const [redemptions, setRedemptions] = useState([]);
    const [redCount, setRedCount] = useState(0);
    const [redPage, setRedPage] = useState(1);
    const [redStatus, setRedStatus] = useState('all');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    const loadData = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const [detailData, redData] = await Promise.all([
                getAdminCouponDetail(couponId),
                getAdminCouponRedemptions(couponId, {
                    page: redPage,
                    ...(redStatus !== 'all' ? { status: redStatus } : {}),
                }),
            ]);
            setCoupon(detailData);
            setRedemptions(redData.results || []);
            setRedCount(redData.count || 0);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load coupon details.');
        } finally {
            setLoading(false);
        }
    }, [couponId, redPage, redStatus]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleToggle = async () => {
        if (!coupon) return;
        const res = await toggleAdminCoupon(coupon.id);
        setSuccessMsg(res.message);
        await loadData();
    };

    const formatDateTime = (iso) =>
        iso ? new Date(iso).toLocaleString('en-IN') : '—';

    if (loading) {
        return (
            <div className="admin-ops-page">
                <div className="admin-ops-state">Loading coupon analytics...</div>
            </div>
        );
    }

    if (!coupon) {
        return (
            <div className="admin-ops-page">
                <div className="admin-ops-alert">{error || 'Coupon not found.'}</div>
                <Link to="/admin/coupons" className="admin-ops-btn admin-ops-btn-outline">
                    <ArrowLeft size={14} /> Back to Coupons
                </Link>
            </div>
        );
    }

    const totalPages = Math.max(1, Math.ceil(redCount / 10));

    return (
        <div className="admin-ops-page">
            <div className="admin-ops-header">
                <div>
                    <Link
                        to="/admin/coupons"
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
                        <ArrowLeft size={13} /> Back to Coupons
                    </Link>
                    <h1>{coupon.code}</h1>
                    <p>{coupon.name}</p>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                        type="button"
                        className="admin-ops-btn admin-ops-btn-outline"
                        onClick={handleToggle}
                    >
                        <Power size={14} /> {coupon.is_active ? 'Disable' : 'Enable'}
                    </button>
                    <button
                        type="button"
                        className="admin-ops-btn"
                        onClick={() => navigate(`/admin/coupons/${coupon.id}/edit`)}
                    >
                        <Edit3 size={14} /> Edit Coupon
                    </button>
                </div>
            </div>

            {successMsg && <div className="admin-ops-success">{successMsg}</div>}
            {error && <div className="admin-ops-alert">{error}</div>}

            <div className="admin-od-grid">
                <div>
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
                                Redemption History ({redCount})
                            </h2>
                            <select
                                className="admin-ops-select"
                                value={redStatus}
                                onChange={(e) => {
                                    setRedPage(1);
                                    setRedStatus(e.target.value);
                                }}
                            >
                                <option value="all">All Statuses</option>
                                <option value="confirmed">Confirmed</option>
                                <option value="applied">Applied (Pending Payment)</option>
                                <option value="released">Released / Cancelled</option>
                            </select>
                        </div>

                        {redemptions.length === 0 ? (
                            <p style={{ fontSize: '13px', color: '#6b7280' }}>
                                No redemptions recorded for this filter.
                            </p>
                        ) : (
                            <table className="admin-ops-table">
                                <thead>
                                    <tr>
                                        <th>Order</th>
                                        <th>Customer</th>
                                        <th>Discount Given</th>
                                        <th>Status</th>
                                        <th>Date</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {redemptions.map((r) => (
                                        <tr key={r.id}>
                                            <td>
                                                <Link to={`/admin/orders/${r.order_id}`}>
                                                    <strong>{r.order_number}</strong>
                                                </Link>
                                            </td>
                                            <td>
                                                <strong>{r.customer_name}</strong>
                                                <span className="admin-ops-muted">{r.customer_email}</span>
                                            </td>
                                            <td>₹{Number(r.discount_amount).toLocaleString('en-IN')}</td>
                                            <td>
                                                <span className={`hb-badge hb-badge-${r.status === 'confirmed' ? 'delivered' : r.status === 'applied' ? 'pending' : 'cancelled'}`}>
                                                    {r.status_label}
                                                </span>
                                            </td>
                                            <td>{formatDateTime(r.created_at)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}

                        {redCount > 0 && (
                            <div className="admin-ops-pagination">
                                <span>
                                    Page {redPage} of {totalPages}
                                </span>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    <button
                                        type="button"
                                        className="admin-ops-btn admin-ops-btn-outline"
                                        disabled={redPage <= 1}
                                        onClick={() => setRedPage((p) => p - 1)}
                                    >
                                        Previous
                                    </button>
                                    <button
                                        type="button"
                                        className="admin-ops-btn admin-ops-btn-outline"
                                        disabled={redPage >= totalPages}
                                        onClick={() => setRedPage((p) => p + 1)}
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div>
                    <div className="admin-od-panel">
                        <h2>Configuration &amp; Analytics</h2>
                        <div className="admin-od-kv">
                            <span>Status</span>
                            <div>
                                <strong>{coupon.status.toUpperCase()}</strong>
                            </div>
                            <span>Type</span>
                            <div>{coupon.discount_type_label}</div>
                            <span>Value</span>
                            <div>
                                {coupon.discount_type === 'free_shipping'
                                    ? 'Waives Shipping'
                                    : coupon.discount_type === 'percent'
                                    ? `${Number(coupon.discount_value)}%`
                                    : `₹${Number(coupon.discount_value).toLocaleString('en-IN')}`}
                            </div>
                            <span>Max Cap</span>
                            <div>
                                {coupon.max_discount
                                    ? `₹${Number(coupon.max_discount).toLocaleString('en-IN')}`
                                    : '—'}
                            </div>
                            <span>Min Order</span>
                            <div>₹{Number(coupon.min_order_amount).toLocaleString('en-IN')}</div>
                            <span>Min Qty</span>
                            <div>{coupon.min_cart_quantity || '—'}</div>
                            <span>Used / Limit</span>
                            <div>
                                {coupon.used_count} / {coupon.usage_limit ?? '∞'}
                            </div>
                            <span>Remaining</span>
                            <div>{coupon.remaining_uses ?? '∞'}</div>
                            <span>Per-User Limit</span>
                            <div>{coupon.per_user_limit ?? 'Unlimited'}</div>
                            <span>First-Time Only</span>
                            <div>{coupon.first_time_only ? 'Yes' : 'No'}</div>
                            <span>Total Discount</span>
                            <div>
                                <strong>
                                    ₹{Number(coupon.analytics?.total_discount_given || 0).toLocaleString('en-IN')}
                                </strong>
                            </div>
                            <span>Valid From</span>
                            <div>{formatDateTime(coupon.valid_from)}</div>
                            <span>Valid Until</span>
                            <div>{formatDateTime(coupon.valid_until)}</div>
                            <span>Created</span>
                            <div>{formatDateTime(coupon.created_at)}</div>
                            <span>Updated</span>
                            <div>{formatDateTime(coupon.updated_at)}</div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default CouponDetails;
