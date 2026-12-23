import {
    Bar,
    BarChart,
    CartesianGrid,
    ComposedChart,
    Legend,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { formatCurrency } from '../../../../utils/formatters';
import { CHART_COLORS, ChartTooltip, KpiCard, ReportEmpty, ReportError, ReportSkeleton } from './ReportsUI';

const GRANULARITIES = ['daily', 'weekly', 'monthly', 'yearly'];

function SalesReports({ data, loading, error, onRetry, granularity, onGranularityChange }) {
    if (loading) return <ReportSkeleton />;
    if (error) return <ReportError message={error} onRetry={onRetry} />;
    if (!data) return <ReportEmpty />;

    const s = data.summary || {};
    const prev = data.previous_summary || {};
    const series = data.series || [];
    const monthly = data.monthly_distribution || [];

    return (
        <div className="reports-section-stack">
            <div className="reports-kpi-grid">
                <KpiCard
                    label="Total Sales Revenue (Net)"
                    value={s.net_sales}
                    isMoney
                    previousValue={prev.net_sales}
                    pctChange={s.growth_pct}
                    note="Paid, non-cancelled orders"
                />
                <KpiCard
                    label="Gross Sales"
                    value={s.gross_sales}
                    isMoney
                    previousValue={prev.gross_sales}
                    pctChange={s.gross_growth_pct}
                />
                <KpiCard
                    label="Successful Orders"
                    value={s.successful_orders}
                    previousValue={prev.eligible_orders}
                    pctChange={s.orders_growth_pct}
                    note={`${s.eligible_orders} eligible orders total`}
                />
                <KpiCard
                    label="Average Order Value"
                    value={s.average_order_value}
                    isMoney
                    previousValue={prev.average_order_value}
                    pctChange={s.aov_growth_pct}
                />
            </div>

            <div className="reports-card">
                <div className="reports-card-header">
                    <div>
                        <h3 className="reports-card-title">Revenue Over Time</h3>
                        <p className="reports-card-subtitle">Track gross and net sales revenue with live period filtering.</p>
                    </div>
                    <div className="reports-segmented" role="group" aria-label="Sales granularity">
                        {GRANULARITIES.map((g) => (
                            <button
                                key={g}
                                type="button"
                                className={granularity === g ? 'is-active' : ''}
                                onClick={() => onGranularityChange(g)}
                            >
                                {g}
                            </button>
                        ))}
                    </div>
                </div>
                {series.length === 0 ? (
                    <ReportEmpty />
                ) : (
                    <div className="reports-chart-wrap">
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={series} margin={{ top: 10, right: 16, left: 6, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DD" vertical={false} />
                                <XAxis dataKey="label" tick={{ fill: '#82796E', fontSize: 11 }} axisLine={false} tickLine={false} />
                                <YAxis tick={{ fill: '#82796E', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => formatCurrency(v)} width={82} />
                                <Tooltip content={<ChartTooltip currencyKeys={['net_sales', 'gross_sales']} />} />
                                <Legend wrapperStyle={{ fontSize: 11.5 }} />
                                <Line type="monotone" dataKey="net_sales" name="Net Sales" stroke={CHART_COLORS.navy} strokeWidth={2.4} dot={{ r: 2.5 }} />
                                <Line type="monotone" dataKey="gross_sales" name="Gross Sales" stroke={CHART_COLORS.gold} strokeWidth={2} strokeDasharray="4 3" dot={false} />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </div>

            <div className="reports-grid-2">
                <div className="reports-card">
                    <div className="reports-card-header">
                        <div>
                            <h3 className="reports-card-title">Orders Over Time</h3>
                            <p className="reports-card-subtitle">Eligible vs paid order volume per bucket.</p>
                        </div>
                    </div>
                    <div className="reports-chart-wrap is-sm">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={series} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DD" vertical={false} />
                                <XAxis dataKey="label" tick={{ fill: '#82796E', fontSize: 10.5 }} axisLine={false} tickLine={false} />
                                <YAxis allowDecimals={false} tick={{ fill: '#82796E', fontSize: 11 }} axisLine={false} tickLine={false} />
                                <Tooltip content={<ChartTooltip />} />
                                <Legend wrapperStyle={{ fontSize: 11 }} />
                                <Bar dataKey="orders" name="Eligible Orders" fill={CHART_COLORS.sand} radius={[2, 2, 0, 0]} />
                                <Bar dataKey="paid_orders" name="Paid Orders" fill={CHART_COLORS.navy} radius={[2, 2, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="reports-card">
                    <div className="reports-card-header">
                        <div>
                            <h3 className="reports-card-title">Revenue vs Orders Comparison</h3>
                            <p className="reports-card-subtitle">Dual-axis comparison of revenue and order count.</p>
                        </div>
                    </div>
                    <div className="reports-chart-wrap is-sm">
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={series} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DD" vertical={false} />
                                <XAxis dataKey="label" tick={{ fill: '#82796E', fontSize: 10.5 }} axisLine={false} tickLine={false} />
                                <YAxis yAxisId="left" tick={{ fill: '#82796E', fontSize: 10.5 }} axisLine={false} tickLine={false} tickFormatter={(v) => formatCurrency(v)} width={76} />
                                <YAxis yAxisId="right" orientation="right" allowDecimals={false} tick={{ fill: '#82796E', fontSize: 10.5 }} axisLine={false} tickLine={false} width={36} />
                                <Tooltip content={<ChartTooltip currencyKeys={['net_sales']} />} />
                                <Legend wrapperStyle={{ fontSize: 11 }} />
                                <Bar yAxisId="right" dataKey="orders" name="Orders" fill={CHART_COLORS.gold} radius={[2, 2, 0, 0]} />
                                <Line yAxisId="left" type="monotone" dataKey="net_sales" name="Net Sales" stroke={CHART_COLORS.navy} strokeWidth={2.2} dot={false} />
                            </ComposedChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            <div className="reports-card">
                <div className="reports-card-header">
                    <div>
                        <h3 className="reports-card-title">Sales Distribution by Month (Year to Date)</h3>
                        <p className="reports-card-subtitle">Monthly net sales progression for the reporting year.</p>
                    </div>
                </div>
                <div className="reports-chart-wrap is-sm">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={monthly} margin={{ top: 8, right: 16, left: 6, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DD" vertical={false} />
                            <XAxis dataKey="label" tick={{ fill: '#82796E', fontSize: 11 }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fill: '#82796E', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => formatCurrency(v)} width={82} />
                            <Tooltip content={<ChartTooltip currencyKeys={['net_sales', 'gross_sales']} />} />
                            <Bar dataKey="net_sales" name="Net Sales" fill={CHART_COLORS.navy} radius={[2, 2, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>
        </div>
    );
}

export default SalesReports;
