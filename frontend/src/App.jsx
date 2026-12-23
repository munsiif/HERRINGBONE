import {
    BrowserRouter,
    Routes,
    Route,
} from 'react-router-dom';

import { GoogleOAuthProvider } from '@react-oauth/google';

import { AuthProvider } from './context/AuthContext';
import { WishlistProvider } from './context/WishlistContext';
import { CartProvider } from './context/CartContext';

// Customer imports
import CustomerLayout from './customer/layouts/CustomerLayout';
import CustomerProtectedRoute from './customer/routes/CustomerProtectedRoute';
import GuestOnlyRoute from './customer/routes/GuestOnlyRoute';

import Home from './customer/pages/Home';
import Shop from './customer/pages/Shop';
import ProductDetail from './customer/pages/ProductDetail';
import Cart from './customer/pages/Cart';
import Wishlist from './customer/pages/Wishlist';
import Login from './customer/pages/Login';
import Register from './customer/pages/Register';
import ForgotPassword from './customer/pages/ForgotPassword';

import Profile from './customer/pages/Profile';
import EditProfile from './customer/pages/EditProfile';
import ChangePassword from './customer/pages/ChangePassword';
import ChangeEmail from './customer/pages/ChangeEmail';
import Addresses from './customer/pages/Addresses';
import Checkout from './customer/pages/Checkout';
import OrderSuccess from './customer/pages/OrderSuccess';
import OrderFailed from './customer/pages/OrderFailed';
import Orders from './customer/pages/Orders';
import OrderDetail from './customer/pages/OrderDetail';

// Admin imports
import AdminLogin from './admin/pages/AdminLogin';
import AdminProtectedRoute from './admin/routes/AdminProtectedRoute';
import AdminLayout from './admin/layouts/AdminLayout';

import AdminDashboard from './admin/pages/AdminDashboard';
import Customers from './admin/pages/Customers';
import AdminCategories from './admin/pages/AdminCategories';
import AdminProducts from './admin/pages/AdminProducts';
import ProductCreate from './admin/pages/ProductCreate';
import ProductEdit from './admin/pages/ProductEdit';
import ProductDetails from './admin/pages/ProductDetails';
import AdminOrders from './admin/pages/AdminOrders';
import AdminOrderDetail from './admin/pages/AdminOrderDetail';
import AdminInventory from './admin/pages/AdminInventory';
import AdminCoupons from './admin/pages/AdminCoupons';
import CouponCreate from './admin/pages/CouponCreate';
import CouponEdit from './admin/pages/CouponEdit';
import CouponDetails from './admin/pages/CouponDetails';
import AdminReviews from './admin/pages/AdminReviews';
import AdminReviewDetail from './admin/pages/AdminReviewDetail';
import AdminReports from './admin/pages/AdminReports/AdminReports';
import AdminSettings from './admin/pages/AdminSettings/AdminSettings';

function App() {
    return (
        <GoogleOAuthProvider
            clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID || ''}
        >
            <AuthProvider>
                <WishlistProvider>
                    <CartProvider>
                        <BrowserRouter>
                            <Routes>

                                {/* Customer Storefront */}
                                <Route element={<CustomerLayout />}>
                                    <Route path="/" element={<Home />} />
                                    <Route path="/shop" element={<Shop />} />
                                    <Route path="/products/:slug" element={<ProductDetail />} />

                                    { /* Guest-only routes (redirect logged-in users to /) */}
                                    <Route element={<GuestOnlyRoute />}>
                                        <Route path="/login" element={<Login />} />
                                        <Route path="/register" element={<Register />} />
                                        <Route path="/forgot-password" element={<ForgotPassword />} />
                                    </Route>

                                    {/* Protected Customer Account */}
                                    <Route element={<CustomerProtectedRoute />}>
                                        <Route path="/profile" element={<Profile />} />
                                        <Route path="/profile/edit" element={<EditProfile />} />
                                        <Route path="/profile/change-password" element={<ChangePassword />} />
                                        <Route path="/profile/change-email" element={<ChangeEmail />} />
                                        <Route path="/profile/addresses" element={<Addresses />} />
                                        <Route path="/cart" element={<Cart />} />
                                        <Route path="/wishlist" element={<Wishlist />} />
                                        <Route path="/checkout" element={<Checkout />} />
                                        <Route path="/checkout/success/:orderId" element={<OrderSuccess />} />
                                        <Route path="/checkout/failed/:orderId" element={<OrderFailed />} />
                                        <Route path="/orders" element={<Orders />} />
                                        <Route path="/orders/:orderId" element={<OrderDetail />} />
                                    </Route>
                                </Route>

                                {/* Admin Login */}
                                <Route
                                    path="/admin/login"
                                    element={<AdminLogin />}
                                />

                                {/* Protected Admin Section */}
                                <Route element={<AdminProtectedRoute />}>
                                    <Route element={<AdminLayout />}>
                                        <Route
                                            path="/admin/dashboard"
                                            element={<AdminDashboard />}
                                        />
                                        <Route
                                            path="/admin/customers"
                                            element={<Customers />}
                                        />
                                        <Route path="/admin/categories" element={<AdminCategories />} />
                                        <Route path="/admin/products" element={<AdminProducts />} />
                                        <Route path="/admin/products/new" element={<ProductCreate />} />
                                        <Route path="/admin/products/:productId" element={<ProductDetails />} />
                                        <Route path="/admin/products/:productId/edit" element={<ProductEdit />} />
                                        <Route path="/admin/orders" element={<AdminOrders />} />
                                        <Route path="/admin/orders/:orderId" element={<AdminOrderDetail />} />
                                        <Route path="/admin/inventory" element={<AdminInventory />} />
                                        <Route path="/admin/coupons" element={<AdminCoupons />} />
                                        <Route path="/admin/coupons/new" element={<CouponCreate />} />
                                        <Route path="/admin/coupons/:couponId" element={<CouponDetails />} />
                                        <Route path="/admin/coupons/:couponId/edit" element={<CouponEdit />} />
                                        <Route path="/admin/reviews" element={<AdminReviews />} />
                                        <Route path="/admin/reviews/:reviewId" element={<AdminReviewDetail />} />
                                        <Route path="/admin/reports" element={<AdminReports />} />
                                        <Route path="/admin/settings" element={<AdminSettings />} />
                                    </Route>
                                </Route>
                                <Route path="/checkout" element={<Checkout />} />
                                <Route path="/checkout/success/:orderId" element={<OrderSuccess />} />
                                <Route path="/checkout/failed/:orderId" element={<OrderFailed />} />
                                <Route path="/orders" element={<Orders />} />
                                <Route path="/orders/:orderId" element={<OrderDetail />} />
                            </Routes>
                        </BrowserRouter>
                    </CartProvider>
                </WishlistProvider>
            </AuthProvider>
        </GoogleOAuthProvider>
    );
}

export default App;
