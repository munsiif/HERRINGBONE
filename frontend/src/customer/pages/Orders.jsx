import { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Package, Search, X } from 'lucide-react';
import { fetchOrders } from '../../api/checkoutService';
import CustomerSidebar from '../components/CustomerSidebar';
import './Profile.css';
import './Orders.css';

const FILTER_TABS = [
    { key: 'all', label: 'ALL ORDERS' },
    { key: 'pending', label: 'PENDING' },
    { key: 'confirmed', label: 'CONFIRMED' },
    { key: 'shipped', label: 'SHIPPED' },
    { key: 'out_for_delivery', label: 'OUT FOR DELIVERY' },
    { key: 'delivered', label: 'DELIVERED' },
    { key: 'cancelled', label: 'CANCELLED' },
];

const FALLBACK_IMG = 'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=300';

function Orders() {
    const [allOrders, setAllOrders] = useState([]);
    const [statusFilter, setStatusFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                setLoading(true);
                setError('');
                const data = await fetchOrders();
                if (active) setAllOrders(data);
            } catch {
                if (active) setError('Failed to load your order history.');
            } finally {
                if (active) setLoading(false);
            }
        })();
        return () => {
            active = false;
        };
    }, []);

    const counts = useMemo(() => {
        const map = {
            all: allOrders.length,
            pending: 0,
            confirmed: 0,
            shipped: 0,
            out_for_delivery: 0,
            delivered: 0,
            cancelled: 0,
        };
        allOrders.forEach((o) => {
            if (o.status === 'placed' || o.status === 'pending_payment') {
                map.pending += 1;
            } else if (map[o.status] !== undefined) {
                map[o.status] += 1;
            }
        });
        return map;
    }, [allOrders]);

    const visibleOrders = useMemo(() => {
        return allOrders.filter((order) => {
            if (statusFilter !== 'all') {
                if (statusFilter === 'pending') {
                    if (order.status !== 'placed' && order.status !== 'pending_payment') return false;
                } else if (order.status !== statusFilter) {
                    return false;
                }
            }

            if (searchQuery.trim()) {
                const q = searchQuery.trim().toLowerCase();
                const matchesId =
                    order.order_number?.toLowerCase().includes(q) ||
                    String(order.id).includes(q);
                const matchesItem = order.items?.some((item) =>
                    item.product_name.toLowerCase().includes(q)
                );
                const matchesStatus = order.status_label?.toLowerCase().includes(q);
                return matchesId || matchesItem || matchesStatus;
            }

            return true;
        });
    }, [allOrders, statusFilter, searchQuery]);

    const formatOrderDate = (iso) =>
        new Date(iso)
            .toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'long',
                year: 'numeric',
            })
            .toUpperCase();

    return (
        <div className="hb-orders-shell">
            <header className="hb-orders-hero">
                <div className="hb-orders-hero-inner">
                    <nav className="hb-orders-crumb">
                        <Link to="/">HOME</Link>
                        <span>/</span>
                        <Link to="/profile">ACCOUNT</Link>
                        <span>/</span>
                        <strong>MY ORDERS</strong>
                    </nav>
                    <h1>MY ORDERS</h1>
                    <p>View and manage your purchase history.</p>
                </div>
            </header>

            <div className="hb-account-container">
                <CustomerSidebar orderCount={allOrders.length} />

                <main className="hb-orders-main">
                    <div className="hb-orders-filter-box">
                        <div className="hb-orders-tabs">
                            {FILTER_TABS.map((tab) => (
                                <button
                                    key={tab.key}
                                    type="button"
                                    className={`hb-orders-tab ${statusFilter === tab.key ? 'active' : ''}`}
                                    onClick={() => setStatusFilter(tab.key)}
                                >
                                    {tab.label} ({counts[tab.key] ?? 0})
                                </button>
                            ))}
                        </div>

                        <div className="hb-orders-search-row">
                            <Search size={14} />
                            <input
                                type="text"
                                placeholder="Search by order ID or garment name..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    className="hb-orders-search-clear"
                                    onClick={() => setSearchQuery('')}
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>
                    </div>

                    {error && <div className="hb-auth-alert">{error}</div>}

                    {loading ? (
                        <div className="hb-orders-state">Loading your orders...</div>
                    ) : visibleOrders.length === 0 ? (
                        <div className="hb-orders-empty">
                            <Package size={30} />
                            <h3>No Orders Found</h3>
                            <p>
                                {searchQuery || statusFilter !== 'all'
                                    ? 'No orders match your selected filter or search query.'
                                    : 'You have not placed any orders yet.'}
                            </p>
                            {searchQuery || statusFilter !== 'all' ? (
                                <button
                                    type="button"
                                    className="hb-orders-view-btn"
                                    onClick={() => {
                                        setSearchQuery('');
                                        setStatusFilter('all');
                                    }}
                                >
                                    RESET FILTERS
                                </button>
                            ) : (
                                <Link to="/shop" className="hb-orders-view-btn">
                                    EXPLORE COLLECTION
                                </Link>
                            )}
                        </div>
                    ) : (
                        <div className="hb-orders-cards">
                            {visibleOrders.map((order) => {
                                const firstItem = order.items?.[0];
                                const extraCount = (order.items?.length || 0) - 1;
                                const variantLine = [
                                    firstItem?.selected_color,
                                    firstItem?.selected_size ? `Size ${firstItem.selected_size}` : '',
                                    firstItem ? `Qty: ${firstItem.quantity}` : '',
                                ]
                                    .filter(Boolean)
                                    .join(' · ');

                                return (
                                    <article key={order.id} className="hb-order-card">
                                        <div className="hb-order-card-head">
                                            <div className="hb-order-meta">
                                                <strong>ORDER: #{order.order_number}</strong>
                                                <span>·</span>
                                                <span>DATE: {formatOrderDate(order.created_at)}</span>
                                            </div>

                                            <div className="hb-order-head-badges">
                                                <span className={`hb-order-badge badge-${order.status}`}>
                                                    {order.status_label}
                                                </span>
                                                {order.return_status && order.return_status !== 'none' && (
                                                    <span className="hb-order-badge badge-return">
                                                        {order.return_status_label}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="hb-order-card-body">
                                            <img
                                                src={firstItem?.image_url || FALLBACK_IMG}
                                                alt={firstItem?.product_name || 'Garment'}
                                                className="hb-order-thumb"
                                                onError={(e) => {
                                                    e.currentTarget.onerror = null;
                                                    e.currentTarget.src = FALLBACK_IMG;
                                                }}
                                            />

                                            <div className="hb-order-info">
                                                <h2>
                                                    {firstItem?.product_name || 'Herringbone Order'}
                                                    {extraCount > 0 && (
                                                        <span className="hb-order-more">
                                                            {' '}
                                                            +{extraCount} more{' '}
                                                            {extraCount === 1 ? 'item' : 'items'}
                                                        </span>
                                                    )}
                                                </h2>
                                                {variantLine && (
                                                    <p className="hb-order-variant">{variantLine}</p>
                                                )}
                                                <div className="hb-order-price">
                                                    Total: ₹{Number(order.total_amount).toLocaleString('en-IN')}
                                                </div>
                                            </div>

                                            <Link
                                                to={`/orders/${order.id}`}
                                                className="hb-orders-view-btn"
                                            >
                                                VIEW DETAILS
                                            </Link>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
}

export default Orders;