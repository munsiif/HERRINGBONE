import { Link } from 'react-router-dom';
import { Search, User, Heart, ShoppingBag } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './Navbar.css';
import { useCart } from '../../context/CartContext';

function Navbar() {
    const { isAuthenticated, user } = useAuth();
    const { cartCount } = useCart();

    return (
        <>
            {/* Top Announcement Strip (scrolls away normally) */}
            <div className="hb-announcement">
                COMPLIMENTARY SHIPPING ON ORDERS ABOVE ₹2,999 · BESPOKE TAILORING AVAILABLE
            </div>

            {/* Sticky Main Navigation */}
            <header className="hb-header">
                <nav className="hb-nav">
                    <Link to="/" className="hb-logo">
                        <span className="hb-logo-title">HERRINGBONE</span>
                        <span className="hb-logo-sub">SAVILE ROW · MILANO</span>
                    </Link>

                   <ul className="hb-nav-links">
                       <li><Link to="/">HOME</Link></li>
                      <li><Link to="/shop?sort=newest">NEW ARRIVALS</Link></li>
                      <li><Link to="/shop">CLOTHING</Link></li>
                      <li><Link to="/shop?category=shoes">SHOES</Link></li>
                      <li><Link to="/shop?category=accessories">ACCESSORIES</Link></li>
                      <li><Link to="/shop">COLLECTIONS</Link></li>
                  </ul>

                    <div className="hb-nav-actions">
                        <button type="button" aria-label="Search"><Search size={18} /></button>
                        <Link
                            to={isAuthenticated ? '/profile' : '/login'}
                            aria-label={isAuthenticated ? `Profile (${user?.first_name || 'Account'})` : 'Sign In'}
                            title={isAuthenticated ? `${user?.first_name || 'Account'}` : 'Sign In'}
                        >
                            <User size={18} />
                        </Link>
                        <Link to="/wishlist" aria-label="Wishlist">
                            <Heart size={18} />
                        </Link>
                        <Link to="/cart" aria-label="Cart" className="hb-cart-btn">
                            <ShoppingBag size={18} />
                            <span className="hb-cart-badge">{cartCount}</span>
                        </Link>

                    </div>
                </nav>
            </header>
        </>
    );
}

export default Navbar;
