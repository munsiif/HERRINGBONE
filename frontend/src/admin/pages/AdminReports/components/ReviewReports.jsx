import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { formatNumber } from '../../../../utils/formatters';
import { CHART_COLORS, ChartTooltip, KpiCard, ReportEmpty, ReportError, ReportSkeleton } from './ReportsUI';

function ReviewReports({ data, loading, error, onRetry }) {
    if (loading) return <ReportSkeleton />;
    if (error) return <ReportError message={error} onRetry={onRetry} />;
    if (!data) return <ReportEmpty />;

    const s = data.summary || {};
    const dist = data.rating_distribution || [];
    const mostReviewed = data.most_reviewed_products || [];
    const trend = data.trend || [];

    return (
        <div className="reports-section-stack">
            <div className="reports-kpi-grid">
                <KpiCard label="Total Reviews" value={s.total_reviews} note={`${s.verified_purchases} verified purchases`} />
                <div className="reports-kpi-card">
                    <span className="reports-kpi-label">Average Product Rating</span>
                    <span className="reports-kpi-value">{s.average_rating} / 5.0</span>
                    <span className="reports-kpi-note">Approved reviews ({s.approved_reviews})</span>
                </div>
                <KpiCard label="Five-Star Reviews" value={s.five_star_reviews} />
                <KpiCard label="One-Star Reviews" value={s.one_star_reviews} invertTrend note={`${s.flagged_reviews} flagged · ${s.pending_reviews} pending`} />
            </div>

            <div className="reports-grid-2">
                <div className="reports-card">
                    <div className="reports-card-header">
                        <div>
                            <h3 className="reports-card-title">Rating Distribution</h3>
                            <p className="reports-card-subtitle">Actual customer star-rating distribution (1★ to 5★).</p>
                        </div>
                    </div>
                    {s.total_reviews === 0 ? (
                        <ReportEmpty message="No customer reviews submitted in this period." />
                    ) : (
                        <div className="reports-chart-wrap is-sm">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={dist} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DD" horizontal={false} />
                                    <XAxis type="number" allowDecimals={false} tick={{ fill: '#82796E', fontSize: 11 }} axisLine={false} tickLine={false} />
                                    <YAxis type="category" dataKey="label" width={60} tick={{ fill: '#2A2520', fontSize: 11.5 }} axisLine={false} tickLine={false} />
                                    <Tooltip content={<ChartTooltip />} />
                                    <Bar dataKey="count" name="Reviews" fill={CHART_COLORS.gold} radius={[0, 2, 2, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </div>

                <div className="reports-card">
                    <div className="reports-card-header">
                        <div>
                            <h3 className="reports-card-title">Review Volume Over Time</h3>
                            <p className="reports-card-subtitle">Customer review submissions trend across the period.</p>
                        </div>
                    </div>
                    <div className="reports-chart-wrap is-sm">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={trend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DD" vertical={false} />
                                <XAxis dataKey="label" tick={{ fill: '#82796E', fontSize: 10.5 }} axisLine={false} tickLine={false} />
                                <YAxis allowDecimals={false} tick={{ fill: '#82796E', fontSize: 11 }} axisLine={false} tickLine={false} />
                                <Tooltip content={<ChartTooltip />} />
                                <Area type="monotone" dataKey="count" name="Reviews" stroke={CHART_COLORS.navy} fill="#EEF2F7" strokeWidth={2} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            <div className="reports-card">
                <div className="reports-card-header">
                    <div>
                        <h3 className="reports-card-title">Most-Reviewed Products</h3>
                        <p className="reports-card-subtitle">Ranked by total reviews received in the selected period.</p>
                    </div>
                </div>
                {mostReviewed.length === 0 ? (
                    <ReportEmpty message="No reviewed products found for this period." />
                ) : (
                    <div className="reports-table-wrap">
                        <table className="reports-table">
                            <thead>
                                <tr>
                                    <th>Product</th>
                                    <th>Category</th>
                                    <th className="is-num">Reviews</th>
                                    <th className="is-num">Avg Rating</th>
                                    <th className="is-num">5★</th>
                                    <th className="is-num">1★</th>
                                </tr>
                            </thead>
                            <tbody>
                                {mostReviewed.map((p) => (
                                    <tr key={p.product_id}>
                                        <td><strong>{p.product_name}</strong></td>
                                        <td>{p.category}</td>
                                        <td className="is-num">{formatNumber(p.review_count)}</td>
                                        <td className="is-num"><strong>{p.avg_rating}</strong></td>
                                        <td className="is-num">{formatNumber(p.five_star)}</td>
                                        <td className="is-num">{formatNumber(p.one_star)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}

export default ReviewReports;
