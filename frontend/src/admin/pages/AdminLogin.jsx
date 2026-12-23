import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Eye,
    EyeOff,
    Mail,
    LockKeyhole,
    ArrowRight,
    ShieldCheck,
    ArrowLeft,
} from 'lucide-react';

import axiosInstance from '../../api/axiosInstance';
import adminLogin from '../../api/authService';

import './AdminLogin.css';

function AdminLogin() {
   const navigate = useNavigate();


    const [showPassword, setShowPassword] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);




const handleSubmit = async (e) => {
    e.preventDefault();

    setError('');
    setLoading(true);

    try {
        // Step 1: Get JWT tokens
        const data = await adminLogin(email, password);

        // Step 2: Verify admin permission
        await axiosInstance.get('/auth/admin/dashboard/', {
            headers: {
                Authorization: `Bearer ${data.access}`,
            },
        });

        // Step 3: Store tokens for this browser session
        sessionStorage.setItem('access_token', data.access);
        sessionStorage.setItem('refresh_token', data.refresh);

        navigate('/admin/dashboard');

        console.log('Admin authentication successful');

    } catch (error) {
        sessionStorage.removeItem('access_token');
        sessionStorage.removeItem('refresh_token');

        if (error.response?.status === 401) {
            setError('Invalid email or password.');
        } else if (error.response?.status === 403) {
            setError('You are not authorized to access the admin panel.');
        } else {
            setError('Something went wrong. Please try again.');
        }
    } finally {
        setLoading(false);
    }
};

    return (
        <main className="admin-login">

            {/* LEFT BRANDING PANEL */}
            <section className="login-brand-panel">

                <div className="brand-border">

                    <header className="brand-header">
                        <span className="brand-eyebrow">
                            BESPOKE ENTERPRISE
                        </span>

                        <h1>HERRINGBONE</h1>

                        <span className="brand-location">
                            SAVILE ROW · MILANO
                        </span>
                    </header>

                    <div className="brand-content">

                        <span className="portal-label">
                            <LockKeyhole size={12} />
                            RESTRICTED ADMINISTRATIVE PORTAL
                        </span>

                        <h2>
                            The Herringbone
                            <br />
                            Atelier
                        </h2>

                        <p>
                            A private workspace for managing the
                            HERRINGBONE store — overseeing bespoke
                            commissions, patron dossiers, sartorial
                            inventory, and white-glove logistics.
                        </p>

                        <div className="brand-divider"></div>

                        <div className="brand-meta">

                            <div>
                                <span>ENVIRONMENT</span>
                                <p>Production v4.2</p>
                            </div>

                            <div>
                                <span>ACCESS PROTOCOL</span>
                                <p>Tier 1 Clearance</p>
                            </div>

                        </div>

                    </div>

                    <footer className="brand-footer">
                        <span>© 2026 HERRINGBONE Sartorial Ltd.</span>
                        <span>SYS_ID: HBG-ADM-LON-01</span>
                    </footer>

                </div>

            </section>

            {/* RIGHT LOGIN PANEL */}
            <section className="login-form-panel">

                <div className="login-container">

                    <header className="login-topbar">
                        <span className="gateway-status">
                            <span className="status-dot"></span>
                            GATEWAY ACTIVE
                        </span>

                        <a href="/" className="storefront-link">
                            <ArrowLeft size={12} />
                            Return to Storefront
                        </a>
                    </header>

                    <div className="login-heading">

                        <span className="authorization-label">
                            AUTHORIZED ACCESS ONLY
                        </span>

                        <h2>Administrator Login</h2>

                        <p>
                            Sign in to access your store management
                            workspace. Please provide your authorized
                            atelier credentials.
                        </p>

                    </div>

                    <form
                        className="login-form"
                        onSubmit={handleSubmit}
                    >

                        {/* EMAIL */}
                        <div className="form-group">

                            <label htmlFor="email">
                                EMAIL ADDRESS <span>*</span>
                            </label>

                            <div className="input-wrapper">
                                <Mail size={15} />

                                <input
                                    id="email"
                                    type="email"
                                    placeholder="admin@herringbone.com"
                                    value={email}
                                    onChange={(e) =>
                                        setEmail(e.target.value)
                                    }
                                    required
                                />
                            </div>

                        </div>

                        {/* PASSWORD */}
                        <div className="form-group">

                            <div className="password-label-row">
                                <label htmlFor="password">
                                    PASSWORD <span>*</span>
                                </label>

                                <a href="/admin/forgot-password">
                                    Forgot Password?
                                </a>
                            </div>

                            <div className="input-wrapper">
                                <LockKeyhole size={15} />

                                <input
                                    id="password"
                                    type={showPassword ? 'text' : 'password'}
                                    placeholder="Enter your password"
                                    value={password}
                                    onChange={(e) =>
                                        setPassword(e.target.value)
                                    }
                                    required
                                />

                                <button
                                    type="button"
                                    className="password-toggle"
                                    onClick={() =>
                                        setShowPassword(!showPassword)
                                    }
                                    aria-label={
                                        showPassword
                                            ? 'Hide password'
                                            : 'Show password'
                                    }
                                >
                                    {showPassword
                                        ? <EyeOff size={16} />
                                        : <Eye size={16} />
                                    }
                                </button>

                            </div>

                        </div>

                       {error && (
                          <p className="login-error">
                            {error}
                          </p>
                        )}

                        {/* SIGN IN */}
                        <button
                            type="submit"
                            className="login-submit"
                            disabled={loading}
                        >
                            {loading ? 'AUTHENTICATING...' : 'SIGN IN TO ADMIN'}
                            {!loading && <ArrowRight size={16} />}
                        </button>

                    </form>



                    {/* SECURITY NOTICE */}
                    <div className="security-notice">

                        <ShieldCheck size={16} />

                        <p>
                            Restricted access for authorized store
                            administrators. Unauthorized attempts to
                            inspect or access this atelier workstation
                            are logged under Savile Row compliance
                            guidelines.
                        </p>

                    </div>

                    {/* FOOTER */}
                    <footer className="login-footer">

                        <span>
                            HERRINGBONE Patron Archive © 2026
                        </span>

                        <div>
                            <a href="/privacy">Privacy Protocol</a>
                            <span>•</span>
                            <a href="mailto:support@herringbone.com">
                                Support Desk
                            </a>
                        </div>

                    </footer>

                </div>

            </section>

        </main>
    );
}

export default AdminLogin;
