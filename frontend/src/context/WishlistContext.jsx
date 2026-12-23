import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { useAuth } from './AuthContext';
import { fetchWishlist, toggleWishlistApi } from '../api/wishlistService';

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
    const { isAuthenticated } = useAuth();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const [toastMessage, setToastMessage] = useState('');

    const showToast = useCallback((msg) => {
        setToastMessage(msg);
        setTimeout(() => {
            setToastMessage((curr) => (curr === msg ? '' : curr));
        }, 3500);
    }, []);

    const refreshWishlist = useCallback(async () => {
        if (!isAuthenticated) {
            setItems([]);
            return;
        }
        try {
            setLoading(true);
            const data = await fetchWishlist();
            setItems(data.items || []);
        } catch {
            setItems([]);
        } finally {
            setLoading(false);
        }
    }, [isAuthenticated]);

    useEffect(() => {
        refreshWishlist();
    }, [refreshWishlist]);

    const wishlistedIds = useMemo(
        () => new Set(items.map((item) => item.product_id)),
        [items]
    );

    const isWishlisted = (productId) => wishlistedIds.has(productId);

    const toggleWishlist = async (productId) => {
        const res = await toggleWishlistApi(productId);
        setItems(res.wishlist?.items || []);
        showToast(res.added ? 'Added to wishlist.' : 'Removed from wishlist.');
        return res;
    };

    return (
        <WishlistContext.Provider
            value={{
                items,
                wishlistCount: items.length,
                loading,
                toastMessage,
                showToast,
                clearToast: () => setToastMessage(''),
                isWishlisted,
                toggleWishlist,
                refreshWishlist,
            }}
        >
            {children}
        </WishlistContext.Provider>
    );
}

export function useWishlist() {
    const ctx = useContext(WishlistContext);
    if (!ctx) throw new Error('useWishlist must be used inside WishlistProvider');
    return ctx;
}
