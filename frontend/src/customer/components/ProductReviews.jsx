import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Star, ShieldCheck, ThumbsUp, Flag, Edit3, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
    getProductReviews,
    getMyReviews,
    submitProductReview,
    updateMyReview,
    deleteMyReview,
    toggleReviewHelpful,
    reportProductReview,
} from '../../api/reviewService';
import './ProductReviews.css';

function ProductReviews({ product }) {
    const navigate = useNavigate();
    const { isAuthenticated } = useAuth();

    const [reviews, setReviews] = useState([]);
    const [summary, setSummary] = useState({
        average_rating: '0.00',
        total_reviews: 0,
        distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
    });
    const [count, setCount] = useState(0);
    const [page, setPage] = useState(1);
    const [sortBy, setSortBy] = useState('newest');
    const [ratingFilter, setRatingFilter] = useState('');
    const [loading, setLoading] = useState(true);

    const [myReviews, setMyReviews] = useState([]);
    const [showForm, setShowForm] = useState(false);
    const [editingReviewId, setEditingReviewId] = useState(null);
    const [rating, setRating] = useState(5);
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [images, setImages] = useState([]);
    const [submitting, setSubmitting] = useState(false);
    const [msg, setMsg] = useState('');
    const [err, setErr] = useState('');

    const loadPublicReviews = useCallback(async () => {
        if (!product?.slug) return;
        try {
            setLoading(true);
            const params = { page, sort: sortBy };
            if (ratingFilter) params.rating = ratingFilter;
            const data = await getProductReviews(product.slug, params);
            setReviews(data.results || []);
            setCount(data.count || 0);
            if (data.summary) setSummary(data.summary);
        } catch {
            // ignore
        } finally {
            setLoading(false);
        }
    }, [product?.slug, page, sortBy, ratingFilter]);

    const loadMyReviewsForProduct = useCallback(async () => {
        if (!isAuthenticated || !product?.id) {
            setMyReviews([]);
            return;
        }
        try {
            const all = await getMyReviews();
            setMyReviews((all || []).filter((r) => r.product_id === product.id));
        } catch {
            setMyReviews([]);
        }
    }, [isAuthenticated, product?.id]);

    useEffect(() => {
        loadPublicReviews();
    }, [loadPublicReviews]);

    useEffect(() => {
        loadMyReviewsForProduct();
    }, [loadMyReviewsForProduct]);

    const handleOpenForm = () => {
        if (!isAuthenticated) {
            navigate('/login');
            return;
        }
        setEditingReviewId(null);
        setRating(5);
        setTitle('');
        setDescription('');
        setImages([]);
        setErr('');
        setShowForm((prev) => !prev);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setErr('');
        setMsg('');
        setSubmitting(true);
        try {
            if (editingReviewId) {
                const res = await updateMyReview(editingReviewId, { rating, title, description });
                setMsg(res.message);
            } else {
                const res = await submitProductReview({
                    productId: product.id,
                    rating,
                    title,
                    description,
                    images,
                });
                setMsg(res.message);
            }
            setShowForm(false);
            setEditingReviewId(null);
            await Promise.all([loadMyReviewsForProduct(), loadPublicReviews()]);
        } catch (error) {
            setErr(error.response?.data?.error || 'Could not submit review.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleHelpful = async (reviewId) => {
        if (!isAuthenticated) {
            navigate('/login');
            return;
        }
        try {
            const res = await toggleReviewHelpful(reviewId);
            setReviews((prev) =>
                prev.map((r) =>
                    r.id === reviewId
                        ? { ...r, helpful_count: res.helpful_count, user_has_voted: res.voted }
                        : r
                )
            );
        } catch (error) {
            setErr(error.response?.data?.error || 'Could not record vote.');
        }
    };

    const handleReport = async (reviewId) => {
        if (!isAuthenticated) {
            navigate('/login');
            return;
        }
        const reason = window.prompt('Please enter a brief reason for reporting this review:') || '';
        if (reason.trim().length < 5) return;
        try {
            const res = await reportProductReview(reviewId, reason);
            setMsg(res.message);
        } catch (error) {
            setErr(error.response?.data?.error || 'Could not report review.');
        }
    };

    const handleDeleteOwn = async (revId) => {
        if (!window.confirm('Remove your review?')) return;
        try {
            await deleteMyReview(revId);
            await Promise.all([loadMyReviewsForProduct(), loadPublicReviews()]);
        } catch {
            setErr('Could not remove review.');
        }
    };

    const renderStars = (val) =>
        Array.from({ length: 5 }, (_, i) => (
            <Star
                key={i}
                size={14}
                fill={i < val ? '#C5A46D' : 'none'}
                stroke={i < val ? '#C5A46D' : '#CBD5E1'}
            />
        ));

    const totalPages = Math.max(1, Math.ceil(count / 6));

    return (
        <section className="hb-rev-section">
            <div className="hb-rev-header">
                <div>
                    <span className="hb-rev-eyebrow">PATRON IMPRESSIONS</span>
                    <h2>CLIENT REVIEWS ({summary.total_reviews})</h2>
                </div>
                <button type="button" className="hb-pd-cart-btn" style={{ flex: 'none', padding: '12px 22px' }} onClick={handleOpenForm}>
                    {showForm ? 'CLOSE FORM' : 'WRITE A REVIEW'}
                </button>
            </div>

            {msg && (
                <div style={{ background: '#EFF7F0', border: '1px solid #A7D7B0', color: '#1B5E20', padding: '12px 14px', fontSize: '13px', marginBottom: '16px' }}>
                    {msg}
                </div>
            )}
            {err && (
                <div style={{ background: '#FDF2F2', border: '1px solid #E5A9A9', color: '#9B1C1C', padding: '12px 14px', fontSize: '13px', marginBottom: '16px' }}>
                    {err}
                </div>
            )}

            {/* Summary & Star Distribution */}
            <div className="hb-rev-overview">
                <div className="hb-rev-score-box">
                    <span className="hb-rev-score-num">{summary.average_rating}</span>
                    <div style={{ display: 'flex', gap: '3px', marginBottom: '6px' }}>
                        {renderStars(Math.round(Number(summary.average_rating)))}
                    </div>
                    <span style={{ fontSize: '12px', color: '#6B7280' }}>
                        Based on {summary.total_reviews} approved review(s)
                    </span>
                </div>

                <div className="hb-rev-bars">
                    {[5, 4, 3, 2, 1].map((star) => {
                        const c = summary.distribution?.[String(star)] || 0;
                        const pct =
                            summary.total_reviews > 0
                                ? Math.round((c / summary.total_reviews) * 100)
                                : 0;
                        return (
                            <div key={star} className="hb-rev-bar-row">
                                <span>{star} Star</span>
                                <div className="hb-rev-bar-track">
                                    <div className="hb-rev-bar-fill" style={{ width: `${pct}%` }} />
                                </div>
                                <span style={{ textAlign: 'right', color: '#6B7280' }}>{c}</span>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Submit / Edit Form */}
            {showForm && (
                <form className="hb-rev-form" onSubmit={handleSubmit}>
                    <h3 style={{ fontFamily: 'var(--hb-font-serif)', fontWeight: 400, margin: '0 0 14px' }}>
                        {editingReviewId ? 'Edit Your Review' : `Review ${product.name}`}
                    </h3>
                    <div style={{ marginBottom: '14px' }}>
                        <label style={{ display: 'block', fontSize: '11px', letterSpacing: '1.3px', marginBottom: '6px' }}>
                            RATING *
                        </label>
                        <div style={{ display: 'flex', gap: '6px' }}>
                            {[1, 2, 3, 4, 5].map((num) => (
                                <button
                                    key={num}
                                    type="button"
                                    onClick={() => setRating(num)}
                                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '2px' }}
                                >
                                    <Star
                                        size={22}
                                        fill={num <= rating ? '#C5A46D' : 'none'}
                                        stroke={num <= rating ? '#C5A46D' : '#CBD5E1'}
                                    />
                                </button>
                            ))}
                        </div>
                    </div>
                    <div style={{ marginBottom: '12px' }}>
                        <label style={{ display: 'block', fontSize: '11px', letterSpacing: '1.3px', marginBottom: '6px' }}>
                            REVIEW TITLE *
                        </label>
                        <input
                            type="text"
                            required
                            placeholder="Summarize your impression..."
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            style={{ width: '100%', padding: '10px', border: '1px solid #E5DFD2', boxSizing: 'border-box' }}
                        />
                    </div>
                    <div style={{ marginBottom: '12px' }}>
                        <label style={{ display: 'block', fontSize: '11px', letterSpacing: '1.3px', marginBottom: '6px' }}>
                            YOUR REVIEW *
                        </label>
                        <textarea
                            rows={3}
                            required
                            placeholder="Share details on fit, fabric, and craftsmanship..."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            style={{ width: '100%', padding: '10px', border: '1px solid #E5DFD2', boxSizing: 'border-box' }}
                        />
                    </div>
                    {!editingReviewId && (
                        <div style={{ marginBottom: '14px' }}>
                            <label style={{ display: 'block', fontSize: '11px', letterSpacing: '1.3px', marginBottom: '6px' }}>
                                PHOTOS (OPTIONAL, MAX 4)
                            </label>
                            <input
                                type="file"
                                multiple
                                accept="image/jpeg,image/png,image/webp"
                                onChange={(e) => setImages(Array.from(e.target.files || []).slice(0, 4))}
                            />
                        </div>
                    )}
                    <button type="submit" className="hb-pd-cart-btn" style={{ padding: '12px 24px' }} disabled={submitting}>
                        {submitting ? 'SUBMITTING...' : editingReviewId ? 'UPDATE REVIEW' : 'SUBMIT REVIEW'}
                    </button>
                </form>
            )}

            {/* Customer's Own Reviews on this Product */}
            {myReviews.length > 0 && (
                <div style={{ marginBottom: '20px' }}>
                    <p style={{ fontSize: '11px', letterSpacing: '1.5px', color: '#6B7280', marginBottom: '8px' }}>
                        YOUR SUBMISSIONS
                    </p>
                    {myReviews.map((mr) => (
                        <div key={mr.id} className="hb-rev-card" style={{ background: '#FAF8F3', marginBottom: '10px' }}>
                            <div className="hb-rev-card-top">
                                <div>
                                    <div style={{ display: 'flex', gap: '3px', marginBottom: '4px' }}>
                                        {renderStars(mr.rating)}
                                    </div>
                                    <strong>{mr.title}</strong>
                                </div>
                                <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                                    Status: <strong>{mr.status_label}</strong>
                                </span>
                            </div>
                            <p style={{ fontSize: '13px', margin: '0 0 10px' }}>{mr.description}</p>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                <button
                                    type="button"
                                    className="hb-rev-action-btn"
                                    onClick={() => {
                                        setEditingReviewId(mr.id);
                                        setRating(mr.rating);
                                        setTitle(mr.title);
                                        setDescription(mr.description);
                                        setShowForm(true);
                                    }}
                                >
                                    <Edit3 size={12} /> Edit
                                </button>
                                <button
                                    type="button"
                                    className="hb-rev-action-btn"
                                    onClick={() => handleDeleteOwn(mr.id)}
                                >
                                    <Trash2 size={12} /> Remove
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Sort & Filter */}
            <div className="hb-rev-controls">
                <div style={{ display: 'flex', gap: '10px' }}>
                    <select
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
                        value={sortBy}
                        onChange={(e) => {
                            setPage(1);
                            setSortBy(e.target.value);
                        }}
                    >
                        <option value="newest">Most Recent</option>
                        <option value="highest">Highest Rating</option>
                        <option value="lowest">Lowest Rating</option>
                        <option value="helpful">Most Helpful</option>
                    </select>
                </div>
            </div>

            {/* Public Approved Reviews */}
            {loading ? (
                <p style={{ fontSize: '13px', color: '#6B7280' }}>Loading reviews...</p>
            ) : reviews.length === 0 ? (
                <p style={{ fontSize: '13px', color: '#6B7280', padding: '24px', background: '#FFFFFF', border: '1px solid var(--hb-border)' }}>
                    No approved reviews yet for this piece.
                </p>
            ) : (
                <div className="hb-rev-list">
                    {reviews.map((rev) => (
                        <article key={rev.id} className="hb-rev-card">
                            <div className="hb-rev-card-top">
                                <div>
                                    <div style={{ display: 'flex', gap: '3px', marginBottom: '6px' }}>
                                        {renderStars(rev.rating)}
                                    </div>
                                    <h4 style={{ fontFamily: 'var(--hb-font-serif)', fontWeight: 400, fontSize: '17px', margin: 0 }}>
                                        {rev.title}
                                    </h4>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                    {rev.is_verified_purchase && (
                                        <span className="hb-rev-verified">
                                            <ShieldCheck size={12} /> Verified Purchase
                                        </span>
                                    )}
                                    <span style={{ display: 'block', fontSize: '11.5px', color: '#6B7280', marginTop: '4px' }}>
                                        {rev.author_name} · {new Date(rev.created_at).toLocaleDateString('en-IN')}
                                    </span>
                                </div>
                            </div>

                            <p style={{ fontSize: '13.5px', lineHeight: 1.65, margin: '8px 0 0' }}>
                                {rev.description}
                            </p>

                            {rev.images?.length > 0 && (
                                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
                                    {rev.images.map((img) => (
                                        <img
                                            key={img.id}
                                            src={img.image_url}
                                            alt="Customer photo"
                                            style={{ width: '76px', height: '94px', objectFit: 'cover', border: '1px solid var(--hb-border)' }}
                                        />
                                    ))}
                                </div>
                            )}

                            {rev.admin_response && (
                                <div className="hb-rev-admin-reply">
                                    <strong style={{ display: 'block', fontSize: '10.5px', letterSpacing: '1.2px', marginBottom: '4px' }}>
                                        HERRINGBONE ATELIER RESPONSE
                                    </strong>
                                    {rev.admin_response}
                                </div>
                            )}

                            <div className="hb-rev-actions">
                                <button
                                    type="button"
                                    className={`hb-rev-action-btn ${rev.user_has_voted ? 'active' : ''}`}
                                    onClick={() => handleHelpful(rev.id)}
                                >
                                    <ThumbsUp size={12} /> Helpful ({rev.helpful_count})
                                </button>
                                <button
                                    type="button"
                                    className="hb-rev-action-btn"
                                    onClick={() => handleReport(rev.id)}
                                >
                                    <Flag size={12} /> Report
                                </button>
                            </div>
                        </article>
                    ))}
                </div>
            )}

            {count > 6 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', fontSize: '12.5px' }}>
                    <span>
                        Page {page} of {totalPages}
                    </span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                            type="button"
                            className="hb-rev-action-btn"
                            disabled={page <= 1}
                            onClick={() => setPage((p) => p - 1)}
                        >
                            Previous
                        </button>
                        <button
                            type="button"
                            className="hb-rev-action-btn"
                            disabled={page >= totalPages}
                            onClick={() => setPage((p) => p + 1)}
                        >
                            Next
                        </button>
                    </div>
                </div>
            )}
        </section>
    );
}

export default ProductReviews;
