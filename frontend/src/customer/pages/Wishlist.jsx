import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShoppingBag, Trash2, ShieldCheck } from 'lucide-react';
import { useWishlist } from '../../context/WishlistContext';
import { useCart } from '../../context/CartContext';
import CustomerSidebar from '../components/CustomerSidebar';
import './Login.css';
import './Profile.css';
import './Wishlist.css';

function Wishlist() {
    const { items, loading, toggleWishlist, showToast } = useWishlist();
    const { addToCart } = useCart();
    const [busyId, setBusyId] = useState(null);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    const handleMoveToBag = async (item) => {
        setError('');
        setSuccessMsg('');
        setBusyId(item.id);
        try {
            await addToCart(item.product_id, 1);
            const msg = `"${item.name}" added to your shopping bag.`;
            setSuccessMsg(msg);
            showToast(msg);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not add item to bag.');
        } finally {
            setBusyId(null);
        }
    };

    const handleRemove = async (productId, itemId) => {
        setError('');
        setBusyId(itemId);
        try {
            await toggleWishlist(productId);
        } catch {
            setError('Failed to remove item from wishlist.');
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div className="hb-account-page">
            <div className="hb-auth-topbar">
                <div className="hb-auth-breadcrumbs">
                    <Link to="/">HOME</Link>
                    <span>/</span>
                    <Link to="/profile">MY ACCOUNT</Link>
                    <span>/</span>
                    <strong>WISHLIST ({items.length})</strong>
                </div>
                <div className="hb-auth-protocol">
                    <ShieldCheck size={13} />
                    <span>SAVED PIECES · CURATED SELECTION</span>
                </div>
            </div>

            <div className="hb-account-container">
                <CustomerSidebar />

                <section className="hb-account-card">
                    <div className="hb-account-card-head">
                        <div>
                            <span className="hb-eyebrow">SAVED PIECES</span>
                            <h1>YOUR WISHLIST</h1>
                            <p>Review and move your saved Savile Row &amp; Milano garments to your bag.</p>
                        </div>
                    </div>

                    {successMsg && (
                        <div className="hb-auth-success-banner">{successMsg}</div>
                    )}
                    {error && <div className="hb-wish-error">{error}</div>}

                    {loading ? (
                        <div className="hb-wish-status">Loading your wishlist...</div>
                    ) : items.length === 0 ? (
                    <div className="hb-wish-empty">
                        <Heart size={34} />
                        <h2>Your Wishlist is Empty</h2>
                        <p>Save your favorite Savile Row &amp; Milano pieces for later.</p>
                        <Link to="/shop" className="hb-wish-shop-btn">EXPLORE COLLECTION</Link>
                    </div>
                ) : (
                    <div className="hb-wish-grid">
                        {items.map((item) => {
                            const displayPrice =
                                item.discount_price && Number(item.discount_price) < Number(item.price)
                                    ? item.discount_price
                                    : item.price;

                            return (
                                <article key={item.id} className="hb-wish-card">
                                    <Link to={`/products/${item.slug}`} className="hb-wish-img">
                                        <img
                                            src={
                                                item.image_url ||
                                                'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=500'
                                            }
                                            alt={item.name}
                                        />
                                    </Link>

                                    <div className="hb-wish-body">
                                        <span className="hb-wish-cat">{item.category_name}</span>
                                        <Link to={`/products/${item.slug}`}>
                                            <h3>{item.name}</h3>
                                        </Link>
                                        <p className="hb-wish-price">
                                            ₹{Number(displayPrice).toLocaleString('en-IN')}
                                        </p>

                                        <div className="hb-wish-actions">
                                            <button
                                                type="button"
                                                className="hb-wish-bag-btn"
                                                disabled={!item.is_available || busyId === item.id}
                                                onClick={() => handleMoveToBag(item)}
                                            >
                                                <ShoppingBag size={14} />
                                                <span>{item.is_available ? 'MOVE TO BAG' : 'UNAVAILABLE'}</span>
                                            </button>
                                            <button
                                                type="button"
                                                className="hb-wish-del-btn"
                                                disabled={busyId === item.id}
                                                onClick={() => handleRemove(item.product_id, item.id)}
                                                aria-label="Remove from wishlist"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
                </section>
            </div>
        </div>
    );
}

export default Wishlist;
