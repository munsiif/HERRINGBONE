import { useEffect, useState } from 'react';
import {
    ResponsiveContainer,
    ComposedChart,
    Line,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
} from 'recharts';
import { getDashboardRevenueAnalytics } from '../../api/adminDashboardService';
import { formatCurrency, formatNumber, formatPctChange } from '../../utils/formatters';
import {
    DashboardSkeleton,
    DashboardErrorState,
    DashboardEmptyState,
} from './DashboardWidgetState';
import './SalesOverview.css';

const GRANULARITIES = [
    { key: 'daily', label: 'DAILY' },
    { key: 'weekly', label: 'WEEKLY' },
    { key: 'monthly', label: 'MONTHLY' },
    { key: 'yearly', label: 'YEARLY' },
];

function RevenueTooltip({ active, payload, label }) {
    if (!active || !payload || !payload.length) return null;
    return (
        <div className="sales-tooltip">
            <div className="sales-tooltip-label">{label}</div>
            {payload.map((entry) => (
                <div className="sales-tooltip-row" key={entry.dataKey}>
                    <span style={{ color: entry.color }}>{entry.name}:</span>
                    <strong>
                        {entry.dataKey === 'orders'
                            ? formatNumber(entry.value)
                            : formatCurrency(entry.value, { decimals: true })}
                    </strong>
                </div>
            ))}
        </div>
    );
}

function SalesOverview({ dateRange, customStart, customEnd, refreshKey }) {
    const [granularity, setGranularity] = useState('daily');
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [retryTick, setRetryTick] = useState(0);

    useEffect(() => {
        if (dateRange === 'custom' && (!customStart || !customEnd)) return;
        let cancelled = false;

        const run = async () => {
            setLoading(true);
            setError('');
            try {
                const params = { range: dateRange, granularity };
                if (dateRange === 'custom') {
                    params.start_date = customStart;
                    params.end_date = customEnd;
                }
                const res = await getDashboardRevenueAnalytics(params);
                if (!cancelled) setData(res);
            } catch (err) {
                if (!cancelled) {
                    setError(err.response?.data?.error || 'Unable to load revenue analytics.');
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        run();
        return () => {
            cancelled = true;
        };
    }, [dateRange, customStart, customEnd, granularity, refreshKey, retryTick]);

    const fetchRevenue = () => setRetryTick((t) => t + 1);

    const revChange = formatPctChange(data?.comparison?.net_revenue_pct);
    const ordersChange = formatPctChange(data?.comparison?.orders_pct);
    const hasActivity = Boolean(
        data?.series?.some((p) => p.net_revenue > 0 || p.gross_sales > 0 || p.orders > 0)
    );

    return (
        <section className="sales-overview">
            <div className="sales-overview-header">
                <div>
                    <span className="section-eyebrow">REVENUE & ORDER ANALYTICS</span>
                    <h2>Sales Overview</h2>
                </div>

                <div className="sales-period-filters" role="group" aria-label="Chart granularity">
                    {GRANULARITIES.map((g) => (
                        <button
                            key={g.key}
                            type="button"
                            className={granularity === g.key ? 'active' : ''}
                            onClick={() => setGranularity(g.key)}
                        >
                            {g.label}
                        </button>
                    ))}
                </div>
            </div>

            {data && !loading && !error && (
                <div className="sales-breakdown-strip">
                    <div className="sales-breakdown-item">
                        <span>NET PAID REVENUE</span>
                        <strong>{formatCurrency(data.totals.net_revenue)}</strong>
                        <small className={`delta-${revChange.direction}`}>{revChange.text}</small>
                    </div>
                    <div className="sales-breakdown-item">
                        <span>GROSS SALES</span>
                        <strong>{formatCurrency(data.totals.gross_sales)}</strong>
                        <small>Placed &amp; non-failed orders</small>
                    </div>
                    <div className="sales-breakdown-item">
                        <span>REFUNDED</span>
                        <strong>{formatCurrency(data.totals.refunded_amount)}</strong>
                        <small>Excluded from net revenue</small>
                    </div>
                    <div className="sales-breakdown-item">
                        <span>ELIGIBLE ORDERS</span>
                        <strong>{formatNumber(data.totals.orders)}</strong>
                        <small className={`delta-${ordersChange.direction}`}>{ordersChange.text}</small>
                    </div>
                </div>
            )}

            <div className="sales-chart">
                {loading ? (
                    <DashboardSkeleton variant="chart" />
                ) : error ? (
                    <DashboardErrorState message={error} onRetry={fetchRevenue} />
                ) : !data?.series?.length || !hasActivity ? (
                    <DashboardEmptyState message="No sales or order volume recorded in this date range." />
                ) : (
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={data.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                            <CartesianGrid stroke="#EDE7DE" strokeDasharray="3 3" />
                            <XAxis
                                dataKey="label"
                                tick={{ fontSize: 10, fill: '#8A8176' }}
                                stroke="#E7DED1"
                                interval="preserveStartEnd"
                            />
                            <YAxis
                                yAxisId="left"
                                tick={{ fontSize: 10, fill: '#8A8176' }}
                                stroke="#E7DED1"
                                tickFormatter={(val) => `₹${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`}
                            />
                            <YAxis
                                yAxisId="right"
                                orientation="right"
                                allowDecimals={false}
                                tick={{ fontSize: 10, fill: '#A18B6D' }}
                                stroke="#E7DED1"
                            />
                            <Tooltip content={<RevenueTooltip />} />
                            <Legend wrapperStyle={{ fontSize: 11 }} />

                            <Bar
                                yAxisId="right"
                                dataKey="orders"
                                name="Orders"
                                fill="#E7DED1"
                                barSize={16}
                            />
                            <Line
                                yAxisId="left"
                                type="monotone"
                                dataKey="gross_sales"
                                name="Gross Sales"
                                stroke="#C5A77B"
                                strokeWidth={1.75}
                                dot={false}
                            />
                            <Line
                                yAxisId="left"
                                type="monotone"
                                dataKey="net_revenue"
                                name="Net Revenue"
                                stroke="#142B49"
                                strokeWidth={2.25}
                                dot={{ r: 2, fill: '#142B49' }}
                                activeDot={{ r: 4 }}
                            />
                        </ComposedChart>
                    </ResponsiveContainer>
                )}
            </div>
        </section>
    );
}

export default SalesOverview;
