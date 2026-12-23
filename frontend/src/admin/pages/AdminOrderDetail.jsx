import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, XCircle, PackageCheck } from 'lucide-react';
import {
    getAdminOrderDetail,
    updateAdminOrderStatus,
    confirmAdminCodPayment,
    confirmAdminRefund,
    decideAdminReturn,
    receiveAdminReturn,
} from '../../api/adminOrderService';
import './AdminOrders.css';

const STATUS_LABELS = {
    confirmed: 'Confirm Order',
    shipped: 'Mark Shipped',
    out_for_delivery: 'Mark Out for Delivery',
    delivered: 'Mark Delivered',
    cancelled: 'Cancel Order',
};

function AdminOrderDetail() {
    const { orderId } = useParams();
    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [busy, setBusy] = useState(false);

    // Status transition note / cancel reason
    const [statusNote, setStatusNote] = useState('');
    const [refundRef, setRefundRef] = useState('');

    // Return inspection modal state
    const [inspectReturn, setInspectReturn] = useState(null);
    const [restockChoices, setRestockChoices] = useState({});
    const [inspectionNote, setInspectionNote] = useState('');

    const loadOrder = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const data = await getAdminOrderDetail(orderId);
            setOrder(data);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load order details.');
        } finally {
            setLoading(false);
        }
    }, [orderId]);

    useEffect(() => {
        loadOrder();
    }, [loadOrder]);

    const handleStatusTransition = async (targetStatus) => {
        setError('');
        setSuccessMsg('');
        setBusy(true);
        try {
            const res = await updateAdminOrderStatus(orderId, {
                status: targetStatus,
                note: statusNote,
                cancel_reason: targetStatus === 'cancelled' ? statusNote : '',
            });
            setOrder(res.order);
            setStatusNote('');
            setSuccessMsg(res.message);
        } catch (err) {
            setError(err.response?.data?.error || 'Status transition failed.');
        } finally {
            setBusy(false);
        }
    };

    const handleConfirmCod = async () => {
        setError('');
        setSuccessMsg('');
        setBusy(true);
        try {
            const res = await confirmAdminCodPayment(orderId, statusNote);
            setOrder(res.order);
            setSuccessMsg(res.message);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to confirm COD payment.');
        } finally {
            setBusy(false);
        }
    };

    const handleConfirmRefund = async (e) => {
        e.preventDefault();
        setError('');
        setSuccessMsg('');
        setBusy(true);
        try {
            const res = await confirmAdminRefund(orderId, {
                refund_reference: refundRef,
                note: statusNote,
            });
            setOrder(res.order);
            setRefundRef('');
            setSuccessMsg(res.message);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to record refund.');
        } finally {
            setBusy(false);
        }
    };

    const handleReturnDecision = async (returnId, decision) => {
        setError('');
        setSuccessMsg('');
        setBusy(true);
        try {
            const res = await decideAdminReturn(returnId, {
                decision,
                admin_note: statusNote,
            });
            setSuccessMsg(res.message);
            await loadOrder();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to record return decision.');
        } finally {
            setBusy(false);
        }
    };

    const openInspectionModal = (retReq) => {
        const initial = {};
        retReq.items.forEach((it) => {
            initial[it.id] = true;
        });
        setRestockChoices(initial);
        setInspectionNote('');
        setInspectReturn(retReq);
    };

    const handleSubmitInspection = async (e) => {
        e.preventDefault();
        if (!inspectReturn) return;
        setError('');
        setSuccessMsg('');
        setBusy(true);
        try {
            const itemsPayload = inspectReturn.items.map((it) => ({
                return_item_id: it.id,
                restock: Boolean(restockChoices[it.id]),
            }));
            const res = await receiveAdminReturn(inspectReturn.id, {
                items: itemsPayload,
                inspection_note: inspectionNote,
            });
            setInspectReturn(null);
            setSuccessMsg(res.message);
            await loadOrder();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to complete return inspection.');
        } finally {
            setBusy(false);
        }
    };

    const formatDateTime = (iso) =>
        iso
            ? new Date(iso).toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
              })
            : '—';

    if (loading) {
        return (
            <div className="admin-ops-page">
                <div className="admin-ops-state">Loading order dossier...</div>
            </div>
        );
    }

    if (!order) {
        return (
            <div className="admin-ops-page">
                <div className="admin-ops-alert">{error || 'Order not found.'}</div>
                <Link to="/admin/orders" className="admin-ops-btn admin-ops-btn-outline">
                    <ArrowLeft size={14} /> Back to Orders
                </Link>
            </div>
        );
    }

    return (
        <div className="admin-ops-page">
            <div className="admin-ops-header">
                <div>
                    <Link
                        to="/admin/orders"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontSize: '11px',
                            letterSpacing: '1.2px',
                            textTransform: 'uppercase',
                            color: '#6b7280',
                            textDecoration: 'none',
                            marginBottom: '8px',
                        }}
                    >
                        <ArrowLeft size={13} /> Back to All Orders
                    </Link>
                    <h1>{order.order_number}</h1>
                    <p>Placed on {formatDateTime(order.created_at)}</p>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span className={`hb-badge hb-badge-${order.payment_status}`}>
                        Payment: {order.payment_status_label}
                    </span>
                    <span className={`hb-badge hb-badge-${order.status}`}>
                        Order: {order.status_label}
                    </span>
                </div>
            </div>

            {successMsg && <div className="admin-ops-success">{successMsg}</div>}
            {error && <div className="admin-ops-alert">{error}</div>}

            <div className="admin-od-grid">
                {/* Left Column */}
                <div>
                    {/* Product Information */}
                    <div className="admin-od-panel">
                        <h2>Order Items ({order.items?.length || 0})</h2>
                        <table className="admin-ops-table">
                            <thead>
                                <tr>
                                    <th>Product</th>
                                    <th>SKU</th>
                                    <th>Variant</th>
                                    <th>Qty</th>
                                    <th>Unit Price</th>
                                    <th>Subtotal</th>
                                </tr>
                            </thead>
                            <tbody>
                                {order.items?.map((item) => (
                                    <tr key={item.id}>
                                        <td>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                {item.image_url && (
                                                    <img
                                                        src={item.image_url}
                                                        alt={item.product_name}
                                                        style={{
                                                            width: '40px',
                                                            height: '50px',
                                                            objectFit: 'cover',
                                                            border: '1px solid #e9e3d9',
                                                        }}
                                                    />
                                                )}
                                                <strong>{item.product_name}</strong>
                                            </div>
                                        </td>
                                        <td>{item.sku || '—'}</td>
                                        <td>
                                            {[item.selected_size, item.selected_color]
                                                .filter(Boolean)
                                                .join(' / ') || 'Standard'}
                                        </td>
                                        <td>{item.quantity}</td>
                                        <td>₹{Number(item.unit_price).toLocaleString('en-IN')}</td>
                                        <td>
                                            <strong>₹{Number(item.line_total).toLocaleString('en-IN')}</strong>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Return Requests */}
                    {order.return_requests?.length > 0 && (
                        <div className="admin-od-panel">
                            <h2>Return Requests</h2>
                            {order.return_requests.map((ret) => (
                                <div
                                    key={ret.id}
                                    style={{
                                        border: '1px solid #e9e3d9',
                                        padding: '16px',
                                        marginBottom: '12px',
                                        background: '#FFFDF9',
                                    }}
                                >
                                    <div
                                        style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            marginBottom: '10px',
                                        }}
                                    >
                                        <strong>Return #{ret.id}</strong>
                                        <span className={`hb-badge hb-badge-${ret.status}`}>
                                            {ret.status_label}
                                        </span>
                                    </div>
                                    <p style={{ fontSize: '13px', margin: '0 0 8px' }}>
                                        <strong>Reason:</strong> {ret.reason}
                                    </p>
                                    <p style={{ fontSize: '12px', color: '#6b7280', margin: '0 0 10px' }}>
                                        Requested: {formatDateTime(ret.requested_at)}
                                        {ret.reviewed_at &&
                                            ` · Reviewed: ${formatDateTime(ret.reviewed_at)} (${ret.reviewed_by_email})`}
                                        {ret.received_at &&
                                            ` · Received: ${formatDateTime(ret.received_at)} (${ret.received_by_email})`}
                                    </p>
                                    <ul style={{ margin: '0 0 12px', paddingLeft: '18px', fontSize: '12.5px' }}>
                                        {ret.items?.map((ri) => (
                                            <li key={ri.id}>
                                                {ri.product_name} ({ri.sku || 'STD'}) — Qty: {ri.quantity}
                                                {ri.restock !== null &&
                                                    ` · Restock: ${ri.restock ? 'Yes' : 'No'}${
                                                        ri.restocked ? ' (Restocked)' : ''
                                                    }`}
                                            </li>
                                        ))}
                                    </ul>

                                    {ret.status === 'requested' && (
                                        <div style={{ display: 'flex', gap: '8px' }}>
                                            <button
                                                type="button"
                                                className="admin-ops-btn"
                                                disabled={busy}
                                                onClick={() => handleReturnDecision(ret.id, 'approved')}
                                            >
                                                <CheckCircle2 size={14} /> Approve Return
                                            </button>
                                            <button
                                                type="button"
                                                className="admin-ops-btn admin-ops-btn-danger"
                                                disabled={busy}
                                                onClick={() => handleReturnDecision(ret.id, 'rejected')}
                                            >
                                                <XCircle size={14} /> Reject Return
                                            </button>
                                        </div>
                                    )}

                                    {ret.status === 'approved' && (
                                        <button
                                            type="button"
                                            className="admin-ops-btn"
                                            disabled={busy}
                                            onClick={() => openInspectionModal(ret)}
                                        >
                                            <PackageCheck size={14} /> Record Receipt &amp; Inspect
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Status History */}
                    <div className="admin-od-panel">
                        <h2>Audit Timeline</h2>
                        {order.status_history?.length === 0 ? (
                            <p style={{ fontSize: '13px', color: '#6b7280' }}>No status changes recorded.</p>
                        ) : (
                            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12.5px', lineHeight: 1.7 }}>
                                {order.status_history.map((h) => (
                                    <li key={h.id}>
                                        <strong>{h.to_status.toUpperCase()}</strong>
                                        {h.from_status ? ` (from ${h.from_status.toUpperCase()})` : ''} —{' '}
                                        {formatDateTime(h.created_at)}
                                        {h.changed_by_email && ` by ${h.changed_by_email}`}
                                        {h.note && ` · "${h.note}"`}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>

                {/* Right Column */}
                <div>
                    {/* Controlled Order Status & Payment Actions */}
                    <div className="admin-od-panel">
                        <h2>Order Actions</h2>
                        <div className="admin-ops-field">
                            <label>Admin Note / Cancellation Reason</label>
                            <input
                                type="text"
                                placeholder="Optional note or reason..."
                                value={statusNote}
                                onChange={(e) => setStatusNote(e.target.value)}
                            />
                        </div>

                        {order.allowed_transitions?.length > 0 ? (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
                                {order.allowed_transitions.map((nextSt) => (
                                    <button
                                        key={nextSt}
                                        type="button"
                                        disabled={busy}
                                        className={`admin-ops-btn ${
                                            nextSt === 'cancelled' ? 'admin-ops-btn-danger' : ''
                                        }`}
                                        onClick={() => handleStatusTransition(nextSt)}
                                    >
                                        {STATUS_LABELS[nextSt] || nextSt}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <p style={{ fontSize: '12.5px', color: '#6b7280', marginBottom: '12px' }}>
                                No further order status transitions permitted ({order.status_label}).
                            </p>
                        )}

                        {order.can_confirm_cod_payment && (
                            <button
                                type="button"
                                disabled={busy}
                                className="admin-ops-btn admin-ops-btn-outline"
                                onClick={handleConfirmCod}
                                style={{ width: '100%', justifyContent: 'center', marginBottom: '10px' }}
                            >
                                Confirm COD Cash Collection
                            </button>
                        )}

                        {order.can_confirm_refund && (
                            <form onSubmit={handleConfirmRefund} style={{ marginTop: '12px' }}>
                                <div className="admin-ops-field">
                                    <label>Gateway Refund Reference *</label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="rfnd_..."
                                        value={refundRef}
                                        onChange={(e) => setRefundRef(e.target.value)}
                                    />
                                </div>
                                <button
                                    type="submit"
                                    disabled={busy}
                                    className="admin-ops-btn"
                                    style={{ width: '100%', justifyContent: 'center' }}
                                >
                                    Confirm Gateway Refund
                                </button>
                            </form>
                        )}
                    </div>

                    {/* Customer Information */}
                    <div className="admin-od-panel">
                        <h2>Customer Information</h2>
                        <div className="admin-od-kv">
                            <span>Customer ID</span>
                            <div>#{order.customer_id}</div>
                            <span>Name</span>
                            <div>{order.customer_name}</div>
                            <span>Email</span>
                            <div>{order.customer_email}</div>
                            <span>Phone</span>
                            <div>{order.customer_phone || '—'}</div>
                        </div>
                    </div>

                    {/* Order & Payment Info */}
                    <div className="admin-od-panel">
                        <h2>Order &amp; Payment</h2>
                        <div className="admin-od-kv">
                            <span>Method</span>
                            <div>{order.payment_method_label}</div>
                            <span>Payment Status</span>
                            <div>{order.payment_status_label}</div>
                            {order.razorpay_order_id && (
                                <>
                                    <span>RZP Order ID</span>
                                    <div style={{ wordBreak: 'break-all' }}>{order.razorpay_order_id}</div>
                                </>
                            )}
                            {order.razorpay_payment_id && (
                                <>
                                    <span>RZP Payment ID</span>
                                    <div style={{ wordBreak: 'break-all' }}>{order.razorpay_payment_id}</div>
                                </>
                            )}
                            {order.refund_reference && (
                                <>
                                    <span>Refund Ref</span>
                                    <div>{order.refund_reference}</div>
                                </>
                            )}
                        </div>
                    </div>

                    {/* Delivery Information */}
                    <div className="admin-od-panel">
                        <h2>Delivery Address</h2>
                        <div style={{ fontSize: '13px', lineHeight: 1.6 }}>
                            <strong>{order.shipping_full_name}</strong>
                            <div>{order.shipping_street}</div>
                            <div>
                                {order.shipping_city}, {order.shipping_state} {order.shipping_postal_code}
                            </div>
                            <div>{order.shipping_country}</div>
                            <div style={{ marginTop: '6px' }}>Tel: {order.shipping_phone}</div>
                        </div>
                    </div>

                    {/* Price Breakdown */}
                    <div className="admin-od-panel">
                        <h2>Price Breakdown</h2>
                        <div className="admin-od-kv">
                            <span>Subtotal</span>
                            <div>₹{Number(order.subtotal).toLocaleString('en-IN')}</div>
                            {Number(order.discount_amount) > 0 && (
                                <>
                                    <span>Discount</span>
                                    <div>-₹{Number(order.discount_amount).toLocaleString('en-IN')}</div>
                                </>
                            )}
                            <span>Shipping</span>
                            <div>
                                {Number(order.shipping_charge) === 0
                                    ? 'Complimentary'
                                    : `₹${Number(order.shipping_charge).toLocaleString('en-IN')}`}
                            </div>
                            <span>GST</span>
                            <div>₹{Number(order.tax_amount).toLocaleString('en-IN')}</div>
                            <span>Total</span>
                            <div>
                                <strong>₹{Number(order.total_amount).toLocaleString('en-IN')}</strong>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Physical Receipt & Inspection Modal */}
            {inspectReturn && (
                <div className="admin-ops-modal-backdrop">
                    <div className="admin-ops-modal">
                        <h3>Record Physical Receipt &amp; Inspection</h3>
                        <p style={{ fontSize: '12.5px', color: '#6b7280', marginBottom: '16px' }}>
                            Choose explicitly whether each returned item is eligible to be restocked into
                            available inventory.
                        </p>
                        <form onSubmit={handleSubmitInspection}>
                            {inspectReturn.items.map((it) => (
                                <div
                                    key={it.id}
                                    style={{
                                        border: '1px solid #e9e3d9',
                                        padding: '12px',
                                        marginBottom: '10px',
                                    }}
                                >
                                    <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                                        {it.product_name} ({it.sku || 'STD'}) · Qty: {it.quantity}
                                    </div>
                                    <div style={{ display: 'flex', gap: '16px', fontSize: '12.5px' }}>
                                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <input
                                                type="radio"
                                                name={`restock-${it.id}`}
                                                checked={restockChoices[it.id] === true}
                                                onChange={() =>
                                                    setRestockChoices((prev) => ({ ...prev, [it.id]: true }))
                                                }
                                            />
                                            Restock to Inventory
                                        </label>
                                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <input
                                                type="radio"
                                                name={`restock-${it.id}`}
                                                checked={restockChoices[it.id] === false}
                                                onChange={() =>
                                                    setRestockChoices((prev) => ({ ...prev, [it.id]: false }))
                                                }
                                            />
                                            Do Not Restock (Damaged / Unsellable)
                                        </label>
                                    </div>
                                </div>
                            ))}

                            <div className="admin-ops-field">
                                <label>Inspection Note</label>
                                <textarea
                                    rows={3}
                                    placeholder="Condition notes upon physical receipt..."
                                    value={inspectionNote}
                                    onChange={(e) => setInspectionNote(e.target.value)}
                                />
                            </div>

                            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                                <button
                                    type="button"
                                    className="admin-ops-btn admin-ops-btn-outline"
                                    onClick={() => setInspectReturn(null)}
                                >
                                    Cancel
                                </button>
                                <button type="submit" className="admin-ops-btn" disabled={busy}>
                                    Complete Receipt &amp; Inspection
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AdminOrderDetail;
