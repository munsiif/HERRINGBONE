import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Mail,
    Lock,
    Eye,
    EyeOff,
    ArrowRight,
    ShieldCheck,
    Check,
    RefreshCw,
    CheckCircle2,
    HelpCircle,
} from 'lucide-react';
import {
    forgotPassword,
    resetPassword,
    resendOtp,
} from '../../api/customerAuthService';
import './Login.css';
import './Register.css';

function ForgotPassword() {
    const navigate = useNavigate();

    // 'email' | 'reset' | 'success'
    const [step, setStep] = useState('email');

    const [email, setEmail] = useState('');
    const [otp, setOtp] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    const [fieldErrors, setFieldErrors] = useState({});
    const [apiError, setApiError] = useState('');
    const [infoMessage, setInfoMessage] = useState('');
    const [loading, setLoading] = useState(false);

    const [expirySeconds, setExpirySeconds] = useState(300);
    const [resendCooldown, setResendCooldown] = useState(60);
    const [resending, setResending] = useState(false);

    // Password strength checks
    const hasMinLength = newPassword.length >= 8;
    const hasUppercase = /[A-Z]/.test(newPassword);
    const hasNumberOrSymbol = /[0-9!@#$%^&*(),.?":{}|<>]/.test(newPassword);
    const hasLowercase = /[a-z]/.test(newPassword);
    const strengthScore = [hasMinLength, hasUppercase, hasNumberOrSymbol, hasLowercase].filter(Boolean).length;

    const strengthLabel =
        strengthScore <= 1
            ? 'WEAK'
            : strengthScore === 2
                ? 'FAIR'
                : strengthScore === 3
                    ? 'STRONG'
                    : 'ATELIER SECURE';

    useEffect(() => {
        if (step !== 'reset') return;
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

    const handleRequestReset = async (e) => {
        e.preventDefault();
        setApiError('');
        setFieldErrors({});

        const trimmedEmail = email.trim().toLowerCase();
        if (!trimmedEmail) {
            setFieldErrors({ email: 'Email address is required.' });
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
            setFieldErrors({ email: 'Please enter a valid email address.' });
            return;
        }

        setLoading(true);
        try {
            const res = await forgotPassword(trimmedEmail);
            setEmail(trimmedEmail);
            setOtp('');
            setExpirySeconds(300);
            setResendCooldown(60);
            setInfoMessage(res.message || 'If an account exists, a reset code has been sent.');
            setStep('reset');
        } catch (err) {
            const status = err.response?.status;
            const data = err.response?.data;
            if (status === 429) {
                setApiError('Too many reset requests. Please wait a minute and try again.');
            } else {
                setApiError(data?.error || data?.email?.[0] || 'Unable to process your request.');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleResetSubmit = async (e) => {
        e.preventDefault();
        setApiError('');
        setInfoMessage('');

        const errors = {};
        const cleanOtp = otp.trim();

        if (!/^[0-9]{6}$/.test(cleanOtp)) {
            errors.otp = 'Enter the 6-digit verification code.';
        } else if (expirySeconds === 0) {
            errors.otp = 'This code has expired. Please request a new one.';
        }

        if (!newPassword) {
            errors.new_password = 'New password is required.';
        } else if (!hasMinLength || !hasUppercase || !hasNumberOrSymbol) {
            errors.new_password =
                'Password must be at least 8 characters with 1 uppercase letter and 1 number or symbol.';
        }

        if (!confirmPassword) {
            errors.confirm_password = 'Please confirm your new password.';
        } else if (newPassword !== confirmPassword) {
            errors.confirm_password = 'Passwords do not match.';
        }

        setFieldErrors(errors);
        if (Object.keys(errors).length > 0) return;

        setLoading(true);
        try {
            await resetPassword({
                email,
                otp: cleanOtp,
                new_password: newPassword,
                confirm_password: confirmPassword,
            });
            setStep('success');
        } catch (err) {
            const data = err.response?.data;
            if (data?.error) {
                setApiError(data.error);
            } else if (data && typeof data === 'object') {
                const nextErrors = {};
                Object.entries(data).forEach(([key, val]) => {
                    nextErrors[key] = Array.isArray(val) ? val[0] : String(val);
                });
                setFieldErrors(nextErrors);
            } else {
                setApiError('Failed to reset password. Please try again.');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleResend = async () => {
        if (resendCooldown > 0 || resending) return;
        setApiError('');
        setInfoMessage('');
        setResending(true);
        try {
            await resendOtp(email, 'password_reset');
            setExpirySeconds(300);
            setResendCooldown(60);
            setInfoMessage('A new 6-digit reset code has been sent.');
        } catch (err) {
            const data = err.response?.data;
            setApiError(data?.error || 'Failed to resend reset code.');
        } finally {
            setResending(false);
        }
    };

    return (
        <div className="hb-auth-page">
            <div className="hb-auth-topbar">
                <div className="hb-auth-breadcrumbs">
                    <Link to="/">HOME</Link>
                    <span>/</span>
                    <Link to="/login">SIGN IN</Link>
                    <span>/</span>
                    <strong>RESET PASSWORD</strong>
                </div>
                <div className="hb-auth-protocol">
                    <ShieldCheck size={13} />
                    <span>ENCRYPTED CREDENTIAL RECOVERY · PROTOCOL N° 02</span>
                </div>
            </div>

            <section className="hb-auth-container">
                <div className="hb-auth-split">
                    {/* Left Editorial Column */}
                    <div className="hb-auth-visual">
                        <span className="hb-auth-loc-badge">EST. SAVILE ROW · MILANO</span>
                        <img
                            src="https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=900&q=85"
                            alt="Herringbone Patron Recovery"
                        />
                        <div className="hb-auth-visual-card">
                            <span className="hb-visual-eyebrow">— CREDENTIAL RECOVERY</span>
                            <h2>
                                RESTORE ACCESS TO
                                <br />
                                YOUR ARCHIVE.
                            </h2>
                            <p>
                                For your protection, password recovery requires a time-sensitive
                                6-digit verification code sent exclusively to your registered
                                Patron email address.
                            </p>
                            <div className="hb-visual-footer">
                                <span>256-BIT ENCRYPTED</span>
                                <span>SAVILE ROW LONDON</span>
                            </div>
                        </div>
                    </div>

                    {/* Right Form Column */}
                    <div className="hb-auth-form-panel">
                        {step === 'email' && (
                            <>
                                <span className="hb-eyebrow">PATRON ACCOUNT RECOVERY</span>
                                <h1>FORGOT PASSWORD</h1>
                                <p className="hb-auth-subtitle">
                                    Enter the email address associated with your HERRINGBONE account
                                    and we will send you a 6-digit verification code.
                                </p>

                                {apiError && (
                                    <div className="hb-auth-alert" role="alert">
                                        {apiError}
                                    </div>
                                )}

                                <form className="hb-auth-form" onSubmit={handleRequestReset} noValidate>
                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="fp-email">EMAIL ADDRESS</label>
                                            <span className="hb-field-req">REQUIRED</span>
                                        </div>
                                        <div className={`hb-input-box ${fieldErrors.email ? 'has-error' : ''}`}>
                                            <Mail size={15} />
                                            <input
                                                id="fp-email"
                                                type="email"
                                                placeholder="patron@herringbone.com"
                                                value={email}
                                                onChange={(e) => {
                                                    setEmail(e.target.value);
                                                    if (fieldErrors.email) {
                                                        setFieldErrors({});
                                                    }
                                                }}
                                                autoComplete="email"
                                            />
                                        </div>
                                        {fieldErrors.email && (
                                            <span className="hb-field-error">{fieldErrors.email}</span>
                                        )}
                                    </div>

                                    <button
                                        type="submit"
                                        className="hb-auth-submit"
                                        disabled={loading}
                                    >
                                        <span>{loading ? 'SENDING CODE...' : 'SEND RESET CODE'}</span>
                                        <ArrowRight size={15} />
                                    </button>
                                </form>

                                <p className="hb-auth-switch">
                                    Remembered your password?{' '}
                                    <Link to="/login">RETURN TO SIGN IN</Link>
                                </p>

                                <div className="hb-auth-concierge">
                                    <HelpCircle size={15} />
                                    <div>
                                        <strong>ASSISTED PATRON RECOVERY</strong>
                                        <p>
                                            Need immediate help? Contact our concierge at{' '}
                                            <a href="mailto:concierge@herringbone.com">
                                                concierge@herringbone.com
                                            </a>
                                            .
                                        </p>
                                    </div>
                                </div>
                            </>
                        )}

                        {step === 'reset' && (
                            <>
                                <span className="hb-eyebrow">STEP 2 OF 2 · SET NEW PASSWORD</span>
                                <h1>RESET PASSWORD</h1>
                                <p className="hb-auth-subtitle">
                                    Enter the 6-digit code sent to <strong>{email}</strong> and
                                    choose your new password.
                                </p>

                                {infoMessage && (
                                    <div className="hb-auth-success-banner">{infoMessage}</div>
                                )}
                                {apiError && (
                                    <div className="hb-auth-alert" role="alert">
                                        {apiError}
                                    </div>
                                )}

                                <form className="hb-auth-form" onSubmit={handleResetSubmit} noValidate>
                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="fp-otp">6-DIGIT VERIFICATION CODE</label>
                                            <span className="hb-otp-timer">
                                                {expirySeconds > 0
                                                    ? `EXPIRES IN ${formatTime(expirySeconds)}`
                                                    : 'CODE EXPIRED'}
                                            </span>
                                        </div>
                                        <div className={`hb-input-box ${fieldErrors.otp ? 'has-error' : ''}`}>
                                            <input
                                                id="fp-otp"
                                                type="text"
                                                inputMode="numeric"
                                                maxLength={6}
                                                placeholder="Enter 6-digit code"
                                                value={otp}
                                                onChange={(e) => {
                                                    setOtp(e.target.value.replace(/\D/g, ''));
                                                    if (fieldErrors.otp) {
                                                        setFieldErrors((p) => ({ ...p, otp: '' }));
                                                    }
                                                }}
                                                className="hb-otp-input"
                                            />
                                        </div>
                                        {fieldErrors.otp && (
                                            <span className="hb-field-error">{fieldErrors.otp}</span>
                                        )}
                                    </div>

                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="fp-new-pw">NEW PASSWORD</label>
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
                                        <div className={`hb-input-box ${fieldErrors.new_password ? 'has-error' : ''}`}>
                                            <Lock size={15} />
                                            <input
                                                id="fp-new-pw"
                                                type={showPassword ? 'text' : 'password'}
                                                placeholder="Create a new password"
                                                value={newPassword}
                                                onChange={(e) => {
                                                    setNewPassword(e.target.value);
                                                    if (fieldErrors.new_password) {
                                                        setFieldErrors((p) => ({ ...p, new_password: '' }));
                                                    }
                                                }}
                                            />
                                        </div>
                                        {fieldErrors.new_password && (
                                            <span className="hb-field-error">{fieldErrors.new_password}</span>
                                        )}

                                        <div className="hb-strength-wrap">
                                            <div className="hb-strength-header">
                                                <span>SARTORIAL KEY STRENGTH</span>
                                                <strong>{newPassword ? strengthLabel : '—'}</strong>
                                            </div>
                                            <div className="hb-strength-bars">
                                                {[1, 2, 3, 4].map((bar) => (
                                                    <span
                                                        key={bar}
                                                        className={strengthScore >= bar ? 'active' : ''}
                                                    />
                                                ))}
                                            </div>
                                            <div className="hb-strength-checks">
                                                <span className={hasMinLength ? 'met' : ''}>
                                                    <Check size={11} /> Minimum 8 characters
                                                </span>
                                                <span className={hasUppercase ? 'met' : ''}>
                                                    <Check size={11} /> 1 uppercase letter
                                                </span>
                                                <span className={hasNumberOrSymbol ? 'met' : ''}>
                                                    <Check size={11} /> 1 numeral or symbol
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="fp-confirm-pw">CONFIRM NEW PASSWORD</label>
                                        </div>
                                        <div className={`hb-input-box ${fieldErrors.confirm_password ? 'has-error' : ''}`}>
                                            <Lock size={15} />
                                            <input
                                                id="fp-confirm-pw"
                                                type={showPassword ? 'text' : 'password'}
                                                placeholder="Re-enter new password"
                                                value={confirmPassword}
                                                onChange={(e) => {
                                                    setConfirmPassword(e.target.value);
                                                    if (fieldErrors.confirm_password) {
                                                        setFieldErrors((p) => ({
                                                            ...p,
                                                            confirm_password: '',
                                                        }));
                                                    }
                                                }}
                                            />
                                            {confirmPassword && newPassword === confirmPassword && (
                                                <Check size={15} className="hb-match-check" />
                                            )}
                                        </div>
                                        {fieldErrors.confirm_password && (
                                            <span className="hb-field-error">
                                                {fieldErrors.confirm_password}
                                            </span>
                                        )}
                                    </div>

                                    <button
                                        type="submit"
                                        className="hb-auth-submit"
                                        disabled={loading || expirySeconds === 0}
                                    >
                                        <span>{loading ? 'RESETTING...' : 'RESET PASSWORD'}</span>
                                        <ArrowRight size={15} />
                                    </button>
                                </form>

                                <div className="hb-otp-resend-row">
                                    <button
                                        type="button"
                                        className="hb-resend-btn"
                                        onClick={handleResend}
                                        disabled={resendCooldown > 0 || resending}
                                    >
                                        <RefreshCw size={13} />
                                        <span>
                                            {resending
                                                ? 'SENDING...'
                                                : resendCooldown > 0
                                                    ? `RESEND CODE IN ${resendCooldown}S`
                                                    : 'RESEND RESET CODE'}
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        className="hb-back-link"
                                        onClick={() => {
                                            setStep('email');
                                            setApiError('');
                                            setInfoMessage('');
                                        }}
                                    >
                                        Change Email
                                    </button>
                                </div>
                            </>
                        )}

                        {step === 'success' && (
                            <div className="hb-otp-success">
                                <CheckCircle2 size={42} className="hb-success-icon" />
                                <span className="hb-eyebrow">PASSWORD UPDATED</span>
                                <h1>ACCESS RESTORED</h1>
                                <p className="hb-auth-subtitle">
                                    Your password has been reset successfully. You may now sign in
                                    with your new credentials.
                                </p>
                                <button
                                    type="button"
                                    className="hb-auth-submit"
                                    onClick={() => navigate('/login')}
                                >
                                    <span>SIGN IN TO YOUR ARCHIVE</span>
                                    <ArrowRight size={15} />
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </section>
        </div>
    );
}

export default ForgotPassword;
