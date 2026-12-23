import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
    setCustomerTokens,
    clearCustomerTokens,
} from '../api/customerAxios';
import {
    customerLogin,
    requestLoginOtp,
    verifyLoginOtp,
    googleLogin,
    getCustomerProfile,
} from '../api/customerAuthService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    const loadUser = useCallback(async () => {
        const token =
            localStorage.getItem('customer_access_token') ||
            sessionStorage.getItem('customer_access_token');

        if (!token) {
            setUser(null);
            setLoading(false);
            return;
        }

        try {
            const profile = await getCustomerProfile();
            setUser(profile);
        } catch {
            clearCustomerTokens();
            setUser(null);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadUser();
    }, [loadUser]);

    const login = async (email, password, remember = false) => {
        const data = await customerLogin(email, password);
        if (data.requires_otp) {
            return data;
        }
        setCustomerTokens(data.access, data.refresh, remember);
        try {
            const profile = await getCustomerProfile();
            setUser(profile);
        } catch {
            setUser(data.user);
        }
        return data;
    };

    const sendLoginOtp = async (email) => {
        return await requestLoginOtp(email);
    };

    const completeLoginWithOtp = async (email, otp, remember = false) => {
        const data = await verifyLoginOtp(email, otp);
        setCustomerTokens(data.access, data.refresh, remember);
        try {
            const profile = await getCustomerProfile();
            setUser(profile);
        } catch {
            setUser(data.user);
        }
        return data;
    };
        const loginWithGoogle = async (credential, remember = true) => {
        const data = await googleLogin(credential);
        setCustomerTokens(data.access, data.refresh, remember);
        try {
            const profile = await getCustomerProfile();
            setUser(profile);
        } catch {
            setUser(data.user);
        }
        return data;
    };

    const logout = () => {
        clearCustomerTokens();
        setUser(null);
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                isAuthenticated: Boolean(user),
                loading,
                login,
                sendLoginOtp,
                completeLoginWithOtp,
                loginWithGoogle,
                logout,
                refreshUser: loadUser,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used inside an AuthProvider');
    }
    return context;
}
