import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    MapPin,
    Plus,
    Edit3,
    Tag,
    Truck,
    CreditCard,
    Banknote,
    ShieldCheck,
    ArrowRight,
    Check,
    X,
} from 'lucide-react';
import { getAddresses } from '../../api/customerAuthService';
import {
    fetchCheckoutPreview,
    placeOrder,
    verifyRazorpayPayment,
    recordPaymentFailure,
    loadRazorpayScript,
} from '../../api/checkoutService';
import { useCart } from '../../context/CartContext';
import CheckoutAddressModal from '../components/CheckoutAddressModal';
import './Checkout.css';

function Checkout() {
    const navigate = useNavigate();
    const { refreshCart } = useCart();

    const [addresses, setAddresses] = useState([]);
    const [selectedAddressId, setSelectedAddressId] = useState(null);
    const [addressModalOpen, setAddressModalOpen] = useState(false);
    const [editingAddress, setEditingAddress] = useState(null);

    const [preview, setPreview] = useState(null);
    const [couponInput, setCouponInput] = useState('');
    const [appliedCoupon, setAppliedCoupon] = useState('');
    const [couponMsg, setCouponMsg] = useState('');
    const [applyingCoupon, setApplyingCoupon] = useState(false);

    const [paymentMethod, setPaymentMethod] = useState('razorpay');
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    const loadAddresses = useCallback(async (preferId = null) => {
        const list = await getAddresses();
        setAddresses(list);
        if (preferId) {
            setSelectedAddressId(preferId);
        } else if (list.length > 0) {
            const def = list.find((a) => a.is_default) || list[0];
            setSelectedAddressId((prev) =>
                prev && list.some((a) => a.id === prev) ? prev : def.id
            );
        } else {
            setSelectedAddressId(null);
        }
    }, []);

    const loadPreview = useCallback(async (code = '') => {
        const data = await fetchCheckoutPreview(code);
        setPreview(data);
        return data;
    }, []);

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                setLoading(true);
                await Promise.all([loadAddresses(), loadPreview('')]);
            } catch (err) {
                if (!active) return;
                if (err.response?.status === 400) {
                    navigate('/cart', { replace: true });
                } else {
                    setError('Unable to load checkout details. Please try again.');
                }
            } finally {
                if (active) setLoading(false);
            }
        })();
        return () => {
            active = false;
        };
    }, [loadAddresses, loadPreview, navigate]);

    const handleApplyCoupon = async (e) => {
        e.preventDefault();
        const code = couponInput.trim().toUpperCase();
        if (!code) return;

        setApplyingCoupon(true);
        setCouponMsg('');
        setError('');
        try {
            const data = await loadPreview(code);
            if (data.coupon_error) {
                setCouponMsg(data.coupon_error);
                setAppliedCoupon('');
            } else {
                setAppliedCoupon(data.coupon_code);
                setCouponMsg(`Promo code "${data.coupon_code}" applied.`);
            }
        } catch (err) {
            if (err.response?.status === 429) {
                setCouponMsg('Too many promo code attempts. Please wait a minute and try again.');
            } else {
                setCouponMsg(err.response?.data?.error || 'Failed to validate promo code.');
            }
        } finally {
            setApplyingCoupon(false);
        }
    };

    const handleRemoveCoupon = async () => {
        setApplyingCoupon(true);
        setCouponInput('');
        setAppliedCoupon('');
        setCouponMsg('');
        try {
            await loadPreview('');
        } finally {
            setApplyingCoupon(false);
        }
    };

    const openRazorpayGateway = async (order, rzpConfig) => {
        const loaded = await loadRazorpayScript();
        if (!loaded) {
            await recordPaymentFailure(order.id);
            navigate(`/checkout/failed/${order.id}`, {
                replace: true,
                state: { reason: 'Failed to load Razorpay payment gateway. Check your connection.' },
            });
            return;
        }

        let handled = false;

        const options = {
            key: rzpConfig.key_id,
            amount: rzpConfig.amount,
            currency: rzpConfig.currency,
            name: rzpConfig.name,
            description: rzpConfig.description,
            order_id: rzpConfig.razorpay_order_id,
            prefill: rzpConfig.prefill,
            theme: { color: '#14213D' },
            handler: async (response) => {
                handled = true;
                try {
                    await verifyRazorpayPayment({
                        order_id: order.id,
                        razorpay_order_id: response.razorpay_order_id,
                        razorpay_payment_id: response.razorpay_payment_id,
                        razorpay_signature: response.razorpay_signature,
                    });
                    navigate(`/checkout/success/${order.id}`, { replace: true });
                } catch (err) {
                    navigate(`/checkout/failed/${order.id}`, {
                        replace: true,
                        state: {
                            reason:
                                err.response?.data?.error ||
                                'Payment verification failed. You can retry safely below.',
                        },
                    });
                }
            },
            modal: {
                ondismiss: async () => {
                    if (handled) return;
                    handled = true;
                    try {
                        await recordPaymentFailure(order.id);
                    } catch {
                        // ignore network error on dismiss
                    }
                    navigate(`/checkout/failed/${order.id}`, {
                        replace: true,
                        state: { reason: 'Payment window was closed before completion.' },
                    });
                },
            },
        };

        const rzp = new window.Razorpay(options);
        rzp.on('payment.failed', async (response) => {
            if (handled) return;
            handled = true;
            try {
                await recordPaymentFailure(order.id);
            } catch {
                // ignore
            }
            navigate(`/checkout/failed/${order.id}`, {
                replace: true,
                state: {
                    reason:
                        response.error?.description ||
                        'Your payment was declined by the bank or payment provider.',
                },
            });
        });

        rzp.open();
    };

    const handlePlaceOrder = async () => {
        setError('');
        if (!selectedAddressId) {
            setError('Please select or add a delivery address to continue.');
            return;
        }
        if (!preview?.can_checkout) {
            setError('Some items in your bag are unavailable. Please review your bag.');
            return;
        }

        setSubmitting(true);
        try {
            const res = await placeOrder({
                addressId: selectedAddressId,
                paymentMethod,
                couponCode: appliedCoupon,
            });

            await refreshCart();

            if (paymentMethod === 'cod') {
                navigate(`/checkout/success/${res.order.id}`, { replace: true });
            } else {
                await openRazorpayGateway(res.order, res.razorpay);
            }
        } catch (err) {
            setError(err.response?.data?.error || 'Could not place your order. Please try again.');
            setSubmitting(false);
        }
    };

    if (loading) {
        return <div className="hb-co-loading">Preparing bespoke checkout...</div>;
    }

    if (!preview) return null;

    return (
        <div className="hb-co-page">
            <div className="hb-co-topbar">
                <div className="hb-co-breadcrumbs">
                    <Link to="/">HOME</Link>
                    <span>/</span>
                    <Link to="/cart">SHOPPING BAG</Link>
                    <span>/</span>
                    <strong>CHECKOUT</strong>
                </div>
                <div className="hb-co-secure">
                    <ShieldCheck size={13} />
                    <span>ENCRYPTED CHECKOUT</span>
                </div>
            </div>

            <div className="hb-co-container">
                <div className="hb-co-head">
                    <span>BESPOKE FULFILLMENT</span>
                    <h1>CHECKOUT</h1>
                </div>

                {error && <div className="hb-checkout-error">{error}</div>}

                <div className="hb-co-layout">
                    {/* LEFT COLUMN: ADDRESS + PAYMENT */}
                    <div className="hb-co-main">
                        {/* Step 1: Delivery Address */}
                        <section className="hb-co-card">
                            <div className="hb-co-card-head">
                                <div>
                                    <span className="hb-co-step">STEP 01</span>
                                    <h2>DELIVERY ADDRESS</h2>
                                </div>
                                <button
                                    type="button"
                                    className="hb-co-secondary-btn"
                                    onClick={() => {
                                        setEditingAddress(null);
                                        setAddressModalOpen(true);
                                    }}
                                >
                                    <Plus size={14} />
                                    <span>ADD ADDRESS</span>
                                </button>
                            </div>

                            {addresses.length === 0 ? (
                                <div className="hb-co-empty-addr">
                                    <MapPin size={24} />
                                    <p>No saved delivery destination found.</p>
                                    <button
                                        type="button"
                                        className="hb-co-primary-btn"
                                        onClick={() => {
                                            setEditingAddress(null);
                                            setAddressModalOpen(true);
                                        }}
                                    >
                                        ADD SHIPPING ADDRESS
                                    </button>
                                </div>
                            ) : (
                                <div className="hb-co-addr-grid">
                                    {addresses.map((addr) => {
                                        const isSelected = addr.id === selectedAddressId;
                                        return (
                                            <div
                                                key={addr.id}
                                                className={`hb-co-addr-item ${isSelected ? 'selected' : ''}`}
                                                onClick={() => setSelectedAddressId(addr.id)}
                                            >
                                                <div className="hb-co-addr-top">
                                                    <div className="hb-co-radio">
                                                        {isSelected && <Check size={11} />}
                                                    </div>
                                                    <strong>{addr.full_name}</strong>
                                                    {addr.is_default && (
                                                        <span className="hb-co-badge">DEFAULT</span>
                                                    )}
                                                    <button
                                                        type="button"
                                                        className="hb-co-edit-addr"
                                                        title="Edit address"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setEditingAddress(addr);
                                                            setAddressModalOpen(true);
                                                        }}
                                                    >
                                                        <Edit3 size={13} />
                                                    </button>
                                                </div>
                                                <p>
                                                    {addr.street_address}, {addr.city}, {addr.state}{' '}
                                                    {addr.postal_code}, {addr.country}
                                                </p>
                                                <small>Tel: {addr.phone}</small>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>

                        {/* Step 2: Payment Method */}
                        <section className="hb-co-card">
                            <div className="hb-co-card-head">
                                <div>
                                    <span className="hb-co-step">STEP 02</span>
                                    <h2>PAYMENT METHOD</h2>
                                </div>
                            </div>

                            <div className="hb-co-pay-options">
                                <div
                                    className={`hb-co-pay-card ${paymentMethod === 'razorpay' ? 'selected' : ''}`}
                                    onClick={() => setPaymentMethod('razorpay')}
                                >
                                    <div className="hb-co-radio">
                                        {paymentMethod === 'razorpay' && <Check size={11} />}
                                    </div>
                                    <CreditCard size={20} />
                                    <div>
                                        <strong>Pay Online (Razorpay)</strong>
                                        <p>UPI, Credit / Debit Cards, NetBanking &amp; Wallets</p>
                                    </div>
                                </div>

                                <div
                                    className={`hb-co-pay-card ${paymentMethod === 'cod' ? 'selected' : ''}`}
                                    onClick={() => setPaymentMethod('cod')}
                                >
                                    <div className="hb-co-radio">
                                        {paymentMethod === 'cod' && <Check size={11} />}
                                    </div>
                                    <Banknote size={20} />
                                    <div>
                                        <strong>Cash on Delivery (COD)</strong>
                                        <p>Pay in cash or UPI upon white-glove doorstep delivery</p>
                                    </div>
                                </div>
                            </div>
                        </section>
                    </div>

                    {/* RIGHT COLUMN: ORDER SUMMARY */}
                    <aside className="hb-co-summary">
                        <h2>ORDER SUMMARY ({preview.items.length})</h2>

                        <div className="hb-co-items">
                            {preview.items.map((item) => (
                                <div key={item.id} className="hb-co-item">
                                    <img
                                        src={
                                            item.image_url ||
                                            'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=300'
                                        }
                                        alt={item.name}
                                    />
                                    <div className="hb-co-item-info">
                                        <h4>{item.name}</h4>
                                        {(item.selected_size || item.selected_color) && (
                                            <small>
                                                {[item.selected_size, item.selected_color]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                            </small>
                                        )}
                                        <span>
                                            Qty {item.quantity} × ₹
                                            {Number(item.unit_price).toLocaleString('en-IN')}
                                        </span>
                                    </div>
                                    <div className="hb-co-item-price">
                                        ₹{Number(item.item_total).toLocaleString('en-IN')}
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Promo Code */}
                        <div className="hb-co-coupon">
                            {appliedCoupon ? (
                                <div className="hb-co-coupon-applied">
                                    <div>
                                        <Tag size={14} />
                                        <span>
                                            Code <strong>{appliedCoupon}</strong> applied
                                        </span>
                                    </div>
                                    <button type="button" onClick={handleRemoveCoupon} disabled={applyingCoupon}>
                                        <X size={14} />
                                    </button>
                                </div>
                            ) : (
                                <form onSubmit={handleApplyCoupon} className="hb-co-coupon-form">
                                    <input
                                        type="text"
                                        placeholder="PROMO CODE"
                                        value={couponInput}
                                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                                    />
                                    <button
                                        type="submit"
                                        disabled={applyingCoupon || !couponInput.trim()}
                                    >
                                        {applyingCoupon ? '...' : 'APPLY'}
                                    </button>
                                </form>
                            )}
                            {couponMsg && (
                                <p className={`hb-co-coupon-msg ${appliedCoupon ? 'ok' : 'err'}`}>
                                    {couponMsg}
                                </p>
                            )}
                        </div>

                        {/* Totals Breakdown */}
                        <div className="hb-co-totals">
                            <div className="hb-co-row">
                                <span>Subtotal</span>
                                <span>₹{Number(preview.subtotal).toLocaleString('en-IN')}</span>
                            </div>

                            {Number(preview.discount_amount) > 0 && (
                                <div className="hb-co-row discount">
                                    <span>Discount ({appliedCoupon})</span>
                                    <span>-₹{Number(preview.discount_amount).toLocaleString('en-IN')}</span>
                                </div>
                            )}

                            <div className="hb-co-row">
                                <span>
                                    <Truck size={13} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                                    Shipping
                                </span>
                                <span>
                                    {Number(preview.shipping_charge) === 0
                                        ? 'Complimentary'
                                        : `₹${Number(preview.shipping_charge).toLocaleString('en-IN')}`}
                                </span>
                            </div>

                            <div className="hb-co-row">
                                <span>GST (5%)</span>
                                <span>₹{Number(preview.tax_amount).toLocaleString('en-IN')}</span>
                            </div>

                            <div className="hb-co-grand">
                                <span>TOTAL PAYABLE</span>
                                <strong>₹{Number(preview.total_amount).toLocaleString('en-IN')}</strong>
                            </div>
                        </div>

                        <button
                            type="button"
                            className="hb-co-place-btn"
                            disabled={submitting || !selectedAddressId || !preview.can_checkout}
                            onClick={handlePlaceOrder}
                        >
                            <span>
                                {submitting
                                    ? 'PROCESSING...'
                                    : paymentMethod === 'razorpay'
                                      ? `PAY ₹${Number(preview.total_amount).toLocaleString('en-IN')}`
                                      : 'PLACE COD ORDER'}
                            </span>
                            <ArrowRight size={15} />
                        </button>
                    </aside>
                </div>
            </div>

            <CheckoutAddressModal
                isOpen={addressModalOpen}
                onClose={() => setAddressModalOpen(false)}
                editingAddress={editingAddress}
                onSaved={(savedAddr) => loadAddresses(savedAddr?.id)}
            />
        </div>
    );
}

export default Checkout;