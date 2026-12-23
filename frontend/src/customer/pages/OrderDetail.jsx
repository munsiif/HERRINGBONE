import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
    ShieldCheck,
    ArrowLeft,
    FileDown,
    XCircle,
    RotateCcw,
    MapPin,
    CreditCard,
    Check,
    AlertTriangle,
    X,
} from 'lucide-react';
import {
    fetchOrderDetail,
    cancelOrder,
    requestOrderReturn,
    downloadOrderInvoice,
} from '../../api/checkoutService';
import CustomerSidebar from '../components/CustomerSidebar';
import './Profile.css';
import './Orders.css';

const TRACKING_STEPS = [
    { key: 'placed', label: 'Pending' },
    { key: 'confirmed', label: 'Confirmed' },
    { key: 'shipped', label: 'Shipped' },
    { key: 'out_for_delivery', label: 'Out for Delivery' },
    { key: 'delivered', label: 'Delivered' },
];

function OrderDetail() {
    const { orderId } = useParams();
    const navigate = useNavigate();

    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [downloading, setDownloading] = useState(false);

    // Cancel modal state
    const [showCancelModal, setShowCancelModal] = useState(false);
    const [cancelReason, setCancelReason] = useState('');
    const [cancelling, setCancelling] = useState(false);

    // Return modal state
    const [showReturnModal, setShowReturnModal] = useState(false);
    const [returnReason, setReturnReason] = useState('');
    const [returnError, setReturnError] = useState('');
    const [submittingReturn, setSubmittingReturn] = useState(false);

    const loadOrder = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const data = await fetchOrderDetail(orderId);
            setOrder(data);
        } catch {
            setError('Unable to load order details.');
        } finally {
            setLoading(false);
        }
    }, [orderId]);

    useEffect(() => {
        loadOrder();
    }, [loadOrder]);

    const handleDownloadPdf = async () => {
        if (!order) return;
        setDownloading(true);
        try {
            await downloadOrderInvoice(order.id, order.order_number);
        } catch {
            setError('Failed to download PDF invoice.');
        } finally {
            setDownloading(false);
        }
    };

    const handleConfirmCancel = async (e) => {
        e.preventDefault();
        setCancelling(true);
        setError('');
        setSuccessMsg('');
        try {
            const res = await cancelOrder(order.id, cancelReason);
            setOrder(res.order);
            setShowCancelModal(false);
            setCancelReason('');
            setSuccessMsg('Your order has been cancelled and stock has been restored.');
        } catch (err) {
            setError(err.response?.data?.error || 'Could not cancel this order.');
            setShowCancelModal(false);
        } finally {
            setCancelling(false);
        }
    };

    const handleConfirmReturn = async (e) => {
        e.preventDefault();
        if (returnReason.trim().length < 5) {
            setReturnError('Please provide a clear reason (at least 5 characters) for your return.');
            return;
        }
        setSubmittingReturn(true);
        setReturnError('');
        setError('');
        setSuccessMsg('');
        try {
            const res = await requestOrderReturn(order.id, returnReason.trim());
            setOrder(res.order);
            setShowReturnModal(false);
            setReturnReason('');
            setSuccessMsg('Your return request has been submitted for review.');
        } catch (err) {
            setReturnError(err.response?.data?.error || 'Could not submit return request.');
        } finally {
            setSubmittingReturn(false);
        }
    };

    const getActiveStepIndex = (status) => {
        if (status === 'pending_payment') return 0;
        return TRACKING_STEPS.findIndex((s) => s.key === status);
    };

    const formatDateTime = (iso) =>
        new Date(iso).toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });

    return (
        <div className="hb-account-page">
            <div className="hb-auth-topbar">
                <div className="hb-auth-breadcrumbs">
                    <Link to="/">HOME</Link>
                    <span>/</span>
                    <Link to="/orders">MY ORDERS</Link>
                    <span>/</span>
                    <strong>{order ? order.order_number : `ORDER #${orderId}`}</strong>
                </div>
                <div className="hb-auth-protocol">
                    <ShieldCheck size={13} />
                    <span>ORDER DOSSIER</span>
                </div>
            </div>

            <div className="hb-account-container">
                <CustomerSidebar />

                <section className="hb-account-card">
                    <div className="hb-ord-back-row">
                        <Link to="/orders" className="hb-ord-back-link">
                            <ArrowLeft size={14} />
                            <span>BACK TO ALL ORDERS</span>
                        </Link>
                    </div>

                    {loading ? (
                        <p className="hb-ord-empty-msg">Loading order dossier...</p>
                    ) : !order ? (
                        <div className="hb-auth-alert">{error || 'Order not found.'}</div>
                    ) : (
                        <>
                            <div className="hb-account-card-head">
                                <div>
                                    <span className="hb-eyebrow">ORDER REFERENCE</span>
                                    <h1>{order.order_number}</h1>
                                    <p>Placed on {formatDateTime(order.created_at)}</p>
                                </div>

                                <div className="hb-ord-head-actions">
                                    <button
                                        type="button"
                                        className="hb-btn-outline"
                                        disabled={downloading}
                                        onClick={handleDownloadPdf}
                                    >
                                        <FileDown size={14} />
                                        <span>{downloading ? 'GENERATING PDF...' : 'Download Invoice PDF'}</span>
                                    </button>

                                    {order.can_cancel && (
                                        <button
                                            type="button"
                                            className="hb-btn-danger-outline"
                                            onClick={() => setShowCancelModal(true)}
                                        >
                                            <XCircle size={14} />
                                            <span>Cancel Order</span>
                                        </button>
                                    )}

                                    {order.can_request_return && (
                                        <button
                                            type="button"
                                            className="hb-btn-outline"
                                            onClick={() => {
                                                setReturnError('');
                                                setShowReturnModal(true);
                                            }}
                                        >
                                            <RotateCcw size={14} />
                                            <span>Request Return</span>
                                        </button>
                                    )}
                                </div>
                            </div>

                            {successMsg && <div className="hb-auth-success-banner">{successMsg}</div>}
                            {error && <div className="hb-auth-alert">{error}</div>}

                            {/* Unpaid Razorpay Retry Alert */}
                            {order.payment_method === 'razorpay' &&
                                order.payment_status !== 'paid' &&
                                order.status !== 'cancelled' && (
                                    <div className="hb-ord-retry-banner">
                                        <div>
                                            <AlertTriangle size={16} />
                                            <span>
                                                Online payment is currently{' '}
                                                <strong>{order.payment_status.toUpperCase()}</strong>.
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            className="hb-ord-detail-btn"
                                            onClick={() => navigate(`/checkout/failed/${order.id}`)}
                                        >
                                            COMPLETE PAYMENT
                                        </button>
                                    </div>
                                )}

                            {/* Order Tracking Stepper or Cancelled Banner */}
                            {order.status === 'cancelled' ? (
                                <div className="hb-ord-cancelled-box">
                                    <XCircle size={20} />
                                    <div>
                                        <strong>ORDER CANCELLED</strong>
                                        <p>
                                            {order.cancelled_at
                                                ? `Cancelled on ${formatDateTime(order.cancelled_at)}. `
                                                : ''}
                                            {order.cancel_reason
                                                ? `Reason: "${order.cancel_reason}"`
                                                : 'No cancellation reason provided.'}
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div className="hb-ord-tracker">
                                    {TRACKING_STEPS.map((step, idx) => {
                                        const activeIdx = getActiveStepIndex(order.status);
                                        const done = idx <= activeIdx;
                                        const current = idx === activeIdx;
                                        return (
                                            <div
                                                key={step.key}
                                                className={`hb-track-step ${done ? 'done' : ''} ${
                                                    current ? 'current' : ''
                                                }`}
                                            >
                                                <div className="hb-track-dot">
                                                    {done ? <Check size={12} /> : idx + 1}
                                                </div>
                                                <span>{step.label}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {/* Return Status Banner */}
                            {order.return_status && order.return_status !== 'none' && (
                                <div className="hb-ord-return-box">
                                    <RotateCcw size={18} />
                                    <div>
                                        <strong>{order.return_status_label.toUpperCase()}</strong>
                                        <p>
                                            Reason: "{order.return_reason}"
                                            {order.return_requested_at &&
                                                ` · Submitted on ${formatDateTime(order.return_requested_at)}`}
                                        </p>
                                    </div>
                                </div>
                            )}

                            {/* Shipping & Payment Info Cards */}
                            <div className="hb-ord-info-grid">
                                <div className="hb-ord-info-box">
                                    <div className="hb-ord-info-head">
                                        <MapPin size={15} />
                                        <span>SHIPPING DESTINATION</span>
                                    </div>
                                    <strong>{order.shipping_full_name}</strong>
                                    <p>
                                        {order.shipping_street}
                                        <br />
                                        {order.shipping_city}, {order.shipping_state}{' '}
                                        {order.shipping_postal_code}
                                        <br />
                                        {order.shipping_country}
                                    </p>
                                    <small>Tel: {order.shipping_phone}</small>
                                </div>

                                <div className="hb-ord-info-box">
                                    <div className="hb-ord-info-head">
                                        <CreditCard size={15} />
                                        <span>PAYMENT &amp; FULFILLMENT</span>
                                    </div>
                                    <strong>
                                        {order.payment_method === 'razorpay'
                                            ? 'Online Payment (Razorpay)'
                                            : 'Cash on Delivery (COD)'}
                                    </strong>
                                    <p>
                                        Payment Status: <strong>{order.payment_status.toUpperCase()}</strong>
                                        <br />
                                        Fulfillment Status: <strong>{order.status_label}</strong>
                                    </p>
                                    {order.razorpay_payment_id && (
                                        <small>Txn Ref: {order.razorpay_payment_id}</small>
                                    )}
                                </div>
                            </div>

                            {/* Order Line Items */}
                            <div className="hb-ord-section">
                                <h2>GARMENTS IN THIS ORDER ({order.items.length})</h2>
                                <div className="hb-ord-table">
                                    {order.items.map((item) => (
                                        <div key={item.id} className="hb-ord-table-row">
                                            <div>
                                                <strong>{item.product_name}</strong>
                                                {(item.selected_size || item.selected_color) && (
                                                    <small>
                                                        {[item.selected_size, item.selected_color]
                                                            .filter(Boolean)
                                                            .join(' · ')}
                                                    </small>
                                                )}
                                                <span>
                                                    ₹{Number(item.unit_price).toLocaleString('en-IN')} ×{' '}
                                                    {item.quantity}
                                                </span>
                                            </div>
                                            <div className="hb-ord-line-total">
                                                ₹{Number(item.line_total).toLocaleString('en-IN')}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Pricing Breakdown */}
                            <div className="hb-ord-summary-box">
                                <div className="hb-ord-sum-row">
                                    <span>Subtotal</span>
                                    <span>₹{Number(order.subtotal).toLocaleString('en-IN')}</span>
                                </div>
                                {Number(order.discount_amount) > 0 && (
                                    <div className="hb-ord-sum-row discount">
                                        <span>
                                            Discount {order.coupon_code ? `(${order.coupon_code})` : ''}
                                        </span>
                                        <span>
                                            -₹{Number(order.discount_amount).toLocaleString('en-IN')}
                                        </span>
                                    </div>
                                )}
                                <div className="hb-ord-sum-row">
                                    <span>Shipping</span>
                                    <span>
                                        {Number(order.shipping_charge) === 0
                                            ? 'Complimentary'
                                            : `₹${Number(order.shipping_charge).toLocaleString('en-IN')}`}
                                    </span>
                                </div>
                                <div className="hb-ord-sum-row">
                                    <span>GST (5%)</span>
                                    <span>₹{Number(order.tax_amount).toLocaleString('en-IN')}</span>
                                </div>
                                <div className="hb-ord-sum-total">
                                    <span>GRAND TOTAL</span>
                                    <strong>₹{Number(order.total_amount).toLocaleString('en-IN')}</strong>
                                </div>
                            </div>
                        </>
                    )}
                </section>
            </div>

            {/* Cancel Order Modal (Optional Reason) */}
            {showCancelModal && (
                <div className="hb-ord-modal-backdrop" onClick={() => setShowCancelModal(false)}>
                    <div className="hb-ord-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="hb-ord-modal-head">
                            <div>
                                <span>CANCEL ORDER</span>
                                <h2>Cancel {order?.order_number}?</h2>
                            </div>
                            <button type="button" onClick={() => setShowCancelModal(false)}>
                                <X size={18} />
                            </button>
                        </div>
                        <p className="hb-ord-modal-desc">
                            Cancelling this order will immediately release your reserved items back to inventory.
                        </p>
                        <form onSubmit={handleConfirmCancel}>
                            <label className="hb-ord-modal-label">
                                REASON FOR CANCELLATION (OPTIONAL)
                            </label>
                            <textarea
                                rows={3}
                                placeholder="e.g., Ordered wrong size, changed delivery plan..."
                                value={cancelReason}
                                onChange={(e) => setCancelReason(e.target.value)}
                            />
                            <div className="hb-ord-modal-actions">
                                <button
                                    type="submit"
                                    className="hb-ord-danger-btn"
                                    disabled={cancelling}
                                >
                                    {cancelling ? 'CANCELLING...' : 'CONFIRM CANCELLATION'}
                                </button>
                                <button
                                    type="button"
                                    className="hb-btn-outline"
                                    onClick={() => setShowCancelModal(false)}
                                >
                                    Keep Order
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Return Request Modal (Mandatory Reason) */}
            {showReturnModal && (
                <div className="hb-ord-modal-backdrop" onClick={() => setShowReturnModal(false)}>
                    <div className="hb-ord-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="hb-ord-modal-head">
                            <div>
                                <span>RETURN REQUEST</span>
                                <h2>Return {order?.order_number}</h2>
                            </div>
                            <button type="button" onClick={() => setShowReturnModal(false)}>
                                <X size={18} />
                            </button>
                        </div>
                        <p className="hb-ord-modal-desc">
                            Please share why you are returning this delivered order. Our concierge team will arrange pickup.
                        </p>
                        {returnError && <div className="hb-auth-alert">{returnError}</div>}
                        <form onSubmit={handleConfirmReturn}>
                            <label className="hb-ord-modal-label">
                                REASON FOR RETURN *
                            </label>
                            <textarea
                                rows={3}
                                required
                                placeholder="e.g., Fit is slightly loose around the shoulders, fabric shade differs..."
                                value={returnReason}
                                onChange={(e) => {
                                    setReturnReason(e.target.value);
                                    if (returnError) setReturnError('');
                                }}
                            />
                            <div className="hb-ord-modal-actions">
                                <button
                                    type="submit"
                                    className="hb-ord-detail-btn"
                                    disabled={submittingReturn}
                                >
                                    {submittingReturn ? 'SUBMITTING...' : 'SUBMIT RETURN REQUEST'}
                                </button>
                                <button
                                    type="button"
                                    className="hb-btn-outline"
                                    onClick={() => setShowReturnModal(false)}
                                >
                                    Close
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default OrderDetail;