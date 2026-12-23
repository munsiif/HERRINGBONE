import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { XCircle, RotateCcw } from 'lucide-react';
import {
    fetchOrderDetail,
    retryOrderPayment,
    verifyRazorpayPayment,
    recordPaymentFailure,
    loadRazorpayScript,
} from '../../api/checkoutService';
import './Checkout.css';

function OrderFailed() {
    const { orderId } = useParams();
    const location = useLocation();
    const navigate = useNavigate();

    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [retrying, setRetrying] = useState(false);
    const [reason, setReason] = useState(
        location.state?.reason || 'Your online payment could not be completed.'
    );

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                const data = await fetchOrderDetail(orderId);
                if (!active) return;
                if (data.payment_status === 'paid') {
                    navigate(`/checkout/success/${data.id}`, { replace: true });
                    return;
                }
                setOrder(data);
            } catch {
                if (active) setReason('Unable to load order details.');
            } finally {
                if (active) setLoading(false);
            }
        })();
        return () => {
            active = false;
        };
    }, [orderId, navigate]);

    const handleRetry = async () => {
        setRetrying(true);
        try {
            const res = await retryOrderPayment(orderId);
            const rzpConfig = res.razorpay;

            const loaded = await loadRazorpayScript();
            if (!loaded) {
                setReason('Failed to load Razorpay gateway. Check your internet connection.');
                setRetrying(false);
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
                            order_id: Number(orderId),
                            razorpay_order_id: response.razorpay_order_id,
                            razorpay_payment_id: response.razorpay_payment_id,
                            razorpay_signature: response.razorpay_signature,
                        });
                        navigate(`/checkout/success/${orderId}`, { replace: true });
                    } catch (err) {
                        setReason(
                            err.response?.data?.error ||
                                'Verification failed. Please try again.'
                        );
                        setRetrying(false);
                    }
                },
                modal: {
                    ondismiss: async () => {
                        if (handled) return;
                        handled = true;
                        try {
                            await recordPaymentFailure(Number(orderId));
                        } catch {
                            // ignore
                        }
                        setReason('Payment window closed before completion.');
                        setRetrying(false);
                    },
                },
            };

            const rzp = new window.Razorpay(options);
            rzp.on('payment.failed', async (response) => {
                if (handled) return;
                handled = true;
                try {
                    await recordPaymentFailure(Number(orderId));
                } catch {
                    // ignore
                }
                setReason(response.error?.description || 'Payment failed. Please try another method.');
                setRetrying(false);
            });

            rzp.open();
        } catch (err) {
            setReason(err.response?.data?.error || 'Could not initiate payment retry.');
            setRetrying(false);
        }
    };

    if (loading) return <div className="hb-co-loading">Loading payment status...</div>;

    return (
        <div className="hb-co-result-page">
            <div className="hb-co-result-card">
                <XCircle size={44} className="hb-co-fail-icon" />
                <span className="hb-co-step">ORDER #{orderId} · PAYMENT INCOMPLETE</span>
                <h1>PAYMENT UNSUCCESSFUL</h1>
                <p className="hb-co-result-sub">{reason}</p>

                {order && (
                    <div className="hb-co-result-items">
                        <div className="hb-co-result-row">
                            <span>Order Reference</span>
                            <strong>#{order.id} (Reserved — No Duplicate Created)</strong>
                        </div>
                        <div className="hb-co-result-total">
                            <span>AMOUNT DUE</span>
                            <strong>₹{Number(order.total_amount).toLocaleString('en-IN')}</strong>
                        </div>
                    </div>
                )}

                <div className="hb-co-result-actions">
                    <button
                        type="button"
                        className="hb-co-primary-btn"
                        disabled={retrying}
                        onClick={handleRetry}
                    >
                        <RotateCcw size={14} />
                        <span>{retrying ? 'OPENING RAZORPAY...' : 'RETRY PAYMENT'}</span>
                    </button>
                    <Link to="/shop" className="hb-co-secondary-btn">
                        CONTINUE SHOPPING
                    </Link>
                </div>
            </div>
        </div>
    );
}

export default OrderFailed;