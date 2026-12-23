import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { useWishlist } from './WishlistContext';
import {
    fetchCart,
    addCartItem,
    updateCartItemQty,
    removeCartItem,
} from '../api/cartService';

const CartContext = createContext(null);

const EMPTY_CART = { items: [], total_items: 0, cart_total: '0.00', can_checkout: false };

export function CartProvider({ children }) {
    const { isAuthenticated } = useAuth();
    const { refreshWishlist } = useWishlist();
    const [cart, setCart] = useState(EMPTY_CART);
    const [loading, setLoading] = useState(false);

    const refreshCart = useCallback(async () => {
        if (!isAuthenticated) {
            setCart(EMPTY_CART);
            return;
        }
        try {
            setLoading(true);
            const data = await fetchCart();
            setCart(data);
        } catch {
            setCart(EMPTY_CART);
        } finally {
            setLoading(false);
        }
    }, [isAuthenticated]);

    useEffect(() => {
        refreshCart();
    }, [refreshCart]);

    const addToCart = async (productId, quantity = 1, selectedSize = '', selectedColor = '') => {
        const res = await addCartItem(productId, quantity, selectedSize, selectedColor);
        setCart(res.cart);
        refreshWishlist();
        return res;
    };

    const updateQuantity = async (itemId, quantity) => {
        const res = await updateCartItemQty(itemId, quantity);
        setCart(res.cart);
        return res;
    };

    const removeItem = async (itemId) => {
        const res = await removeCartItem(itemId);
        setCart(res.cart);
        return res;
    };

    return (
        <CartContext.Provider
            value={{
                cart,
                cartCount: cart.total_items || 0,
                loading,
                refreshCart,
                addToCart,
                updateQuantity,
                removeItem,
            }}
        >
            {children}
        </CartContext.Provider>
    );
}

export function useCart() {
    const ctx = useContext(CartContext);
    if (!ctx) throw new Error('useCart must be used inside CartProvider');
    return ctx;
}