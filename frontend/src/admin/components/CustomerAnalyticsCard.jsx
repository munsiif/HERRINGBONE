import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import {
    ResponsiveContainer,
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
} from 'recharts';
import { getDashboardCustomerAnalytics } from '../../api/adminDashboardService';
import { formatDate, formatNumber } from '../../utils/formatters';
import {
    DashboardSkeleton,
    DashboardErrorState,
    DashboardEmptyState,
} from './DashboardWidgetState';
import './CustomerAnalyticsCard.css';

function CustomerAnalyticsCard({ dateRange, customStart, customEnd, refreshKey }) {
    const navigate = useNavigate();
    const [search, setSearch] = useState('');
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
                const params = { range: dateRange };
                if (dateRange === 'custom') {
                    params.start_date = customStart;
                    params.end_date = customEnd;
                }
                if (search.trim()) {
                    params.search = search.trim();
                }
                const res = await getDashboardCustomerAnalytics(params);
                if (!cancelled) setData(res);
            } catch (err) {
                if (!cancelled) {
                    setError(err.response?.data?.error || 'Unable to load customer analytics.');
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        const timer = setTimeout(run, search ? 250 : 0);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [dateRange, customStart, customEnd, search, refreshKey, retryTick]);

    const fetchCustomers = () => setRetryTick((t) => t + 1);

    const summary = data?.summary;
    const hasTrend = Boolean(data?.trend?.some((t) => t.registrations > 0));

    return (
        <section className="customer-analytics-card">
            <div className="customer-analytics-header">
                <div>
                    <span className="section-eyebrow">CLIENTELE INSIGHTS</span>
                    <h2>Customer Analytics</h2>
                </div>

                <button
                    type="button"
                    className="section-link-btn"
                    onClick={() => navigate('/admin/customers')}
                >
                    VIEW ALL CUSTOMERS →
                </button>
            </div>

            {loading && !data ? (
                <DashboardSkeleton rows={5} />
            ) : error ? (
                <DashboardErrorState message={error} onRetry={fetchCustomers} />
            ) : (
                <>
                    {summary && (
                        <div className="customer-metrics-grid">
                            <div className="customer-metric-box">
                                <span>Registered</span>
                                <strong>{formatNumber(summary.total_customers)}</strong>
                            </div>
                            <div className="customer-metric-box">
                                <span>Active</span>
                                <strong>{formatNumber(summary.active_customers)}</strong>
                            </div>
                            <div className="customer-metric-box">
                                <span>New (Period)</span>
                                <strong>{formatNumber(summary.new_customers)}</strong>
                            </div>
                            <div className="customer-metric-box">
                                <span>Returning (2+ Orders)</span>
                                <strong>{formatNumber(summary.returning_customers)}</strong>
                            </div>
                        </div>
                    )}

                    <div className="customer-trend-chart">
                        {!hasTrend ? (
                            <DashboardEmptyState message="No new customer registrations in this period." />
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart
                                    data={data.trend}
                                    margin={{ top: 6, right: 6, left: -20, bottom: 0 }}
                                >
                                    <CartesianGrid stroke="#EDE7DE" strokeDasharray="3 3" />
                                    <XAxis
                                        dataKey="label"
                                        tick={{ fontSize: 9, fill: '#8A8176' }}
                                        stroke="#E7DED1"
                                        interval="preserveStartEnd"
                                    />
                                    <YAxis
                                        allowDecimals={false}
                                        tick={{ fontSize: 9, fill: '#8A8176' }}
                                        stroke="#E7DED1"
                                    />
                                    <Tooltip
                                        formatter={(val) => [formatNumber(val), 'Registrations']}
                                        contentStyle={{
                                            border: '1px solid #E7DED1',
                                            fontSize: 11,
                                        }}
                                    />
                                    <Area
                                        type="monotone"
                                        dataKey="registrations"
                                        stroke="#142B49"
                                        fill="#F3ECE1"
                                        strokeWidth={1.8}
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        )}
                    </div>

                    <div className="customer-recent-section">
                        <div className="customer-recent-toolbar">
                            <span className="customer-recent-title">RECENT CUSTOMERS</span>
                            <div className="customer-search-input">
                                <Search size={13} />
                                <input
                                    type="text"
                                    placeholder="Search name or email..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    aria-label="Search recent customers"
                                />
                            </div>
                        </div>

                        {!data?.recent_customers?.length ? (
                            <DashboardEmptyState message="No customers match your search." />
                        ) : (
                            <div className="customer-recent-list">
                                {data.recent_customers.slice(0, 5).map((cust) => (
                                    <div className="customer-recent-row" key={cust.id}>
                                        <div className="customer-recent-info">
                                            <strong>{cust.name}</strong>
                                            <span>{cust.email}</span>
                                        </div>
                                        <div className="customer-recent-meta">
                                            <span
                                                className={`hb-status-pill ${
                                                    cust.is_active ? 'hb-pay-paid' : 'hb-pay-failed'
                                                }`}
                                            >
                                                {cust.is_active ? 'Active' : 'Blocked'}
                                            </span>
                                            <small>{formatDate(cust.date_joined)}</small>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </>
            )}
        </section>
    );
}

export default CustomerAnalyticsCard;
