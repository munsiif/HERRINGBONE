import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
    Search,
    Eye,
    CheckCircle2,
    XCircle,
    Flag,
    Archive,
    Star,
    X,
} from 'lucide-react';
import { getAdminReviews, moderateAdminReview } from '../../api/adminReviewService';
import './AdminOrders.css';

function AdminReviews() {
    const [reviews, setReviews] = useState([]);
    const [summary, setSummary] = useState({
        total_reviews: 0,
        pending_reviews: 0,
        approved_reviews: 0,
        rejected_reviews: 0,
        flagged_reviews: 0,
        verified_reviews: 0,
        average_rating: '0.00',
        distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
    });
    const [count, setCount] = useState(0);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [busy, setBusy] = useState(false);

    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [ratingFilter, setRatingFilter] = useState('');
    const [verifiedFilter, setVerifiedFilter] = useState('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [sortBy, setSortBy] = useState('newest');

    const loadReviews = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const params = { page, sort: sortBy };
            if (search.trim()) params.search = search.trim();
            if (statusFilter !== 'all') params.status = statusFilter;
            if (ratingFilter) params.rating = ratingFilter;
            if (verifiedFilter !== 'all') params.verified = verifiedFilter;
            if (dateFrom) params.date_from = dateFrom;
            if (dateTo) params.date_to = dateTo;

            const data = await getAdminReviews(params);
            setReviews(data.results || []);
            setCount(data.count || 0);
            if (data.summary) setSummary(data.summary);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load reviews.');
        } finally {
            setLoading(false);
        }
    }, [page, search, statusFilter, ratingFilter, verifiedFilter, dateFrom, dateTo, sortBy]);

    useEffect(() => {
        loadReviews();
    }, [loadReviews]);

    const handleClearFilters = () => {
        setSearch('');
        setStatusFilter('all');
        setRatingFilter('');
        setVerifiedFilter('all');
        setDateFrom('');
        setDateTo('');
        setSortBy('newest');
        setPage(1);
    };

    const handleQuickModerate = async (rev, targetStatus) => {
        let reason = '';
        if (targetStatus === 'rejected' || targetStatus === 'flagged') {
            const promptMsg =
                targetStatus === 'rejected'
                    ? 'Enter rejection reason (required):'
                    : 'Enter flag reason (required):';
            reason = window.prompt(promptMsg) || '';
            if (reason.trim().length < 3) return;
        } else if (targetStatus === 'archived') {
            if (!window.confirm(`Archive review #${rev.id}?`)) return;
        }

        setBusy(true);
        setError('');
        setSuccessMsg('');
        try {
            const res = await moderateAdminReview(rev.id, { status: targetStatus, reason });
            setSuccessMsg(res.message);
            await loadReviews();
        } catch (err) {
            setError(err.response?.data?.error || 'Moderation action failed.');
        } finally {
            setBusy(false);
        }
    };

    const renderStars = (rating) =>
        Array.from({ length: 5 }, (_, i) => (
            <Star
                key={i}
                size={13}
                fill={i < rating ? '#C5A46D' : 'none'}
                stroke={i < rating ? '#C5A46D' : '#CBD5E1'}
            />
        ));

    const totalApproved = summary.approved_reviews || 0;
    const totalPages = Math.max(1, Math.ceil(count / 10));

    return (
        <div className="admin-ops-page">
            <div className="admin-ops-header">
                <div>
                    <h1>Review &amp; Rating Moderation</h1>
                    <p>Verify patron feedback, moderate submissions, and publish official atelier responses.</p>
                </div>
            </div>

            {/* Dashboard Statistics */}
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
                    gap: '14px',
                    marginBottom: '18px',
                }}
            >
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">TOTAL REVIEWS</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '22px' }}>
                        {summary.total_reviews}
                    </h2>
                </div>
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">PENDING</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '22px', color: '#92400E' }}>
                        {summary.pending_reviews}
                    </h2>
                </div>
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">APPROVED</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '22px', color: '#065F46' }}>
                        {summary.approved_reviews}
                    </h2>
                </div>
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">REJECTED</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '22px', color: '#991B1B' }}>
                        {summary.rejected_reviews}
                    </h2>
                </div>
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">FLAGGED</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '22px' }}>
                        {summary.flagged_reviews}
                    </h2>
                </div>
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">AVG RATING</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '22px' }}>
                        {summary.average_rating} ★
                    </h2>
                </div>
                <div className="admin-od-panel" style={{ marginBottom: 0 }}>
                    <span className="admin-ops-muted">VERIFIED PURCHASES</span>
                    <h2 style={{ border: 'none', padding: 0, margin: '8px 0 0', fontSize: '22px' }}>
                        {summary.verified_reviews}
                    </h2>
                </div>
            </div>

            {/* Rating Distribution Bar */}
            <div className="admin-od-panel" style={{ marginBottom: '20px', padding: '16px 20px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '18px', alignItems: 'center' }}>
                    <span className="admin-ops-muted" style={{ fontWeight: 600 }}>
                        APPROVED RATING DISTRIBUTION:
                    </span>
                    {[5, 4, 3, 2, 1].map((star) => {
                        const c = summary.distribution?.[String(star)] || 0;
                        const pct = totalApproved > 0 ? Math.round((c / totalApproved) * 100) : 0;
                        return (
                            <div key={star} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                                <span>{star}★</span>
                                <div style={{ width: '70px', height: '6px', background: '#EDE7DB' }}>
                                    <div style={{ width: `${pct}%`, height: '100%', background: '#142B49' }} />
                                </div>
                                <span style={{ color: '#6b7280' }}>{c}</span>
                            </div>
                        );
                    })}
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
                        placeholder="Search by customer, product, or review text..."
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
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                    <option value="flagged">Flagged</option>
                    <option value="archived">Archived</option>
                </select>

                <select
                    className="admin-ops-select"
                    value={ratingFilter}
                    onChange={(e) => {
                        setPage(1);
                        setRatingFilter(e.target.value);
                    }}
                >
                    <option value="">All Ratings</option>
                    <option value="5">5 Stars</option>
                    <option value="4">4 Stars</option>
                    <option value="3">3 Stars</option>
                    <option value="2">2 Stars</option>
                    <option value="1">1 Star</option>
                </select>

                <select
                    className="admin-ops-select"
                    value={verifiedFilter}
                    onChange={(e) => {
                        setPage(1);
                        setVerifiedFilter(e.target.value);
                    }}
                >
                    <option value="all">All Purchases</option>
                    <option value="true">Verified Purchase Only</option>
                    <option value="false">Unverified Only</option>
                </select>

                <input
                    type="date"
                    className="admin-ops-date"
                    value={dateFrom}
                    onChange={(e) => {
                        setPage(1);
                        setDateFrom(e.target.value);
                    }}
                />
                <input
                    type="date"
                    className="admin-ops-date"
                    value={dateTo}
                    onChange={(e) => {
                        setPage(1);
                        setDateTo(e.target.value);
                    }}
                />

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
                    <option value="rating_desc">Highest Rating</option>
                    <option value="rating_asc">Lowest Rating</option>
                    <option value="reports_desc">Most Reported</option>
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
                    <div className="admin-ops-state">Loading reviews...</div>
                ) : reviews.length === 0 ? (
                    <div className="admin-ops-state">No reviews match the current filters.</div>
                ) : (
                    <table className="admin-ops-table">
                        <thead>
                            <tr>
                                <th>Customer</th>
                                <th>Product</th>
                                <th>Rating</th>
                                <th>Review</th>
                                <th>Verified</th>
                                <th>Date</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {reviews.map((rev) => (
                                <tr key={rev.id}>
                                    <td>
                                        <strong>{rev.customer_name}</strong>
                                        <span className="admin-ops-muted">{rev.customer_email}</span>
                                    </td>
                                    <td>
                                        <strong>{rev.product_name}</strong>
                                        {rev.report_count > 0 && (
                                            <span className="admin-ops-muted" style={{ color: '#991B1B' }}>
                                                {rev.report_count} report(s)
                                            </span>
                                        )}
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', gap: '2px' }}>{renderStars(rev.rating)}</div>
                                    </td>
                                    <td style={{ maxWidth: '240px' }}>
                                        <strong>{rev.title}</strong>
                                        <span className="admin-ops-muted">
                                            {rev.description.length > 75
                                                ? `${rev.description.slice(0, 75)}...`
                                                : rev.description}
                                        </span>
                                    </td>
                                    <td>
                                        <span
                                            className={`hb-badge ${
                                                rev.is_verified_purchase
                                                    ? 'hb-badge-delivered'
                                                    : 'hb-badge-pending'
                                            }`}
                                        >
                                            {rev.is_verified_purchase ? 'Verified' : 'Unverified'}
                                        </span>
                                    </td>
                                    <td>{new Date(rev.created_at).toLocaleDateString('en-IN')}</td>
                                    <td>
                                        <span
                                            className={`hb-badge ${
                                                rev.status === 'approved'
                                                    ? 'hb-badge-delivered'
                                                    : rev.status === 'pending'
                                                    ? 'hb-badge-pending'
                                                    : 'hb-badge-cancelled'
                                            }`}
                                        >
                                            {rev.status_label}
                                        </span>
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                            <Link
                                                to={`/admin/reviews/${rev.id}`}
                                                className="admin-ops-btn admin-ops-btn-outline"
                                                title="View & Respond"
                                            >
                                                <Eye size={13} />
                                            </Link>
                                            {rev.status !== 'approved' && (
                                                <button
                                                    type="button"
                                                    className="admin-ops-btn"
                                                    title="Approve"
                                                    disabled={busy}
                                                    onClick={() => handleQuickModerate(rev, 'approved')}
                                                >
                                                    <CheckCircle2 size={13} />
                                                </button>
                                            )}
                                            {rev.status !== 'rejected' && (
                                                <button
                                                    type="button"
                                                    className="admin-ops-btn admin-ops-btn-danger"
                                                    title="Reject"
                                                    disabled={busy}
                                                    onClick={() => handleQuickModerate(rev, 'rejected')}
                                                >
                                                    <XCircle size={13} />
                                                </button>
                                            )}
                                            {rev.status !== 'flagged' && (
                                                <button
                                                    type="button"
                                                    className="admin-ops-btn admin-ops-btn-outline"
                                                    title="Flag"
                                                    disabled={busy}
                                                    onClick={() => handleQuickModerate(rev, 'flagged')}
                                                >
                                                    <Flag size={13} />
                                                </button>
                                            )}
                                            {rev.status !== 'archived' && (
                                                <button
                                                    type="button"
                                                    className="admin-ops-btn admin-ops-btn-outline"
                                                    title="Archive"
                                                    disabled={busy}
                                                    onClick={() => handleQuickModerate(rev, 'archived')}
                                                >
                                                    <Archive size={13} />
                                                </button>
                                            )}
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
                            Page {page} of {totalPages} ({count} reviews)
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

export default AdminReviews;
