import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2, ShoppingBag, AlertTriangle, ArrowRight } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import './Cart.css';

function Cart() {
    const navigate = useNavigate();
    const { cart, loading, updateQuantity, removeItem } = useCart();
    const [busyId, setBusyId] = useState(null);
    const [error, setError] = useState('');

    const handleQtyChange = async (item, newQty) => {
        setError('');
        setBusyId(item.id);
        try {
            await updateQuantity(item.id, newQty);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not update quantity.');
        } finally {
            setBusyId(null);
        }
    };

    const handleRemove = async (itemId) => {
        setError('');
        setBusyId(itemId);
        try {
            await removeItem(itemId);
        } catch {
            setError('Failed to remove item.');
        } finally {
            setBusyId(null);
        }
    };

    if (loading) {
        return <div className="hb-cart-status">Loading your shopping bag...</div>;
    }

    return (
        <div className="hb-cart-page">
            <div className="hb-cart-topbar">
                <Link to="/">HOME</Link>
                <span>/</span>
                <strong>SHOPPING BAG ({cart.total_items})</strong>
            </div>

            <div className="hb-cart-container">
                <div className="hb-cart-head">
                    <span>YOUR SELECTION</span>
                    <h1>SHOPPING BAG</h1>
                </div>

                {error && <div className="hb-cart-error">{error}</div>}

                {cart.items.length === 0 ? (
                    <div className="hb-cart-empty">
                        <ShoppingBag size={34} />
                        <h2>Your Shopping Bag is Empty</h2>
                        <p>Explore our Savile Row &amp; Milano garments to begin.</p>
                        <Link to="/shop" className="hb-cart-shop-btn">EXPLORE COLLECTION</Link>
                    </div>
                ) : (
                    <div className="hb-cart-layout">
                        <div className="hb-cart-items">
                            {cart.items.map((item) => (
                                <article
                                    key={item.id}
                                    className={`hb-cart-item ${!item.is_valid ? 'invalid' : ''}`}
                                >
                                    <Link to={`/products/${item.slug}`} className="hb-cart-img">
                                        <img
                                            src={
                                                item.image_url ||
                                                'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=400'
                                            }
                                            alt={item.name}
                                        />
                                    </Link>

                                    <div className="hb-cart-details">
                                        <Link to={`/products/${item.slug}`}>
                                            <h3>{item.name}</h3>
                                        </Link>
                                        {(item.selected_size || item.selected_color) && (
                                            <span
                                                style={{
                                                    display: 'block',
                                                    fontSize: '11.5px',
                                                    color: '#6B7280',
                                                    marginBottom: '4px',
                                                }}
                                            >
                                                {[
                                                    item.selected_size ? `Size: ${item.selected_size}` : '',
                                                    item.selected_color ? `Color: ${item.selected_color}` : '',
                                                ]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                            </span>
                                        )}
                                        <span className="hb-cart-unit">
                                            ₹{Number(item.unit_price).toLocaleString('en-IN')} each
                                        </span>

                                        {!item.is_valid && (
                                            <p className="hb-cart-invalid-msg">
                                                <AlertTriangle size={13} /> {item.invalid_reason}
                                            </p>
                                        )}

                                        <div className="hb-cart-qty-row">
                                            <div className="hb-qty-control">
                                                <button
                                                    type="button"
                                                    disabled={busyId === item.id || item.quantity <= 1}
                                                    onClick={() => handleQtyChange(item, item.quantity - 1)}
                                                >
                                                    <Minus size={13} />
                                                </button>
                                                <span>{item.quantity}</span>
                                                <button
                                                    type="button"
                                                    disabled={busyId === item.id || item.quantity >= item.max_allowed}
                                                    onClick={() => handleQtyChange(item, item.quantity + 1)}
                                                >
                                                    <Plus size={13} />
                                                </button>
                                            </div>

                                            <button
                                                type="button"
                                                className="hb-cart-remove"
                                                disabled={busyId === item.id}
                                                onClick={() => handleRemove(item.id)}
                                            >
                                                <Trash2 size={14} /> Remove
                                            </button>
                                        </div>
                                    </div>

                                    <div className="hb-cart-item-total">
                                        ₹{Number(item.item_total).toLocaleString('en-IN')}
                                    </div>
                                </article>
                            ))}
                        </div>

                        <aside className="hb-cart-summary">
                            <h2>ORDER SUMMARY</h2>
                            <div className="hb-summary-row">
                                <span>Items ({cart.total_items})</span>
                                <span>₹{Number(cart.cart_total).toLocaleString('en-IN')}</span>
                            </div>
                            <div className="hb-summary-row">
                                <span>Shipping</span>
                                <span>{Number(cart.cart_total) >= 2999 ? 'Complimentary' : 'Calculated next'}</span>
                            </div>
                            <div className="hb-summary-total">
                                <span>TOTAL</span>
                                <strong>₹{Number(cart.cart_total).toLocaleString('en-IN')}</strong>
                            </div>

                            {!cart.can_checkout && (
                                <p className="hb-checkout-blocked">
                                    Remove or adjust unavailable items above to proceed to checkout.
                                </p>
                            )}

                            <button
                                type="button"
                                className="hb-checkout-btn"
                                disabled={!cart.can_checkout}
                                onClick={() => navigate('/checkout')}
                            >
                                <span>PROCEED TO CHECKOUT</span>
                                <ArrowRight size={15} />
                            </button>
                        </aside>
                    </div>
                )}
            </div>
        </div>
    );
}

export default Cart;