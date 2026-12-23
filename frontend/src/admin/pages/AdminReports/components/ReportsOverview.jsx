import { Info } from 'lucide-react';
import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { formatCurrency } from '../../../../utils/formatters';
import { CHART_COLORS, ChartTooltip, KpiCard, ReportEmpty, ReportError, ReportSkeleton } from './ReportsUI';

function ReportsOverview({ data, loading, error, onRetry }) {
    if (loading) return <ReportSkeleton />;
    if (error) return <ReportError message={error} onRetry={onRetry} />;
    if (!data) return <ReportEmpty />;

    const metrics = data.metrics || [];
    const series = data.trend_series || [];
    const rules = data.accounting_rules || {};

    return (
        <div className="reports-section-stack">
            <div className="reports-kpi-grid">
                {metrics.map((m) => (
                    <KpiCard
                        key={m.key}
                        label={m.label}
                        value={m.value}
                        isMoney={m.is_money}
                        previousValue={m.previous_value}
                        pctChange={m.pct_change}
                        invertTrend={m.invert_trend}
                        note={m.note}
                    />
                ))}
            </div>

            <div className="reports-card">
                <div className="reports-card-header">
                    <div>
                        <h3 className="reports-card-title">Revenue Trend</h3>
                        <p className="reports-card-subtitle">
                            Net vs Gross sales ({data.trend_granularity} buckets) across the selected reporting window.
                        </p>
                    </div>
                </div>

                {series.length === 0 ? (
                    <ReportEmpty message="No revenue activity recorded during this period." />
                ) : (
                    <div className="reports-chart-wrap">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={series} margin={{ top: 8, right: 16, left: 6, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="hbNetGrad" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor={CHART_COLORS.navy} stopOpacity={0.22} />
                                        <stop offset="95%" stopColor={CHART_COLORS.navy} stopOpacity={0.01} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DD" vertical={false} />
                                <XAxis dataKey="label" tick={{ fill: '#82796E', fontSize: 11 }} axisLine={false} tickLine={false} />
                                <YAxis
                                    tick={{ fill: '#82796E', fontSize: 11 }}
                                    axisLine={false}
                                    tickLine={false}
                                    tickFormatter={(v) => formatCurrency(v)}
                                    width={82}
                                />
                                <Tooltip content={<ChartTooltip currencyKeys={['net_sales', 'gross_sales']} />} />
                                <Area
                                    type="monotone"
                                    dataKey="gross_sales"
                                    name="Gross Sales"
                                    stroke={CHART_COLORS.gold}
                                    strokeWidth={2}
                                    fill="transparent"
                                />
                                <Area
                                    type="monotone"
                                    dataKey="net_sales"
                                    name="Net Revenue"
                                    stroke={CHART_COLORS.navy}
                                    strokeWidth={2.2}
                                    fill="url(#hbNetGrad)"
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </div>

            <div className="reports-callout">
                <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                    <strong>Accounting &amp; Revenue Recognition Rules</strong>
                    <ul>
                        <li><strong>Gross Revenue:</strong> {rules.gross_revenue}</li>
                        <li><strong>Net Revenue:</strong> {rules.net_revenue}</li>
                        <li><strong>Refunds:</strong> {rules.refunds}</li>
                        <li><strong>Discounts:</strong> {rules.discounts}</li>
                    </ul>
                </div>
            </div>
        </div>
    );
}

export default ReportsOverview;
