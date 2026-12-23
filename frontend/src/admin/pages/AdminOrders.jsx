import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search, Eye, RotateCcw } from 'lucide-react';
import { getAdminOrders, getAdminReturns } from '../../api/adminOrderService';
import './AdminOrders.css';

function AdminOrders() {
    const [activeTab, setActiveTab] = useState('orders');

    // Orders state
    const [orders, setOrders] = useState([]);
    const [ordersCount, setOrdersCount] = useState(0);
    const [ordersPage, setOrdersPage] = useState(1);
    const [ordersLoading, setOrdersLoading] = useState(true);
    const [ordersError, setOrdersError] = useState('');

    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [sortBy, setSortBy] = useState('newest');

    // Returns state
    const [returns, setReturns] = useState([]);
    const [returnsCount, setReturnsCount] = useState(0);
    const [returnsPage, setReturnsPage] = useState(1);
    const [returnsLoading, setReturnsLoading] = useState(false);
    const [returnsError, setReturnsError] = useState('');
    const [returnStatusFilter, setReturnStatusFilter] = useState('all');
    const [returnSearch, setReturnSearch] = useState('');

    const loadOrders = useCallback(async () => {
        try {
            setOrdersLoading(true);
            setOrdersError('');
            const params = {
                page: ordersPage,
                sort: sortBy,
            };
            if (search.trim()) params.search = search.trim();
            if (statusFilter !== 'all') params.status = statusFilter;
            if (paymentStatusFilter !== 'all') params.payment_status = paymentStatusFilter;
            if (dateFrom) params.date_from = dateFrom;
            if (dateTo) params.date_to = dateTo;

            const data = await getAdminOrders(params);
            setOrders(data.results || []);
            setOrdersCount(data.count || 0);
        } catch (err) {
            setOrdersError(err.response?.data?.error || 'Failed to load orders.');
        } finally {
            setOrdersLoading(false);
        }
    }, [ordersPage, search, statusFilter, paymentStatusFilter, dateFrom, dateTo, sortBy]);

    const loadReturns = useCallback(async () => {
        try {
            setReturnsLoading(true);
            setReturnsError('');
            const params = { page: returnsPage };
            if (returnStatusFilter !== 'all') params.status = returnStatusFilter;
            if (returnSearch.trim()) params.search = returnSearch.trim();

            const data = await getAdminReturns(params);
            setReturns(data.results || []);
            setReturnsCount(data.count || 0);
        } catch (err) {
            setReturnsError(err.response?.data?.error || 'Failed to load return requests.');
        } finally {
            setReturnsLoading(false);
        }
    }, [returnsPage, returnStatusFilter, returnSearch]);

    useEffect(() => {
        if (activeTab === 'orders') {
            loadOrders();
        } else {
            loadReturns();
        }
    }, [activeTab, loadOrders, loadReturns]);

    const formatDate = (iso) =>
        iso
            ? new Date(iso).toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
              })
            : '—';

    const ordersTotalPages = Math.max(1, Math.ceil(ordersCount / 10));
    const returnsTotalPages = Math.max(1, Math.ceil(returnsCount / 10));

    return (
        <div className="admin-ops-page">
            <div className="admin-ops-header">
                <div>
                    <h1>Order &amp; Return Management</h1>
                    <p>Monitor customer orders, enforce fulfillment transitions, and process return inspections.</p>
                </div>
            </div>

            <div className="admin-ops-tabs">
                <button
                    type="button"
                    className={`admin-ops-tab ${activeTab === 'orders' ? 'active' : ''}`}
                    onClick={() => setActiveTab('orders')}
                >
                    Orders ({ordersCount})
                </button>
                <button
                    type="button"
                    className={`admin-ops-tab ${activeTab === 'returns' ? 'active' : ''}`}
                    onClick={() => setActiveTab('returns')}
                >
                    Return Requests ({returnsCount})
                </button>
            </div>

            {activeTab === 'orders' && (
                <>
                    <div className="admin-ops-toolbar">
                        <div className="admin-ops-search">
                            <Search size={15} />
                            <input
                                type="text"
                                placeholder="Search by Order ID, customer name, or email..."
                                value={search}
                                onChange={(e) => {
                                    setOrdersPage(1);
                                    setSearch(e.target.value);
                                }}
                            />
                        </div>

                        <select
                            className="admin-ops-select"
                            value={statusFilter}
                            onChange={(e) => {
                                setOrdersPage(1);
                                setStatusFilter(e.target.value);
                            }}
                        >
                            <option value="all">All Order Statuses</option>
                            <option value="pending_payment">Pending Payment</option>
                            <option value="placed">Pending (COD)</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="shipped">Shipped</option>
                            <option value="out_for_delivery">Out for Delivery</option>
                            <option value="delivered">Delivered</option>
                            <option value="cancelled">Cancelled</option>
                        </select>

                        <select
                            className="admin-ops-select"
                            value={paymentStatusFilter}
                            onChange={(e) => {
                                setOrdersPage(1);
                                setPaymentStatusFilter(e.target.value);
                            }}
                        >
                            <option value="all">All Payment Statuses</option>
                            <option value="pending">Pending</option>
                            <option value="paid">Paid</option>
                            <option value="failed">Failed</option>
                            <option value="refund_pending">Refund Pending</option>
                            <option value="refunded">Refunded</option>
                        </select>

                        <input
                            type="date"
                            className="admin-ops-date"
                            title="From Date"
                            value={dateFrom}
                            onChange={(e) => {
                                setOrdersPage(1);
                                setDateFrom(e.target.value);
                            }}
                        />
                        <input
                            type="date"
                            className="admin-ops-date"
                            title="To Date"
                            value={dateTo}
                            onChange={(e) => {
                                setOrdersPage(1);
                                setDateTo(e.target.value);
                            }}
                        />

                        <select
                            className="admin-ops-select"
                            value={sortBy}
                            onChange={(e) => {
                                setOrdersPage(1);
                                setSortBy(e.target.value);
                            }}
                        >
                            <option value="newest">Newest First</option>
                            <option value="oldest">Oldest First</option>
                            <option value="amount_desc">Highest Amount</option>
                            <option value="amount_asc">Lowest Amount</option>
                        </select>
                    </div>

                    {ordersError && <div className="admin-ops-alert">{ordersError}</div>}

                    <div className="admin-ops-card">
                        {ordersLoading ? (
                            <div className="admin-ops-state">Loading orders...</div>
                        ) : orders.length === 0 ? (
                            <div className="admin-ops-state">No orders match the current filters.</div>
                        ) : (
                            <table className="admin-ops-table">
                                <thead>
                                    <tr>
                                        <th>Order ID</th>
                                        <th>Date</th>
                                        <th>Customer</th>
                                        <th>Items</th>
                                        <th>Total</th>
                                        <th>Payment</th>
                                        <th>Order Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {orders.map((ord) => (
                                        <tr key={ord.id}>
                                            <td>
                                                <strong>{ord.order_number}</strong>
                                                <span className="admin-ops-muted">
                                                    {ord.payment_method_label}
                                                </span>
                                            </td>
                                            <td>{formatDate(ord.created_at)}</td>
                                            <td>
                                                <strong>{ord.customer_name}</strong>
                                                <span className="admin-ops-muted">{ord.customer_email}</span>
                                                {ord.customer_phone && (
                                                    <span className="admin-ops-muted">{ord.customer_phone}</span>
                                                )}
                                            </td>
                                            <td>{ord.item_count}</td>
                                            <td>
                                                <strong>₹{Number(ord.total_amount).toLocaleString('en-IN')}</strong>
                                            </td>
                                            <td>
                                                <span className={`hb-badge hb-badge-${ord.payment_status}`}>
                                                    {ord.payment_status_label}
                                                </span>
                                            </td>
                                            <td>
                                                <span className={`hb-badge hb-badge-${ord.status}`}>
                                                    {ord.status_label}
                                                </span>
                                            </td>
                                            <td>
                                                <Link
                                                    to={`/admin/orders/${ord.id}`}
                                                    className="admin-ops-btn admin-ops-btn-outline"
                                                >
                                                    <Eye size={13} />
                                                    <span>View</span>
                                                </Link>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}

                        {ordersCount > 0 && (
                            <div className="admin-ops-pagination">
                                <span>
                                    Page {ordersPage} of {ordersTotalPages} ({ordersCount} orders)
                                </span>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    <button
                                        type="button"
                                        className="admin-ops-btn admin-ops-btn-outline"
                                        disabled={ordersPage <= 1}
                                        onClick={() => setOrdersPage((p) => p - 1)}
                                    >
                                        Previous
                                    </button>
                                    <button
                                        type="button"
                                        className="admin-ops-btn admin-ops-btn-outline"
                                        disabled={ordersPage >= ordersTotalPages}
                                        onClick={() => setOrdersPage((p) => p + 1)}
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </>
            )}

            {activeTab === 'returns' && (
                <>
                    <div className="admin-ops-toolbar">
                        <div className="admin-ops-search">
                            <Search size={15} />
                            <input
                                type="text"
                                placeholder="Search returns by Order ID, customer email, or reason..."
                                value={returnSearch}
                                onChange={(e) => {
                                    setReturnsPage(1);
                                    setReturnSearch(e.target.value);
                                }}
                            />
                        </div>

                        <select
                            className="admin-ops-select"
                            value={returnStatusFilter}
                            onChange={(e) => {
                                setReturnsPage(1);
                                setReturnStatusFilter(e.target.value);
                            }}
                        >
                            <option value="all">All Return Statuses</option>
                            <option value="requested">Requested</option>
                            <option value="approved">Approved (Awaiting Receipt)</option>
                            <option value="rejected">Rejected</option>
                            <option value="completed">Completed</option>
                        </select>
                    </div>

                    {returnsError && <div className="admin-ops-alert">{returnsError}</div>}

                    <div className="admin-ops-card">
                        {returnsLoading ? (
                            <div className="admin-ops-state">Loading return requests...</div>
                        ) : returns.length === 0 ? (
                            <div className="admin-ops-state">No return requests found.</div>
                        ) : (
                            <table className="admin-ops-table">
                                <thead>
                                    <tr>
                                        <th>Return #</th>
                                        <th>Order</th>
                                        <th>Customer</th>
                                        <th>Items</th>
                                        <th>Reason</th>
                                        <th>Requested</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {returns.map((ret) => (
                                        <tr key={ret.id}>
                                            <td>
                                                <strong>RET-{ret.id}</strong>
                                            </td>
                                            <td>
                                                <Link to={`/admin/orders/${ret.order_id}`}>
                                                    <strong>{ret.order_number}</strong>
                                                </Link>
                                            </td>
                                            <td>
                                                <strong>{ret.customer_name}</strong>
                                                <span className="admin-ops-muted">{ret.customer_email}</span>
                                            </td>
                                            <td>
                                                {ret.items?.map((it) => (
                                                    <div key={it.id} style={{ fontSize: '12px' }}>
                                                        {it.product_name} × {it.quantity}
                                                    </div>
                                                ))}
                                            </td>
                                            <td style={{ maxWidth: '220px' }}>{ret.reason}</td>
                                            <td>{formatDate(ret.requested_at)}</td>
                                            <td>
                                                <span className={`hb-badge hb-badge-${ret.status}`}>
                                                    {ret.status_label}
                                                </span>
                                            </td>
                                            <td>
                                                <Link
                                                    to={`/admin/orders/${ret.order_id}`}
                                                    className="admin-ops-btn admin-ops-btn-outline"
                                                >
                                                    <RotateCcw size={13} />
                                                    <span>Manage</span>
                                                </Link>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}

                        {returnsCount > 0 && (
                            <div className="admin-ops-pagination">
                                <span>
                                    Page {returnsPage} of {returnsTotalPages} ({returnsCount} requests)
                                </span>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    <button
                                        type="button"
                                        className="admin-ops-btn admin-ops-btn-outline"
                                        disabled={returnsPage <= 1}
                                        onClick={() => setReturnsPage((p) => p - 1)}
                                    >
                                        Previous
                                    </button>
                                    <button
                                        type="button"
                                        className="admin-ops-btn admin-ops-btn-outline"
                                        disabled={returnsPage >= returnsTotalPages}
                                        onClick={() => setReturnsPage((p) => p + 1)}
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}

export default AdminOrders;
