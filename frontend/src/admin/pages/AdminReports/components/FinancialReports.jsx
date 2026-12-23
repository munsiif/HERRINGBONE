import { AlertCircle, Info } from 'lucide-react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { formatCurrency, formatNumber } from '../../../../utils/formatters';
import { CHART_COLORS, ChartTooltip, KpiCard, ReportEmpty, ReportError, ReportSkeleton } from './ReportsUI';

function FinancialReports({ data, loading, error, onRetry }) {
    if (loading) return <ReportSkeleton />;
    if (error) return <ReportError message={error} onRetry={onRetry} />;
    if (!data) return <ReportEmpty />;

    const s = data.summary || {};
    const waterfall = data.waterfall || [];
    const breakdown = data.payment_breakdown || [];

    return (
        <div className="reports-section-stack">
            {!data.profit_available && (
                <div className="reports-callout is-warning" role="note">
                    <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                    <div>
                        <strong>Profit Calculation Unavailable:</strong> {data.profit_note}
                    </div>
                </div>
            )}

            <div className="reports-kpi-grid">
                <KpiCard label="Gross Sales" value={s.gross_sales} isMoney note="Before cancellations & refunds" />
                <KpiCard label="Net Sales" value={s.net_sales} isMoney note="Paid, non-cancelled orders" />
                <KpiCard label="Cash Collected" value={s.cash_collected} isMoney note="Total payment_status = paid" />
                <KpiCard label="Discounts Applied" value={s.discounts_applied} isMoney invertTrend />
                <KpiCard label="Shipping Revenue" value={s.shipping_revenue} isMoney />
                <KpiCard label="Tax Collected (GST)" value={s.tax_collected} isMoney />
                <KpiCard label="Refunds Completed" value={s.refunds_completed} isMoney note={`Pending refunds: ${formatCurrency(s.refunds_pending)}`} />
                <KpiCard label="Return Adjustments (Ref)" value={s.return_adjusted_amount} isMoney note={`${s.return_completed_count} completed returns`} />
            </div>

            <div className="reports-grid-2">
                <div className="reports-card">
                    <div className="reports-card-header">
                        <div>
                            <h3 className="reports-card-title">Revenue &amp; Adjustment Components</h3>
                            <p className="reports-card-subtitle">Clear separation of subtotal, discounts, shipping, tax, and refunds.</p>
                        </div>
                    </div>
                    <div className="reports-chart-wrap is-sm">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={waterfall} margin={{ top: 10, right: 16, left: 8, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DD" vertical={false} />
                                <XAxis dataKey="label" tick={{ fill: '#82796E', fontSize: 10.5 }} axisLine={false} tickLine={false} />
                                <YAxis tick={{ fill: '#82796E', fontSize: 10.5 }} axisLine={false} tickLine={false} tickFormatter={(v) => formatCurrency(v)} width={82} />
                                <Tooltip content={<ChartTooltip currencyKeys={['amount']} />} />
                                <Bar dataKey="amount" name="Amount" radius={[2, 2, 0, 0]}>
                                    {waterfall.map((entry) => (
                                        <Cell
                                            key={entry.label}
                                            fill={entry.amount < 0 ? CHART_COLORS.burgundy : CHART_COLORS.navy}
                                        />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="reports-card">
                    <div className="reports-card-header">
                        <div>
                            <h3 className="reports-card-title">Payment Method Breakdown</h3>
                            <p className="reports-card-subtitle">Gross sales, collected cash, refunds, and net sales by gateway.</p>
                        </div>
                    </div>
                    {breakdown.length === 0 ? (
                        <ReportEmpty message="No payment records in this period." />
                    ) : (
                        <div className="reports-table-wrap">
                            <table className="reports-table">
                                <thead>
                                    <tr>
                                        <th>Method</th>
                                        <th className="is-num">Orders</th>
                                        <th className="is-num">Gross</th>
                                        <th className="is-num">Collected</th>
                                        <th className="is-num">Refunded</th>
                                        <th className="is-num">Net Sales</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {breakdown.map((r) => (
                                        <tr key={r.payment_method}>
                                            <td><strong>{r.label}</strong></td>
                                            <td className="is-num">{formatNumber(r.orders)}</td>
                                            <td className="is-num">{formatCurrency(r.gross_sales)}</td>
                                            <td className="is-num">{formatCurrency(r.cash_collected)}</td>
                                            <td className="is-num" style={{ color: '#9E4738' }}>{formatCurrency(r.refunded)}</td>
                                            <td className="is-num"><strong>{formatCurrency(r.net_sales)}</strong></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            <div className="reports-callout">
                <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                    <strong>Financial Reconciliation Notes</strong>
                    <ul>
                        {(data.accounting_notes || []).map((note, idx) => (
                            <li key={idx}>{note}</li>
                        ))}
                    </ul>
                </div>
            </div>
        </div>
    );
}

export default FinancialReports;
