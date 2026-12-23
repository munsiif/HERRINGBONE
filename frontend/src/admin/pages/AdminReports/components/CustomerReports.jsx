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
import { formatCurrency, formatDate, formatNumber } from '../../../../utils/formatters';
import {
    CHART_COLORS,
    ChartTooltip,
    KpiCard,
    PaginationBar,
    ReportEmpty,
    ReportError,
    ReportSkeleton,
} from './ReportsUI';

function CustomerReports({
    data,
    loading,
    error,
    onRetry,
    segment,
    onSegmentChange,
    onPageChange,
}) {
    if (loading) return <ReportSkeleton />;
    if (error) return <ReportError message={error} onRetry={onRetry} />;
    if (!data) return <ReportEmpty />;

    const s = data.summary || {};
    const rules = data.rules || {};
    const items = data.items || [];

    return (
        <div className="reports-section-stack">
            <div className="reports-kpi-grid">
                <KpiCard label="Registered Customers" value={s.total_customers} />
                <KpiCard label="New Customers (Period)" value={s.new_customers} pctChange={s.new_customers_pct_change} />
                <KpiCard label="Returning Customers" value={s.returning_customers} note={`Repeat rate: ${s.repeat_purchase_rate}%`} />
                <KpiCard label="Avg Customer Order Value" value={s.avg_customer_order_value} isMoney note={`Avg frequency: ${s.avg_order_frequency} orders`} />
            </div>

            <div className="reports-grid-2">
                <div className="reports-card">
                    <div className="reports-card-header">
                        <div>
                            <h3 className="reports-card-title">Customer Registration Trend</h3>
                            <p className="reports-card-subtitle">New customer accounts created in the selected window.</p>
                        </div>
                    </div>
                    <div className="reports-chart-wrap is-sm">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={data.registration_trend || []} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DD" vertical={false} />
                                <XAxis dataKey="label" tick={{ fill: '#82796E', fontSize: 10.5 }} axisLine={false} tickLine={false} />
                                <YAxis allowDecimals={false} tick={{ fill: '#82796E', fontSize: 11 }} axisLine={false} tickLine={false} />
                                <Tooltip content={<ChartTooltip />} />
                                <Area type="monotone" dataKey="registrations" name="Registrations" stroke={CHART_COLORS.navy} fill="#EEF2F7" strokeWidth={2} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="reports-card">
                    <div className="reports-card-header">
                        <div>
                            <h3 className="reports-card-title">Customer Segmentation</h3>
                            <p className="reports-card-subtitle">
                                High-value ≥ {formatCurrency(rules.high_value_threshold)} · Inactive &gt; {rules.inactive_days} days.
                            </p>
                        </div>
                    </div>
                    <div className="reports-chart-wrap is-sm">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data.segments || []} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DD" vertical={false} />
                                <XAxis dataKey="label" tick={{ fill: '#82796E', fontSize: 10.5 }} axisLine={false} tickLine={false} />
                                <YAxis allowDecimals={false} tick={{ fill: '#82796E', fontSize: 11 }} axisLine={false} tickLine={false} />
                                <Tooltip content={<ChartTooltip />} />
                                <Bar dataKey="count" name="Customers" fill={CHART_COLORS.gold} radius={[2, 2, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            <div className="reports-card">
                <div className="reports-card-header">
                    <div>
                        <h3 className="reports-card-title">Customers by Purchase Value &amp; Segment</h3>
                        <p className="reports-card-subtitle">Only administrative summary fields are displayed (PII-minimized).</p>
                    </div>
                    <select
                        className="reports-select"
                        style={{ width: 190 }}
                        value={segment}
                        onChange={(e) => onSegmentChange(e.target.value)}
                    >
                        <option value="all">All Segments</option>
                        <option value="new">New Customers</option>
                        <option value="returning">Returning Customers</option>
                        <option value="high_value">High-Value Customers</option>
                        <option value="inactive">Inactive Customers</option>
                    </select>
                </div>

                {items.length === 0 ? (
                    <ReportEmpty message="No customers match the selected segment." />
                ) : (
                    <>
                        <div className="reports-table-wrap">
                            <table className="reports-table">
                                <thead>
                                    <tr>
                                        <th>Customer</th>
                                        <th>Joined</th>
                                        <th className="is-num">Orders</th>
                                        <th className="is-num">Lifetime Spend</th>
                                        <th className="is-num">Avg Order Value</th>
                                        <th>Segments</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {items.map((c) => (
                                        <tr key={c.customer_id}>
                                            <td>
                                                <strong>{c.name}</strong>
                                                <div style={{ fontSize: 11, color: '#82796E' }}>{c.email}</div>
                                            </td>
                                            <td>{formatDate(c.date_joined)}</td>
                                            <td className="is-num">{formatNumber(c.lifetime_orders)}</td>
                                            <td className="is-num"><strong>{formatCurrency(c.lifetime_spend)}</strong></td>
                                            <td className="is-num">{formatCurrency(c.avg_order_value)}</td>
                                            <td>
                                                {(c.segments || []).length === 0 ? (
                                                    <span className="reports-badge reports-badge--neutral">Standard</span>
                                                ) : (
                                                    c.segments.map((seg) => (
                                                        <span
                                                            key={seg}
                                                            className={`reports-badge ${
                                                                seg === 'high_value'
                                                                    ? 'reports-badge--navy'
                                                                    : seg === 'returning'
                                                                    ? 'reports-badge--success'
                                                                    : seg === 'inactive'
                                                                    ? 'reports-badge--warning'
                                                                    : 'reports-badge--neutral'
                                                            }`}
                                                        >
                                                            {seg.replace('_', ' ')}
                                                        </span>
                                                    ))
                                                )}
                                            </td>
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

export default CustomerReports;
