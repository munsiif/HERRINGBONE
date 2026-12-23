import { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
    LayoutGrid,
    User,
    Package,
    MapPin,
    Heart,
    KeyRound,
    LogOut,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWishlist } from '../../context/WishlistContext';
import { fetchOrders } from '../../api/checkoutService';
import './CustomerSidebar.css';

function CustomerSidebar({ orderCount: propOrderCount }) {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const { logout } = useAuth();
    const wishlistCtx = useWishlist?.();
    const wishlistCount =
        wishlistCtx?.wishlist?.length ?? wishlistCtx?.items?.length ?? 0;

    const [fetchedOrderCount, setFetchedOrderCount] = useState(0);

    useEffect(() => {
        if (typeof propOrderCount === 'number') return;
        let active = true;
        fetchOrders()
            .then((data) => {
                if (active && Array.isArray(data)) {
                    setFetchedOrderCount(data.length);
                }
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [propOrderCount]);

    const displayOrderCount =
        typeof propOrderCount === 'number' ? propOrderCount : fetchedOrderCount;

    const isSecurityActive =
        pathname.startsWith('/profile/change-password') ||
        pathname.startsWith('/profile/change-email');

    const handleLogout = () => {
        logout();
        navigate('/login', { replace: true });
    };

    return (
        <aside className="hb-account-sidebar">
            <nav className="hb-account-nav">
                <NavLink
                    to="/profile"
                    end
                    className={({ isActive }) => (isActive ? 'active' : '')}
                >
                    <LayoutGrid size={14} />
                    <span>DASHBOARD</span>
                </NavLink>

                <NavLink
                    to="/profile/edit"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                >
                    <User size={14} />
                    <span>MY PROFILE</span>
                </NavLink>

                <NavLink
                    to="/orders"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                >
                    <Package size={14} />
                    <span>MY ORDERS</span>
                    {displayOrderCount > 0 && (
                        <em className="hb-side-count">{displayOrderCount}</em>
                    )}
                </NavLink>

                <NavLink
                    to="/profile/addresses"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                >
                    <MapPin size={14} />
                    <span>MY ADDRESSES</span>
                </NavLink>

                <NavLink
                    to="/wishlist"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                >
                    <Heart size={14} />
                    <span>MY WISHLIST</span>
                    {wishlistCount > 0 && (
                        <em className="hb-side-count">{wishlistCount}</em>
                    )}
                </NavLink>

                <NavLink
                    to="/profile/change-password"
                    className={({ isActive }) =>
                        isActive || isSecurityActive ? 'active' : ''
                    }
                >
                    <KeyRound size={14} />
                    <span>SECURITY</span>
                </NavLink>
            </nav>

            <button
                type="button"
                className="hb-account-logout"
                onClick={handleLogout}
            >
                <LogOut size={14} />
                <span>LOGOUT</span>
            </button>
        </aside>
    );
}

export default CustomerSidebar;
