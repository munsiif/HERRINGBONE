import { useNavigate } from 'react-router-dom';
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Cell,
} from 'recharts';
import { formatNumber } from '../../utils/formatters';
import {
    DashboardSkeleton,
    DashboardErrorState,
    DashboardEmptyState,
} from './DashboardWidgetState';
import './OrderStatusOverview.css';

const BAR_COLORS = {
    placed: '#C5A77B',
    confirmed: '#2B4C7E',
    shipped: '#142B49',
    out_for_delivery: '#466A4A',
    delivered: '#3E6142',
    cancelled: '#9E4738',
    returned: '#8A8176',
};

function OrderStatusOverview({ distribution, totalOrders, loading, error, onRetry }) {
    const navigate = useNavigate();
    const hasOrders = Boolean(distribution?.some((d) => d.count > 0));

    return (
        <section className="order-status-overview">
            <div className="order-status-header">
                <div>
                    <span className="section-eyebrow">FULFILLMENT PIPELINE</span>
                    <h2>Order Status Distribution</h2>
                </div>

                <button
                    type="button"
                    className="section-link-btn"
                    onClick={() => navigate('/admin/orders')}
                >
                    MANAGE ORDERS →
                </button>
            </div>

            {loading ? (
                <DashboardSkeleton variant="chart" />
            ) : error ? (
                <DashboardErrorState message={error} onRetry={onRetry} />
            ) : !hasOrders ? (
                <DashboardEmptyState message="No orders placed yet." />
            ) : (
                <>
                    <div className="order-status-pills">
                        <div className="order-status-pill">
                            <span>Total Orders</span>
                            <strong>{formatNumber(totalOrders)}</strong>
                        </div>
                        {distribution.map((item) => (
                            <div className="order-status-pill" key={item.key}>
                                <span>{item.label}</span>
                                <strong>{formatNumber(item.count)}</strong>
                            </div>
                        ))}
                    </div>

                    <div className="order-status-chart">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                data={distribution}
                                margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
                            >
                                <CartesianGrid stroke="#EDE7DE" strokeDasharray="3 3" />
                                <XAxis
                                    dataKey="label"
                                    tick={{ fontSize: 9, fill: '#8A8176' }}
                                    stroke="#E7DED1"
                                    interval={0}
                                    angle={-15}
                                    textAnchor="end"
                                    height={44}
                                />
                                <YAxis
                                    allowDecimals={false}
                                    tick={{ fontSize: 10, fill: '#8A8176' }}
                                    stroke="#E7DED1"
                                />
                                <Tooltip
                                    formatter={(val) => [formatNumber(val), 'Orders']}
                                    contentStyle={{
                                        border: '1px solid #E7DED1',
                                        fontSize: 11,
                                    }}
                                />
                                <Bar dataKey="count" barSize={26}>
                                    {distribution.map((entry) => (
                                        <Cell
                                            key={entry.key}
                                            fill={BAR_COLORS[entry.key] || '#142B49'}
                                        />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </>
            )}
        </section>
    );
}

export default OrderStatusOverview;
