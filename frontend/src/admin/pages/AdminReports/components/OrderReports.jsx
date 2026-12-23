import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Legend,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { formatCurrency, formatDate, formatStatusLabel } from '../../../../utils/formatters';
import {
    CHART_COLORS,
    ChartTooltip,
    KpiCard,
    PIE_PALETTE,
    PaginationBar,
    ReportEmpty,
    ReportError,
    ReportSkeleton,
} from './ReportsUI';

function OrderReports({ data, loading, error, onRetry, onPageChange }) {
    if (loading) return <ReportSkeleton />;
    if (error) return <ReportError message={error} onRetry={onRetry} />;
    if (!data) return <ReportEmpty />;

    const s = data.summary || {};
    const statusDist = (data.status_distribution || []).filter((d) => d.count > 0);
    const items = data.items || [];

    return (
        <div className="reports-section-stack">
            <div className="reports-kpi-grid">
                <KpiCard label="Total Orders" value={s.total_orders} note={`Confirmed: ${s.confirmed_orders} · Shipped: ${s.shipped_orders}`} />
                <KpiCard label="Delivered Orders" value={s.delivered_orders} />
                <KpiCard label="Cancellation Rate" value={s.cancelled_orders} note={`${s.cancellation_rate}% of orders cancelled`} />
                <KpiCard label="Return Requests" value={s.return_requests} note={`${s.return_rate}% return rate · ${s.completed_returns} completed`} />
            </div>

            <div className="reports-grid-2">
                <div className="reports-card">
                    <div className="reports-card-header">
                        <div>
                            <h3 className="reports-card-title">Order Status Distribution</h3>
                            <p className="reports-card-subtitle">Uses actual HERRINGBONE order status definitions.</p>
                        </div>
                    </div>
                    {statusDist.length === 0 ? (
                        <ReportEmpty message="No orders found in this period." />
                    ) : (
                        <div className="reports-chart-wrap is-sm">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={statusDist}
                                        dataKey="count"
                                        nameKey="label"
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={52}
                                        outerRadius={86}
                                        paddingAngle={2}
                                    >
                                        {statusDist.map((entry, idx) => (
                                            <Cell key={entry.key} fill={PIE_PALETTE[idx % PIE_PALETTE.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip content={<ChartTooltip />} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </div>

                <div className="reports-card">
                    <div className="reports-card-header">
                        <div>
                            <h3 className="reports-card-title">Orders by Payment Method</h3>
                            <p className="reports-card-subtitle">Order volume split across payment channels.</p>
                        </div>
                    </div>
                    {(data.by_payment_method || []).length === 0 ? (
                        <ReportEmpty message="No payment method data in this period." />
                    ) : (
                        <div className="reports-chart-wrap is-sm">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={data.by_payment_method} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DD" vertical={false} />
                                    <XAxis dataKey="label" tick={{ fill: '#82796E', fontSize: 11 }} axisLine={false} tickLine={false} />
                                    <YAxis allowDecimals={false} tick={{ fill: '#82796E', fontSize: 11 }} axisLine={false} tickLine={false} />
                                    <Tooltip content={<ChartTooltip />} />
                                    <Bar dataKey="orders" name="Orders" fill={CHART_COLORS.navy} radius={[2, 2, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </div>
            </div>

            <div className="reports-card">
                <div className="reports-card-header">
                    <div>
                        <h3 className="reports-card-title">Order Operations Ledger</h3>
                        <p className="reports-card-subtitle">
                            Pending returns: {s.pending_returns} · Completed returns: {s.completed_returns} · Rejected: {s.rejected_returns}
                        </p>
                    </div>
                </div>
                {items.length === 0 ? (
                    <ReportEmpty message="No orders match the current filters." />
                ) : (
                    <>
                        <div className="reports-table-wrap">
                            <table className="reports-table">
                                <thead>
                                    <tr>
                                        <th>Order #</th>
                                        <th>Date</th>
                                        <th>Customer</th>
                                        <th>Status</th>
                                        <th>Payment</th>
                                        <th className="is-num">Items</th>
                                        <th className="is-num">Total</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {items.map((o) => (
                                        <tr key={o.id}>
                                            <td><strong>{o.order_number}</strong></td>
                                            <td>{formatDate(o.created_at)}</td>
                                            <td>{o.customer_name}</td>
                                            <td>
                                                <span
                                                    className={`reports-badge ${
                                                        o.status === 'delivered'
                                                            ? 'reports-badge--success'
                                                            : o.status === 'cancelled'
                                                            ? 'reports-badge--danger'
                                                            : 'reports-badge--navy'
                                                    }`}
                                                >
                                                    {formatStatusLabel(o.status)}
                                                </span>
                                            </td>
                                            <td>
                                                <span className="reports-badge reports-badge--neutral">
                                                    {o.payment_method.toUpperCase()} · {formatStatusLabel(o.payment_status)}
                                                </span>
                                            </td>
                                            <td className="is-num">{o.item_count}</td>
                                            <td className="is-num"><strong>{formatCurrency(o.total_amount)}</strong></td>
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

export default OrderReports;
