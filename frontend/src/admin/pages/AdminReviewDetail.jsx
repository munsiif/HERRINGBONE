import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Star, CheckCircle2, XCircle, Flag, Archive, RotateCcw } from 'lucide-react';
import {
    getAdminReviewDetail,
    moderateAdminReview,
    respondAdminReview,
} from '../../api/adminReviewService';
import './AdminOrders.css';

function AdminReviewDetail() {
    const { reviewId } = useParams();
    const [review, setReview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [busy, setBusy] = useState(false);

    const [modReason, setModReason] = useState('');
    const [responseText, setResponseText] = useState('');

    const loadReview = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const data = await getAdminReviewDetail(reviewId);
            setReview(data);
            setResponseText(data.admin_response || '');
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load review.');
        } finally {
            setLoading(false);
        }
    }, [reviewId]);

    useEffect(() => {
        loadReview();
    }, [loadReview]);

    const handleModerate = async (targetStatus) => {
        if (targetStatus === 'archived' && !window.confirm('Archive this review?')) return;
        setBusy(true);
        setError('');
        setSuccessMsg('');
        try {
            const res = await moderateAdminReview(reviewId, {
                status: targetStatus,
                reason: modReason,
            });
            setReview(res.review);
            setModReason('');
            setSuccessMsg(res.message);
        } catch (err) {
            setError(err.response?.data?.error || 'Moderation failed.');
        } finally {
            setBusy(false);
        }
    };

    const handleSaveResponse = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        setSuccessMsg('');
        try {
            const res = await respondAdminReview(reviewId, responseText);
            setReview(res.review);
            setSuccessMsg(res.message);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to save response.');
        } finally {
            setBusy(false);
        }
    };

    if (loading) {
        return (
            <div className="admin-ops-page">
                <div className="admin-ops-state">Loading review dossier...</div>
            </div>
        );
    }

    if (!review) {
        return (
            <div className="admin-ops-page">
                <div className="admin-ops-alert">{error || 'Review not found.'}</div>
                <Link to="/admin/reviews" className="admin-ops-btn admin-ops-btn-outline">
                    <ArrowLeft size={14} /> Back to Reviews
                </Link>
            </div>
        );
    }

    return (
        <div className="admin-ops-page">
            <div className="admin-ops-header">
                <div>
                    <Link
                        to="/admin/reviews"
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
                        <ArrowLeft size={13} /> Back to All Reviews
                    </Link>
                    <h1>Review #{review.id}</h1>
                    <p>Submitted on {new Date(review.created_at).toLocaleString('en-IN')}</p>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                    <span
                        className={`hb-badge ${
                            review.is_verified_purchase ? 'hb-badge-delivered' : 'hb-badge-pending'
                        }`}
                    >
                        {review.is_verified_purchase ? 'Verified Purchase' : 'Unverified'}
                    </span>
                    <span
                        className={`hb-badge ${
                            review.status === 'approved'
                                ? 'hb-badge-delivered'
                                : review.status === 'pending'
                                ? 'hb-badge-pending'
                                : 'hb-badge-cancelled'
                        }`}
                    >
                        {review.status_label}
                    </span>
                </div>
            </div>

            {successMsg && <div className="admin-ops-success">{successMsg}</div>}
            {error && <div className="admin-ops-alert">{error}</div>}

            <div className="admin-od-grid">
                <div>
                    {/* Review Content */}
                    <div className="admin-od-panel">
                        <h2>Review Content</h2>
                        <div style={{ display: 'flex', gap: '4px', marginBottom: '10px' }}>
                            {Array.from({ length: 5 }, (_, i) => (
                                <Star
                                    key={i}
                                    size={16}
                                    fill={i < review.rating ? '#C5A46D' : 'none'}
                                    stroke={i < review.rating ? '#C5A46D' : '#CBD5E1'}
                                />
                            ))}
                        </div>
                        <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '18px', margin: '0 0 8px' }}>
                            {review.title}
                        </h3>
                        <p style={{ fontSize: '13.5px', lineHeight: 1.7, whiteSpace: 'pre-line' }}>
                            {review.description}
                        </p>

                        {review.images?.length > 0 && (
                            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '14px' }}>
                                {review.images.map((img) => (
                                    <img
                                        key={img.id}
                                        src={img.image_url}
                                        alt="Review attachment"
                                        style={{
                                            width: '90px',
                                            height: '110px',
                                            objectFit: 'cover',
                                            border: '1px solid #e9e3d9',
                                        }}
                                    />
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Official Admin Response */}
                    <div className="admin-od-panel">
                        <h2>Official Brand Response</h2>
                        <form onSubmit={handleSaveResponse}>
                            <div className="admin-ops-field">
                                <label>Response (Visible publicly only when review is Approved)</label>
                                <textarea
                                    rows={3}
                                    placeholder="Write a courteous, refined response from HERRINGBONE..."
                                    value={responseText}
                                    onChange={(e) => setResponseText(e.target.value)}
                                />
                            </div>
                            {review.admin_response_at && (
                                <p className="admin-ops-muted" style={{ marginBottom: '10px' }}>
                                    Last updated {new Date(review.admin_response_at).toLocaleString('en-IN')} by{' '}
                                    {review.admin_response_by_email}
                                </p>
                            )}
                            <button type="submit" className="admin-ops-btn" disabled={busy}>
                                Save Response
                            </button>
                        </form>
                    </div>

                    {/* Customer Reports */}
                    {review.reports?.length > 0 && (
                        <div className="admin-od-panel">
                            <h2>Customer Reports ({review.reports.length})</h2>
                            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px', lineHeight: 1.7 }}>
                                {review.reports.map((rep) => (
                                    <li key={rep.id}>
                                        <strong>{rep.reporter_email}</strong>: "{rep.reason}" (
                                        {new Date(rep.created_at).toLocaleString('en-IN')})
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* Moderation History */}
                    <div className="admin-od-panel">
                        <h2>Moderation Audit History</h2>
                        <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12.5px', lineHeight: 1.7 }}>
                            {review.moderation_logs?.map((log) => (
                                <li key={log.id}>
                                    <strong>{log.to_status.toUpperCase()}</strong>
                                    {log.from_status ? ` (from ${log.from_status.toUpperCase()})` : ''} —{' '}
                                    {new Date(log.created_at).toLocaleString('en-IN')}
                                    {log.actor_email && ` by ${log.actor_email}`}
                                    {log.reason && ` · "${log.reason}"`}
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>

                {/* Right Column */}
                <div>
                    <div className="admin-od-panel">
                        <h2>Moderation Controls</h2>
                        <div className="admin-ops-field">
                            <label>Moderation Reason (Required for Reject / Flag)</label>
                            <input
                                type="text"
                                placeholder="Reason for decision..."
                                value={modReason}
                                onChange={(e) => setModReason(e.target.value)}
                            />
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                            {review.status !== 'approved' && (
                                <button
                                    type="button"
                                    className="admin-ops-btn"
                                    disabled={busy}
                                    onClick={() => handleModerate('approved')}
                                >
                                    <CheckCircle2 size={14} /> Approve
                                </button>
                            )}
                            {review.status !== 'rejected' && (
                                <button
                                    type="button"
                                    className="admin-ops-btn admin-ops-btn-danger"
                                    disabled={busy}
                                    onClick={() => handleModerate('rejected')}
                                >
                                    <XCircle size={14} /> Reject
                                </button>
                            )}
                            {review.status !== 'flagged' && (
                                <button
                                    type="button"
                                    className="admin-ops-btn admin-ops-btn-outline"
                                    disabled={busy}
                                    onClick={() => handleModerate('flagged')}
                                >
                                    <Flag size={14} /> Flag
                                </button>
                            )}
                            {review.status !== 'archived' ? (
                                <button
                                    type="button"
                                    className="admin-ops-btn admin-ops-btn-outline"
                                    disabled={busy}
                                    onClick={() => handleModerate('archived')}
                                >
                                    <Archive size={14} /> Archive
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    className="admin-ops-btn admin-ops-btn-outline"
                                    disabled={busy}
                                    onClick={() => handleModerate('pending')}
                                >
                                    <RotateCcw size={14} /> Restore to Pending
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="admin-od-panel">
                        <h2>Customer &amp; Product</h2>
                        <div className="admin-od-kv">
                            <span>Customer</span>
                            <div>{review.customer_name}</div>
                            <span>Email</span>
                            <div>{review.customer_email}</div>
                            <span>Account ID</span>
                            <div>#{review.user_id}</div>
                            <span>Product</span>
                            <div>
                                <Link to={`/admin/products/${review.product_id}`}>
                                    <strong>{review.product_name}</strong>
                                </Link>
                            </div>
                            {review.order_id && (
                                <>
                                    <span>Order Ref</span>
                                    <div>
                                        <Link to={`/admin/orders/${review.order_id}`}>
                                            Order #{review.order_id}
                                        </Link>
                                    </div>
                                </>
                            )}
                            <span>Helpful Votes</span>
                            <div>{review.helpful_count}</div>
                            <span>Reports</span>
                            <div>{review.report_count}</div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default AdminReviewDetail;
