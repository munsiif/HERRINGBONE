import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Package, MapPin, ArrowRight } from 'lucide-react';
import { fetchOrderDetail } from '../../api/checkoutService';
import './Checkout.css';

function OrderSuccess() {
    const { orderId } = useParams();
    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                const data = await fetchOrderDetail(orderId);
                if (active) setOrder(data);
            } catch {
                if (active) setError('Unable to load order confirmation.');
            } finally {
                if (active) setLoading(false);
            }
        })();
        return () => {
            active = false;
        };
    }, [orderId]);

    if (loading) return <div className="hb-co-loading">Loading order confirmation...</div>;
    if (error || !order) {
        return (
            <div className="hb-co-result-page">
                <div className="hb-co-result-card">
                    <h2>{error || 'Order not found'}</h2>
                    <Link to="/shop" className="hb-co-primary-btn">RETURN TO SHOP</Link>
                </div>
            </div>
        );
    }

    return (
        <div className="hb-co-result-page">
            <div className="hb-co-result-card">
                <CheckCircle2 size={44} className="hb-co-success-icon" />
                <span className="hb-co-step">ORDER #{order.id} CONFIRMED</span>
                <h1>THANK YOU FOR YOUR ORDER</h1>
                <p className="hb-co-result-sub">
                    {order.payment_method === 'razorpay'
                        ? `Online payment received${order.razorpay_payment_id ? ` (Ref: ${order.razorpay_payment_id})` : ''}.`
                        : 'Cash on Delivery selected. Please keep the exact amount ready upon delivery.'}
                </p>

                <div className="hb-co-result-meta">
                    <div>
                        <MapPin size={15} />
                        <div>
                            <strong>DELIVERING TO</strong>
                            <p>
                                {order.shipping_full_name} · {order.shipping_street},{' '}
                                {order.shipping_city}, {order.shipping_state}{' '}
                                {order.shipping_postal_code}
                            </p>
                        </div>
                    </div>
                    <div>
                        <Package size={15} />
                        <div>
                            <strong>PAYMENT &amp; STATUS</strong>
                            <p>
                                {order.payment_method.toUpperCase()} · Payment{' '}
                                {order.payment_status.toUpperCase()} · Order{' '}
                                {order.status.replace('_', ' ').toUpperCase()}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="hb-co-result-items">
                    {order.items.map((item) => (
                        <div key={item.id} className="hb-co-result-row">
                            <span>
                                {item.product_name} × {item.quantity}
                                {(item.selected_size || item.selected_color) &&
                                    ` (${[item.selected_size, item.selected_color].filter(Boolean).join(', ')})`}
                            </span>
                            <strong>₹{Number(item.line_total).toLocaleString('en-IN')}</strong>
                        </div>
                    ))}
                    <div className="hb-co-result-row muted">
                        <span>Shipping</span>
                        <span>
                            {Number(order.shipping_charge) === 0
                                ? 'Complimentary'
                                : `₹${Number(order.shipping_charge).toLocaleString('en-IN')}`}
                        </span>
                    </div>
                    <div className="hb-co-result-row muted">
                        <span>GST</span>
                        <span>₹{Number(order.tax_amount).toLocaleString('en-IN')}</span>
                    </div>
                    {Number(order.discount_amount) > 0 && (
                        <div className="hb-co-result-row discount">
                            <span>Discount ({order.coupon_code})</span>
                            <span>-₹{Number(order.discount_amount).toLocaleString('en-IN')}</span>
                        </div>
                    )}
                    <div className="hb-co-result-total">
                        <span>TOTAL PAID / PAYABLE</span>
                        <strong>₹{Number(order.total_amount).toLocaleString('en-IN')}</strong>
                    </div>
                </div>

                <div className="hb-co-result-actions">
                    <Link to="/shop" className="hb-co-primary-btn">
                        <span>CONTINUE SHOPPING</span>
                        <ArrowRight size={14} />
                    </Link>
                    <Link to="/profile" className="hb-co-secondary-btn">
                        MY ACCOUNT
                    </Link>
                </div>
            </div>
        </div>
    );
}

export default OrderSuccess;