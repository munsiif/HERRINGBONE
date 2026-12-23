import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Search } from 'lucide-react';
import { getDashboardOrders } from '../../api/adminDashboardService';
import { formatCurrency, formatDate, formatStatusLabel } from '../../utils/formatters';
import {
    DashboardSkeleton,
    DashboardErrorState,
    DashboardEmptyState,
} from './DashboardWidgetState';
import './RecentOrders.css';

function RecentOrders({ initialOrders, summaryLoading, summaryError, onRetrySummary }) {
    const navigate = useNavigate();
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [sortKey, setSortKey] = useState('newest');
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [hasInteracted, setHasInteracted] = useState(false);

    const displayedOrders = hasInteracted ? orders : (initialOrders || []);

    const fetchFilteredOrders = useCallback(async (q, st, sort) => {
        setLoading(true);
        setError('');
        try {
            const res = await getDashboardOrders({
                search: q,
                status: st,
                sort,
                limit: 8,
            });
            setOrders(res.results || []);
        } catch (err) {
            setError(err.response?.data?.error || 'Unable to load orders.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!hasInteracted) return;
        const timer = setTimeout(() => {
            fetchFilteredOrders(search, statusFilter, sortKey);
        }, 250);
        return () => clearTimeout(timer);
    }, [search, statusFilter, sortKey, hasInteracted, fetchFilteredOrders]);

    const isLoading = (!hasInteracted && summaryLoading) || loading;
    const activeError = !hasInteracted ? summaryError : error;
    const handleRetry = !hasInteracted
        ? onRetrySummary
        : () => fetchFilteredOrders(search, statusFilter, sortKey);

    return (
        <section className="recent-orders">
            <div className="recent-orders-header">
                <div>
                    <span className="section-eyebrow">ORDER MANAGEMENT</span>
                    <h2>Recent Orders</h2>
                </div>

                <button
                    type="button"
                    className="view-all-orders"
                    onClick={() => navigate('/admin/orders')}
                >
                    VIEW ALL ORDERS →
                </button>
            </div>

            <div className="recent-orders-controls">
                <div className="orders-search-box">
                    <Search size={14} />
                    <input
                        type="text"
                        placeholder="Search order ID, customer, or email..."
                        value={search}
                        onChange={(e) => {
                            setHasInteracted(true);
                            setSearch(e.target.value);
                        }}
                        aria-label="Search recent orders"
                    />
                </div>

                <div className="orders-filter-group">
                    <select
                        value={statusFilter}
                        onChange={(e) => {
                            setHasInteracted(true);
                            setStatusFilter(e.target.value);
                        }}
                        aria-label="Filter orders by status"
                    >
                        <option value="all">All Statuses</option>
                        <option value="placed">Pending</option>
                        <option value="confirmed">Processing</option>
                        <option value="shipped">Shipped</option>
                        <option value="out_for_delivery">Out for Delivery</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                        <option value="returned">Returned</option>
                    </select>

                    <select
                        value={sortKey}
                        onChange={(e) => {
                            setHasInteracted(true);
                            setSortKey(e.target.value);
                        }}
                        aria-label="Sort orders"
                    >
                        <option value="newest">Newest First</option>
                        <option value="oldest">Oldest First</option>
                        <option value="amount_desc">Amount: High to Low</option>
                        <option value="amount_asc">Amount: Low to High</option>
                    </select>
                </div>
            </div>

            {isLoading ? (
                <DashboardSkeleton rows={5} />
            ) : activeError ? (
                <DashboardErrorState message={activeError} onRetry={handleRetry} />
            ) : !displayedOrders.length ? (
                <DashboardEmptyState message="No orders match your current filter." />
            ) : (
                <div className="orders-table-wrapper">
                    <table className="orders-table">
                        <thead>
                            <tr>
                                <th>ORDER ID</th>
                                <th>CUSTOMER</th>
                                <th>DATE</th>
                                <th>AMOUNT</th>
                                <th>PAYMENT</th>
                                <th>STATUS</th>
                                <th>ACTION</th>
                            </tr>
                        </thead>

                        <tbody>
                            {displayedOrders.map((order) => (
                                <tr key={order.id}>
                                    <td>{order.order_number || `#${order.id}`}</td>
                                    <td>
                                        <div className="order-customer-cell">
                                            <span>{order.customer_name}</span>
                                        </div>
                                    </td>
                                    <td>{formatDate(order.created_at)}</td>
                                    <td>{formatCurrency(order.total_amount, { decimals: true })}</td>
                                    <td>
                                        <span className={`hb-status-pill hb-pay-${order.payment_status}`}>
                                            {formatStatusLabel(order.payment_status)}
                                        </span>
                                    </td>
                                    <td>
                                        <span className={`hb-status-pill hb-ord-${order.status}`}>
                                            {formatStatusLabel(order.status)}
                                        </span>
                                    </td>
                                    <td>
                                        <button
                                            type="button"
                                            className="order-view-button"
                                            onClick={() => navigate(`/admin/orders/${order.id}`)}
                                            aria-label={`View order ${order.order_number}`}
                                        >
                                            <Eye size={14} />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}

export default RecentOrders;
