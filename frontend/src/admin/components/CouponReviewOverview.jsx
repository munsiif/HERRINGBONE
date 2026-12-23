import { useNavigate } from 'react-router-dom';
import { TicketPercent, Star } from 'lucide-react';
import { formatCurrency, formatNumber, formatDate } from '../../utils/formatters';
import {
    DashboardSkeleton,
    DashboardErrorState,
    DashboardEmptyState,
} from './DashboardWidgetState';
import './CouponReviewOverview.css';

function CouponReviewOverview({ couponOverview, reviewOverview, loading, error, onRetry }) {
    const navigate = useNavigate();

    return (
        <div className="coupon-review-grid">
            {/* Coupon & Discount Overview */}
            <section className="overview-panel">
                <div className="overview-panel-header">
                    <div>
                        <span className="section-eyebrow">PROMOTIONS &amp; DISCOUNTS</span>
                        <h2>Coupon Overview</h2>
                    </div>

                    <button
                        type="button"
                        className="section-link-btn"
                        onClick={() => navigate('/admin/coupons')}
                    >
                        MANAGE COUPONS →
                    </button>
                </div>

                {loading ? (
                    <DashboardSkeleton rows={4} />
                ) : error ? (
                    <DashboardErrorState message={error} onRetry={onRetry} />
                ) : !couponOverview ? (
                    <DashboardEmptyState message="Coupon data unavailable." />
                ) : (
                    <>
                        <div className="overview-mini-stats">
                            <div className="overview-mini-box">
                                <span>Total Coupons</span>
                                <strong>{formatNumber(couponOverview.total_coupons)}</strong>
                            </div>
                            <div className="overview-mini-box">
                                <span>Active</span>
                                <strong>{formatNumber(couponOverview.active_coupons)}</strong>
                            </div>
                            <div className="overview-mini-box">
                                <span>Redemptions</span>
                                <strong>{formatNumber(couponOverview.total_redemptions)}</strong>
                            </div>
                            <div className="overview-mini-box">
                                <span>Discount Given</span>
                                <strong>{formatCurrency(couponOverview.total_discount_given)}</strong>
                            </div>
                        </div>

                        <div className="overview-sublist">
                            <span className="overview-sublist-title">MOST USED COUPONS</span>
                            {!couponOverview.most_used_coupons?.length ? (
                                <DashboardEmptyState message="No coupon redemptions recorded yet." />
                            ) : (
                                couponOverview.most_used_coupons.map((c) => (
                                    <button
                                        type="button"
                                        className="overview-sublist-row"
                                        key={c.id}
                                        onClick={() => navigate(`/admin/coupons/${c.id}`)}
                                    >
                                        <div className="overview-row-left">
                                            <TicketPercent size={14} />
                                            <div>
                                                <strong>{c.code}</strong>
                                                <span>{c.name}</span>
                                            </div>
                                        </div>
                                        <div className="overview-row-right">
                                            <strong>{formatNumber(c.redemptions)} uses</strong>
                                            <span>{formatCurrency(c.total_discount)} saved</span>
                                        </div>
                                    </button>
                                ))
                            )}
                        </div>
                    </>
                )}
            </section>

            {/* Customer Review Overview */}
            <section className="overview-panel">
                <div className="overview-panel-header">
                    <div>
                        <span className="section-eyebrow">CLIENT SENTIMENT</span>
                        <h2>Review Overview</h2>
                    </div>

                    <button
                        type="button"
                        className="section-link-btn"
                        onClick={() => navigate('/admin/reviews')}
                    >
                        MODERATE REVIEWS →
                    </button>
                </div>

                {loading ? (
                    <DashboardSkeleton rows={4} />
                ) : error ? (
                    <DashboardErrorState message={error} onRetry={onRetry} />
                ) : !reviewOverview ? (
                    <DashboardEmptyState message="Review data unavailable." />
                ) : (
                    <>
                        <div className="overview-mini-stats">
                            <div className="overview-mini-box">
                                <span>Total Reviews</span>
                                <strong>{formatNumber(reviewOverview.total_reviews)}</strong>
                            </div>
                            <div className="overview-mini-box">
                                <span>Pending</span>
                                <strong className={reviewOverview.pending_reviews > 0 ? 'text-amber' : ''}>
                                    {formatNumber(reviewOverview.pending_reviews)}
                                </strong>
                            </div>
                            <div className="overview-mini-box">
                                <span>Approved</span>
                                <strong>{formatNumber(reviewOverview.approved_reviews)}</strong>
                            </div>
                            <div className="overview-mini-box">
                                <span>Avg Rating (Approved)</span>
                                <strong>{reviewOverview.average_rating} ★</strong>
                            </div>
                        </div>

                        <div className="overview-sublist">
                            <span className="overview-sublist-title">RECENT CUSTOMER REVIEWS</span>
                            {!reviewOverview.recent_reviews?.length ? (
                                <DashboardEmptyState message="No customer reviews submitted yet." />
                            ) : (
                                reviewOverview.recent_reviews.map((r) => (
                                    <button
                                        type="button"
                                        className="overview-sublist-row"
                                        key={r.id}
                                        onClick={() => navigate(`/admin/reviews/${r.id}`)}
                                    >
                                        <div className="overview-row-left">
                                            <Star size={14} />
                                            <div>
                                                <strong>{r.product_name}</strong>
                                                <span>
                                                    {r.rating}★ · {r.customer_name} · {formatDate(r.created_at)}
                                                </span>
                                            </div>
                                        </div>
                                        <span className={`hb-status-pill hb-rev-${r.status}`}>
                                            {r.status}
                                        </span>
                                    </button>
                                ))
                            )}
                        </div>
                    </>
                )}
            </section>
        </div>
    );
}

export default CouponReviewOverview;
