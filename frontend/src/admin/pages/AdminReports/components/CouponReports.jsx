import {
    Bar,
    BarChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { formatCurrency, formatNumber } from '../../../../utils/formatters';
import {
    CHART_COLORS,
    ChartTooltip,
    KpiCard,
    PaginationBar,
    ReportEmpty,
    ReportError,
    ReportSkeleton,
} from './ReportsUI';

function CouponReports({ data, loading, error, onRetry, onPageChange }) {
    if (loading) return <ReportSkeleton />;
    if (error) return <ReportError message={error} onRetry={onRetry} />;
    if (!data) return <ReportEmpty />;

    const s = data.summary || {};
    const mostUsed = data.most_used || [];
    const items = data.items || [];

    return (
        <div className="reports-section-stack">
            <div className="reports-kpi-grid">
                <KpiCard label="Total Coupons Created" value={s.total_coupons_created} note={`${s.period_coupons_created} created in period`} />
                <KpiCard label="Total Coupon Usage" value={s.total_coupon_usage} note={`${s.coupon_order_share_pct}% of eligible orders`} />
                <KpiCard label="Total Discount Value" value={s.total_discount_value} isMoney />
                <KpiCard label="Associated Revenue" value={s.associated_revenue} isMoney note="Order value using coupons" />
            </div>

            <div className="reports-card">
                <div className="reports-card-header">
                    <div>
                        <h3 className="reports-card-title">Most-Used Coupons (Revenue Impact)</h3>
                        <p className="reports-card-subtitle">Comparison of discount value granted vs associated order revenue.</p>
                    </div>
                </div>
                {mostUsed.length === 0 ? (
                    <ReportEmpty message="No coupon redemptions recorded during this period." />
                ) : (
                    <div className="reports-chart-wrap is-sm">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={mostUsed} margin={{ top: 8, right: 16, left: 6, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DD" vertical={false} />
                                <XAxis dataKey="code" tick={{ fill: '#142B49', fontSize: 11 }} axisLine={false} tickLine={false} />
                                <YAxis tick={{ fill: '#82796E', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => formatCurrency(v)} width={82} />
                                <Tooltip content={<ChartTooltip currencyKeys={['associated_revenue_num', 'total_discount_num']} />} />
                                <Bar dataKey="associated_revenue_num" name="Associated Revenue" fill={CHART_COLORS.navy} radius={[2, 2, 0, 0]} />
                                <Bar dataKey="total_discount_num" name="Discount Given" fill={CHART_COLORS.gold} radius={[2, 2, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </div>

            <div className="reports-card">
                <div className="reports-card-header">
                    <div>
                        <h3 className="reports-card-title">Coupon Performance Breakdown</h3>
                        <p className="reports-card-subtitle">All promotional codes sorted by redemption volume.</p>
                    </div>
                </div>
                {items.length === 0 ? (
                    <ReportEmpty message="No coupons found matching your filters." />
                ) : (
                    <>
                        <div className="reports-table-wrap">
                            <table className="reports-table">
                                <thead>
                                    <tr>
                                        <th>Code</th>
                                        <th>Type</th>
                                        <th>Status</th>
                                        <th className="is-num">Period Usage</th>
                                        <th className="is-num">Lifetime Usage</th>
                                        <th className="is-num">Discount Value</th>
                                        <th className="is-num">Associated Revenue</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {items.map((c) => (
                                        <tr key={c.coupon_id}>
                                            <td>
                                                <strong>{c.code}</strong>
                                                <div style={{ fontSize: 11, color: '#82796E' }}>{c.name}</div>
                                            </td>
                                            <td style={{ textTransform: 'capitalize' }}>
                                                {c.discount_type.replace('_', ' ')} ({c.discount_type === 'percent' ? `${Number(c.discount_value)}%` : formatCurrency(c.discount_value)})
                                            </td>
                                            <td>
                                                <span
                                                    className={`reports-badge ${
                                                        c.status === 'active'
                                                            ? 'reports-badge--success'
                                                            : c.status === 'expired' || c.status === 'exhausted'
                                                            ? 'reports-badge--danger'
                                                            : 'reports-badge--neutral'
                                                    }`}
                                                >
                                                    {c.status}
                                                </span>
                                            </td>
                                            <td className="is-num">{formatNumber(c.period_usage_count)}</td>
                                            <td className="is-num">{formatNumber(c.lifetime_used_count)}</td>
                                            <td className="is-num">{formatCurrency(c.total_discount)}</td>
                                            <td className="is-num"><strong>{formatCurrency(c.associated_revenue)}</strong></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <PaginationBar pagination={data.pagination} onPageChange={onPageChange} />
                    </>
                )}
            </div>
        </div>
    );
}

export default CouponReports;
