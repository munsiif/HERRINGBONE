import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Mail,
    Lock,
    Eye,
    EyeOff,
    ArrowRight,
    ShieldCheck,
    Calendar,
    Truck,
    KeyRound,
    HelpCircle,
    RefreshCw,
} from 'lucide-react';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '../../context/AuthContext';
import { resendOtp } from '../../api/customerAuthService';
import './Login.css';

function Login() {
    const navigate = useNavigate();
    const { login, sendLoginOtp, completeLoginWithOtp, loginWithGoogle } = useAuth();

    // 'password' | 'otp'
    const [loginMethod, setLoginMethod] = useState('password');
    // 'credentials' | 'otp_verify'
    const [step, setStep] = useState('credentials');

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [remember, setRemember] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({});
    const [apiError, setApiError] = useState('');
    const [loading, setLoading] = useState(false);

    // Login OTP state
    const [otpEmail, setOtpEmail] = useState('');
    const [otpCode, setOtpCode] = useState('');
    const [otpMessage, setOtpMessage] = useState('');
    const [expirySeconds, setExpirySeconds] = useState(300);
    const [resendCooldown, setResendCooldown] = useState(60);
    const [resending, setResending] = useState(false);

    useEffect(() => {
        if (step !== 'otp_verify') return;
        const timer = setInterval(() => {
            setExpirySeconds((prev) => (prev > 0 ? prev - 1 : 0));
            setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [step]);

    const formatTime = (secs) => {
        const mins = Math.floor(secs / 60);
        const rem = secs % 60;
        return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    };

    const validate = () => {
        const errors = {};
        const trimmedEmail = email.trim();

        if (!trimmedEmail) {
            errors.email = 'Email address is required.';
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
            errors.email = 'Please enter a valid email address.';
        }

        if (loginMethod === 'password') {
            if (!password || !password.trim()) {
                errors.password = 'Password is required.';
            } else if (password.length < 6) {
                errors.password = 'Password must be at least 6 characters.';
            }
        }

        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setApiError('');

        if (!validate()) return;

        setLoading(true);
        try {
            const normalizedEmail = email.trim().toLowerCase();

            if (loginMethod === 'password') {
                await login(normalizedEmail, password, remember);
                navigate('/', { replace: true });
                return;
            }

            // Email OTP mode
            await sendLoginOtp(normalizedEmail);
            setOtpEmail(normalizedEmail);
            setOtpCode('');
            setExpirySeconds(300);
            setResendCooldown(60);
            setOtpMessage('A 6-digit verification code has been sent to your email.');
            setStep('otp_verify');
        } catch (err) {
            const status = err.response?.status;
            const data = err.response?.data;

            if (status === 429) {
                setApiError('Too many login attempts. Please wait a minute and try again.');
            } else if (data?.error) {
                setApiError(data.error);
            } else if (data?.detail) {
                setApiError(data.detail);
            } else {
                setApiError('Unable to sign in. Please check your connection and try again.');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleOtpSubmit = async (e) => {
        e.preventDefault();
        setApiError('');
        setOtpMessage('');

        const cleanCode = otpCode.trim();
        if (!/^[0-9]{6}$/.test(cleanCode)) {
            setApiError('Please enter the 6-digit numeric verification code.');
            return;
        }

        if (expirySeconds === 0) {
            setApiError('This verification code has expired. Please request a new one.');
            return;
        }

        setLoading(true);
        try {
            await completeLoginWithOtp(otpEmail, cleanCode, remember);
            navigate('/', { replace: true });
        } catch (err) {
            const status = err.response?.status;
            const data = err.response?.data;
            if (status === 429) {
                setApiError('Too many verification attempts. Please wait a minute.');
            } else {
                setApiError(data?.error || 'Invalid or expired verification code.');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleResendOtp = async () => {
        if (resendCooldown > 0 || resending) return;
        setApiError('');
        setOtpMessage('');
        setResending(true);
        try {
            await resendOtp(otpEmail, 'login');
            setExpirySeconds(300);
            setResendCooldown(60);
            setOtpMessage('A new 6-digit verification code has been sent.');
        } catch (err) {
            const data = err.response?.data;
            setApiError(data?.error || 'Failed to resend verification code.');
        } finally {
            setResending(false);
        }
    };

    const handleGoogleSuccess = async (credentialResponse) => {
        setApiError('');
        setLoading(true);
        try {
            await loginWithGoogle(credentialResponse.credential, remember);
            navigate('/', { replace: true });
        } catch (err) {
            const data = err.response?.data;
            setApiError(data?.error || 'Google sign in failed. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="hb-auth-page">
            {/* Breadcrumb & Security Bar */}
            <div className="hb-auth-topbar">
                <div className="hb-auth-breadcrumbs">
                    <Link to="/">HOME</Link>
                    <span>/</span>
                    <span>ACCOUNT</span>
                    <span>/</span>
                    <strong>SIGN IN</strong>
                </div>
                <div className="hb-auth-protocol">
                    <ShieldCheck size={13} />
                    <span>ENCRYPTED SALON ACCESS · 256-BIT CLIENT PRIVILEGE PROTOCOL</span>
                </div>
            </div>

            {/* Main Split Card */}
            <section className="hb-auth-container">
                <div className="hb-auth-split">
                    {/* Left Editorial Column */}
                    <div className="hb-auth-visual">
                        <span className="hb-auth-loc-badge">EST. SAVILE ROW · MILANO</span>
                        <img
                            src="https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=900&q=85"
                            alt="Herringbone Patron"
                        />
                        <div className="hb-auth-visual-card">
                            <span className="hb-visual-eyebrow">— THE PATRON ARCHIVE</span>
                            <h2>
                                TIMELESS STYLE.
                                <br />
                                EFFORTLESS CONFIDENCE.
                            </h2>
                            <p>
                                The Herringbone Patron Archive provides seamless, confidential
                                access to your personal garment measurements, bespoke tailoring
                                consultations, and private salon appointments in London and Milan.
                            </p>
                            <div className="hb-visual-footer">
                                <span>MASTER CUTTER ADVISORY</span>
                                <span>MILANO · VIA BRERA</span>
                            </div>
                        </div>
                    </div>

                    {/* Right Form Column */}
                    <div className="hb-auth-form-panel">
                        {step === 'credentials' ? (
                            <>
                                <span className="hb-eyebrow">PATRON PRIVILEGE ACCESS</span>
                                <h1>WELCOME BACK</h1>
                                <p className="hb-auth-subtitle">
                                    Sign in with either your password or a one-time email verification code.
                                </p>

                                {/* Login Method Switcher (Password OR Email OTP) */}
                                <div className="hb-login-method-tabs">
                                    <button
                                        type="button"
                                        className={loginMethod === 'password' ? 'active' : ''}
                                        onClick={() => {
                                            setLoginMethod('password');
                                            setFieldErrors({});
                                            setApiError('');
                                        }}
                                    >
                                        PASSWORD
                                    </button>
                                    <button
                                        type="button"
                                        className={loginMethod === 'otp' ? 'active' : ''}
                                        onClick={() => {
                                            setLoginMethod('otp');
                                            setFieldErrors({});
                                            setApiError('');
                                        }}
                                    >
                                        EMAIL OTP
                                    </button>
                                </div>

                                {apiError && (
                                    <div className="hb-auth-alert" role="alert">
                                        {apiError}
                                    </div>
                                )}

                                <form className="hb-auth-form" onSubmit={handleSubmit} noValidate>
                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="login-email">EMAIL ADDRESS</label>
                                            <span className="hb-field-req">REQUIRED</span>
                                        </div>
                                        <div className={`hb-input-box ${fieldErrors.email ? 'has-error' : ''}`}>
                                            <Mail size={15} />
                                            <input
                                                id="login-email"
                                                type="email"
                                                placeholder="patron@herringbone.com"
                                                value={email}
                                                onChange={(e) => {
                                                    setEmail(e.target.value);
                                                    if (fieldErrors.email) {
                                                        setFieldErrors((prev) => ({ ...prev, email: '' }));
                                                    }
                                                }}
                                                autoComplete="email"
                                            />
                                        </div>
                                        {fieldErrors.email && (
                                            <span className="hb-field-error">{fieldErrors.email}</span>
                                        )}
                                    </div>

                                    {loginMethod === 'password' && (
                                        <div className="hb-field">
                                            <div className="hb-field-label-row">
                                                <label htmlFor="login-password">PASSWORD</label>
                                                <button
                                                    type="button"
                                                    className="hb-toggle-pw"
                                                    onClick={() => setShowPassword((prev) => !prev)}
                                                >
                                                    {showPassword ? (
                                                        <>
                                                            <EyeOff size={12} /> HIDE
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Eye size={12} /> SHOW
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                            <div className={`hb-input-box ${fieldErrors.password ? 'has-error' : ''}`}>
                                                <Lock size={15} />
                                                <input
                                                    id="login-password"
                                                    type={showPassword ? 'text' : 'password'}
                                                    placeholder="Enter your password"
                                                    value={password}
                                                    onChange={(e) => {
                                                        setPassword(e.target.value);
                                                        if (fieldErrors.password) {
                                                            setFieldErrors((prev) => ({ ...prev, password: '' }));
                                                        }
                                                    }}
                                                    autoComplete="current-password"
                                                />
                                            </div>
                                            {fieldErrors.password && (
                                                <span className="hb-field-error">{fieldErrors.password}</span>
                                            )}
                                        </div>
                                    )}

                                    <div className="hb-auth-options">
                                        <label className="hb-checkbox">
                                            <input
                                                type="checkbox"
                                                checked={remember}
                                                onChange={(e) => setRemember(e.target.checked)}
                                            />
                                            <span>Remember device for 30 days</span>
                                        </label>
                                        <Link to="/forgot-password" className="hb-forgot-link">
                                            Forgot Password?
                                        </Link>
                                    </div>

                                    <button
                                        type="submit"
                                        className="hb-auth-submit"
                                        disabled={loading}
                                    >
                                        <span>
                                            {loading
                                                ? 'PLEASE WAIT...'
                                                : loginMethod === 'password'
                                                    ? 'SIGN IN TO YOUR ARCHIVE'
                                                    : 'SEND EMAIL OTP'}
                                        </span>
                                        <ArrowRight size={15} />
                                    </button>
                                </form>

                                <div className="hb-oauth-divider">
                                    <span>OR PRIVILEGED SSO</span>
                                </div>

                                <div className="hb-google-btn-wrap">
                                    <GoogleLogin
                                        onSuccess={handleGoogleSuccess}
                                        onError={() => setApiError('Google sign in was cancelled or failed.')}
                                        theme="outline"
                                        size="large"
                                        text="continue_with"
                                        width="100%"
                                    />
                                </div>

                                <p className="hb-auth-switch">
                                    Don&apos;t have an account?{' '}
                                    <Link to="/register">CREATE AN ACCOUNT</Link>
                                </p>

                                <div className="hb-auth-concierge">
                                    <HelpCircle size={15} />
                                    <div>
                                        <strong>ASSISTED PATRON RECOVERY</strong>
                                        <p>
                                            Connect directly with your dedicated atelier concierge for
                                            immediate account assistance at{' '}
                                            <a href="mailto:concierge@herringbone.com">
                                                concierge@herringbone.com
                                            </a>
                                            .
                                        </p>
                                    </div>
                                </div>
                            </>
                        ) : (
                            <div className="hb-login-otp-panel">
                                <span className="hb-eyebrow">EMAIL OTP SIGN-IN</span>
                                <h1>ENTER EMAIL OTP</h1>
                                <p className="hb-auth-subtitle">
                                    We sent a 6-digit verification code to{' '}
                                    <strong>{otpEmail}</strong>.
                                </p>

                                {otpMessage && (
                                    <div className="hb-login-success-banner">{otpMessage}</div>
                                )}
                                {apiError && (
                                    <div className="hb-auth-alert" role="alert">
                                        {apiError}
                                    </div>
                                )}

                                <form className="hb-auth-form" onSubmit={handleOtpSubmit} noValidate>
                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="login-otp-code">6-DIGIT VERIFICATION CODE</label>
                                            <span className="hb-login-otp-timer">
                                                {expirySeconds > 0
                                                    ? `EXPIRES IN ${formatTime(expirySeconds)}`
                                                    : 'CODE EXPIRED'}
                                            </span>
                                        </div>
                                        <div className="hb-input-box">
                                            <input
                                                id="login-otp-code"
                                                type="text"
                                                inputMode="numeric"
                                                maxLength={6}
                                                placeholder="Enter 6-digit code"
                                                value={otpCode}
                                                onChange={(e) =>
                                                    setOtpCode(e.target.value.replace(/\D/g, ''))
                                                }
                                                className="hb-login-otp-input"
                                            />
                                        </div>
                                    </div>

                                    <button
                                        type="submit"
                                        className="hb-auth-submit"
                                        disabled={loading || expirySeconds === 0}
                                    >
                                        <span>{loading ? 'SIGNING IN...' : 'VERIFY & SIGN IN'}</span>
                                        <ArrowRight size={15} />
                                    </button>
                                </form>

                                <div className="hb-login-otp-actions">
                                    <button
                                        type="button"
                                        className="hb-login-resend-btn"
                                        onClick={handleResendOtp}
                                        disabled={resendCooldown > 0 || resending}
                                    >
                                        <RefreshCw size={13} />
                                        <span>
                                            {resending
                                                ? 'SENDING...'
                                                : resendCooldown > 0
                                                    ? `RESEND IN ${resendCooldown}S`
                                                    : 'RESEND OTP'}
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        className="hb-login-back-btn"
                                        onClick={() => {
                                            setStep('credentials');
                                            setApiError('');
                                            setOtpMessage('');
                                        }}
                                    >
                                        Back to Sign In
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Privilege Cards */}
                <div className="hb-privileges-grid">
                    <article className="hb-privilege-card">
                        <div className="hb-privilege-icon">
                            <KeyRound size={16} />
                        </div>
                        <span className="hb-privilege-tag">PRIVILEGE I</span>
                        <h3>Bespoke Measurement Vault</h3>
                        <p>
                            Guaranteed 256-bit encryption of your bespoke collar circumference,
                            lapel break, armhole pitch, and trouser break specifications.
                        </p>
                        <span className="hb-privilege-foot">END-TO-END ENCRYPTED</span>
                    </article>

                    <article className="hb-privilege-card">
                        <div className="hb-privilege-icon">
                            <Calendar size={16} />
                        </div>
                        <span className="hb-privilege-tag">PRIVILEGE II</span>
                        <h3>Priority Salon Reservations</h3>
                        <p>
                            One-touch priority booking for private salon appointments at 12 Savile
                            Row London, Via Monte Napoleone Milano, or private trunk shows.
                        </p>
                        <span className="hb-privilege-foot">INSTANT SALON CONCIERGE</span>
                    </article>

                    <article className="hb-privilege-card">
                        <div className="hb-privilege-icon">
                            <Truck size={16} />
                        </div>
                        <span className="hb-privilege-tag">PRIVILEGE III</span>
                        <h3>Discreet Global Despatch</h3>
                        <p>
                            Real-time sartorial logistics tracking for your bespoke orders,
                            silk accessory replenishments, and international garment transfers.
                        </p>
                        <span className="hb-privilege-foot">INSURED COURIER SERVICE</span>
                    </article>
                </div>
            </section>
        </div>
    );
}

export default Login;
