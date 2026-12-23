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
    Phone,
    Scissors,
    Layers,
    Calendar,
    HelpCircle,
    RefreshCw,
    CheckCircle2,
} from 'lucide-react';
import {
    customerRegister,
    verifyOtp,
    resendOtp,
} from '../../api/customerAuthService';
import './Login.css';
import './Register.css';

function Register() {
    const navigate = useNavigate();

    // Step: 'form' | 'otp' | 'success'
    const [step, setStep] = useState('form');

    // Registration form state
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [agreeTerms, setAgreeTerms] = useState(false);
    const [marketingOptIn, setMarketingOptIn] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const [fieldErrors, setFieldErrors] = useState({});
    const [apiError, setApiError] = useState('');
    const [loading, setLoading] = useState(false);

    // OTP state
    const [registeredEmail, setRegisteredEmail] = useState('');
    const [otpCode, setOtpCode] = useState('');
    const [otpError, setOtpError] = useState('');
    const [otpMessage, setOtpMessage] = useState('');
    const [expirySeconds, setExpirySeconds] = useState(300); // 5 minutes
    const [resendCooldown, setResendCooldown] = useState(60); // 60 seconds
    const [resending, setResending] = useState(false);

    // Password strength checks
    const hasMinLength = password.length >= 8;
    const hasUppercase = /[A-Z]/.test(password);
    const hasNumberOrSymbol = /[0-9!@#$%^&*(),.?":{}|<>]/.test(password);
    const hasLowercase = /[a-z]/.test(password);
    const strengthScore = [hasMinLength, hasUppercase, hasNumberOrSymbol, hasLowercase].filter(Boolean).length;

    const strengthLabel =
        strengthScore <= 1
            ? 'WEAK'
            : strengthScore === 2
                ? 'FAIR'
                : strengthScore === 3
                    ? 'STRONG'
                    : 'ATELIER SECURE';

    // Countdown timers during OTP step
    useEffect(() => {
        if (step !== 'otp') return;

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

    const NAME_REGEX = /^[A-Za-zÀ-ÖØ-öø-ÿ]+(?:[ '\-][A-Za-zÀ-ÖØ-öø-ÿ]+)*$/;

    const validateName = (value, label) => {
        const cleaned = value.trim().replace(/\s+/g, ' ');
        if (!cleaned) return `${label} is required.`;
        if (cleaned.length < 2 || cleaned.length > 50) {
            return `${label} must be between 2 and 50 characters.`;
        }
        if (!NAME_REGEX.test(cleaned)) {
            return `${label} cannot contain numbers or symbols.`;
        }
        return '';
    };

    const validateForm = () => {
        const errors = {};

        const firstErr = validateName(firstName, 'First name');
        if (firstErr) errors.first_name = firstErr;

        const lastErr = validateName(lastName, 'Last name');
        if (lastErr) errors.last_name = lastErr;

        const trimmedEmail = email.trim();
        if (!trimmedEmail) {
            errors.email = 'Email address is required.';
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
            errors.email = 'Please enter a valid email address.';
        }

        const cleanedPhone = phone.replace(/\s+/g, '');
        if (!cleanedPhone) {
            errors.phone = 'Mobile number is required.';
        } else if (!/^\+?[0-9]{10,15}$/.test(cleanedPhone)) {
            errors.phone = 'Enter a valid mobile number (10–15 digits, no letters or symbols).';
        }

        if (!password) {
            errors.password = 'Password is required.';
        } else if (!hasMinLength || !hasUppercase || !hasNumberOrSymbol) {
            errors.password =
                'Password must be at least 8 characters with 1 uppercase letter and 1 number or symbol.';
        }

        if (!confirmPassword) {
            errors.confirm_password = 'Please confirm your password.';
        } else if (password !== confirmPassword) {
            errors.confirm_password = 'Passwords do not match.';
        }

        if (!agreeTerms) {
            errors.terms = 'You must agree to the Terms & Conditions and Privacy Policy.';
        }

        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleRegisterSubmit = async (e) => {
        e.preventDefault();
        setApiError('');

        if (!validateForm()) return;

        setLoading(true);
        try {
            const normalizedEmail = email.trim().toLowerCase();
            await customerRegister({
                first_name: firstName.trim(),
                last_name: lastName.trim(),
                email: normalizedEmail,
                phone: phone.replace(/\s+/g, ''),
                password,
                confirm_password: confirmPassword,
            });

            setRegisteredEmail(normalizedEmail);
            setExpirySeconds(300);
            setResendCooldown(60);
            setOtpCode('');
            setOtpError('');
            setOtpMessage('A 6-digit verification code has been sent to your email.');
            setStep('otp');
        } catch (err) {
            const status = err.response?.status;
            const data = err.response?.data;

            if (status === 429) {
                setApiError('Too many registration attempts. Please wait a minute and try again.');
            } else if (data && typeof data === 'object') {
                const nextErrors = {};
                Object.entries(data).forEach(([key, val]) => {
                    nextErrors[key] = Array.isArray(val) ? val[0] : String(val);
                });
                if (nextErrors.error || nextErrors.detail) {
                    setApiError(nextErrors.error || nextErrors.detail);
                } else {
                    setFieldErrors(nextErrors);
                }
            } else {
                setApiError('Registration failed. Please try again.');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleOtpSubmit = async (e) => {
        e.preventDefault();
        setOtpError('');
        setOtpMessage('');

        const cleanCode = otpCode.trim();
        if (!/^[0-9]{6}$/.test(cleanCode)) {
            setOtpError('Please enter the 6-digit numeric verification code.');
            return;
        }

        if (expirySeconds === 0) {
            setOtpError('This verification code has expired. Please request a new one.');
            return;
        }

        setLoading(true);
        try {
            await verifyOtp(registeredEmail, cleanCode, 'register');
            setStep('success');
        } catch (err) {
            const status = err.response?.status;
            const data = err.response?.data;
            if (status === 429) {
                setOtpError('Too many verification attempts. Please wait a minute.');
            } else {
                setOtpError(data?.error || data?.otp?.[0] || 'Invalid verification code.');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleResendOtp = async () => {
        if (resendCooldown > 0 || resending) return;

        setOtpError('');
        setOtpMessage('');
        setResending(true);
        try {
            await resendOtp(registeredEmail, 'register');
            setExpirySeconds(300);
            setResendCooldown(60);
            setOtpMessage('A new 6-digit verification code has been sent.');
        } catch (err) {
            const status = err.response?.status;
            const data = err.response?.data;
            if (status === 429) {
                setOtpError(data?.error || 'Please wait before requesting a new code.');
            } else {
                setOtpError(data?.error || 'Failed to resend verification code.');
            }
        } finally {
            setResending(false);
        }
    };

    return (
        <div className="hb-auth-page">
            {/* Breadcrumb & Protocol Bar */}
            <div className="hb-auth-topbar">
                <div className="hb-auth-breadcrumbs">
                    <Link to="/">HOME</Link>
                    <span>/</span>
                    <span>ACCOUNT</span>
                    <span>/</span>
                    <strong>REGISTER</strong>
                </div>
                <div className="hb-auth-protocol">
                    <ShieldCheck size={13} />
                    <span>SARTORIAL PATRON ENROLMENT · PROTOCOL N° 04</span>
                </div>
            </div>

            <section className="hb-auth-container">
                <div className="hb-auth-split">
                    {/* Left Editorial Column */}
                    <div>
                        <div className="hb-auth-visual">
                            <span className="hb-auth-loc-badge">EST. SAVILE ROW · MILANO</span>
                            <img
                                src="https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=900&q=85"
                                alt="Herringbone Atelier"
                            />
                            <div className="hb-auth-visual-card">
                                <span className="hb-visual-eyebrow">THE PATRON COMMENCEMENT</span>
                                <h2>
                                    CREATE YOUR ACCOUNT.
                                    <br />
                                    <em>Discover Timeless Style.</em>
                                </h2>
                                <p>
                                    Become part of the HERRINGBONE Patron Archive to receive
                                    bespoke tailoring consultations, private salon invitations in
                                    London and Milan, complimentary global alterations, and first
                                    access to rare fabric releases from Biella and Yorkshire mills.
                                </p>
                                <div className="hb-visual-footer">
                                    <span>CHIEF CUTTER ACCREDITATION</span>
                                    <span>LONDON W1S 3PP</span>
                                </div>
                            </div>
                        </div>

                        <div className="hb-vault-note">
                            <ShieldCheck size={18} />
                            <div>
                                <strong>CURATED VAULT ALLOCATION</strong>
                                <p>
                                    Each Patron profile receives an individual, encrypted archival
                                    ledger preserved in our Mayfair Atelier registry.
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Right Form Column */}
                    <div className="hb-auth-form-panel">
                        {step === 'form' && (
                            <>
                                <span className="hb-eyebrow">PATRON PRIVILEGE ADMISSION</span>
                                <h1>JOIN HERRINGBONE</h1>
                                <p className="hb-auth-subtitle">
                                    Create an account and experience timeless menswear, personal
                                    bespoke measurements, and private trunk show access.
                                </p>

                                {apiError && (
                                    <div className="hb-auth-alert" role="alert">
                                        {apiError}
                                    </div>
                                )}

                                <form className="hb-auth-form" onSubmit={handleRegisterSubmit} noValidate>
                                    <div className="hb-name-row">
                                        <div className="hb-field">
                                            <div className="hb-field-label-row">
                                                <label htmlFor="reg-first">FIRST NAME *</label>
                                            </div>
                                            <div className={`hb-input-box ${fieldErrors.first_name ? 'has-error' : ''}`}>
                                                <input
                                                    id="reg-first"
                                                    type="text"
                                                    placeholder="Alistair"
                                                    value={firstName}
                                                    onChange={(e) => {
                                                        setFirstName(e.target.value);
                                                        if (fieldErrors.first_name) {
                                                            setFieldErrors((p) => ({ ...p, first_name: '' }));
                                                        }
                                                    }}
                                                />
                                            </div>
                                            {fieldErrors.first_name && (
                                                <span className="hb-field-error">{fieldErrors.first_name}</span>
                                            )}
                                        </div>

                                        <div className="hb-field">
                                            <div className="hb-field-label-row">
                                                <label htmlFor="reg-last">LAST NAME *</label>
                                            </div>
                                            <div className={`hb-input-box ${fieldErrors.last_name ? 'has-error' : ''}`}>
                                                <input
                                                    id="reg-last"
                                                    type="text"
                                                    placeholder="Vance"
                                                    value={lastName}
                                                    onChange={(e) => {
                                                        setLastName(e.target.value);
                                                        if (fieldErrors.last_name) {
                                                            setFieldErrors((p) => ({ ...p, last_name: '' }));
                                                        }
                                                    }}
                                                />
                                            </div>
                                            {fieldErrors.last_name && (
                                                <span className="hb-field-error">{fieldErrors.last_name}</span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="reg-email">EMAIL ADDRESS *</label>
                                        </div>
                                        <div className={`hb-input-box ${fieldErrors.email ? 'has-error' : ''}`}>
                                            <Mail size={15} />
                                            <input
                                                id="reg-email"
                                                type="email"
                                                placeholder="alistair.vance@mayfair.co.uk"
                                                value={email}
                                                onChange={(e) => {
                                                    setEmail(e.target.value);
                                                    if (fieldErrors.email) {
                                                        setFieldErrors((p) => ({ ...p, email: '' }));
                                                    }
                                                }}
                                            />
                                        </div>
                                        {fieldErrors.email && (
                                            <span className="hb-field-error">{fieldErrors.email}</span>
                                        )}
                                    </div>

                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="reg-phone">MOBILE NUMBER *</label>
                                        </div>
                                        <div className={`hb-input-box ${fieldErrors.phone ? 'has-error' : ''}`}>
                                            <Phone size={15} />
                                            <input
                                                id="reg-phone"
                                                type="tel"
                                                placeholder="+91 9876543210"
                                                value={phone}
                                                onChange={(e) => {
                                                    setPhone(e.target.value);
                                                    if (fieldErrors.phone) {
                                                        setFieldErrors((p) => ({ ...p, phone: '' }));
                                                    }
                                                }}
                                            />
                                        </div>
                                        {fieldErrors.phone && (
                                            <span className="hb-field-error">{fieldErrors.phone}</span>
                                        )}
                                    </div>

                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="reg-password">CHOSEN PASSWORD *</label>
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
                                                id="reg-password"
                                                type={showPassword ? 'text' : 'password'}
                                                placeholder="Create a strong password"
                                                value={password}
                                                onChange={(e) => {
                                                    setPassword(e.target.value);
                                                    if (fieldErrors.password) {
                                                        setFieldErrors((p) => ({ ...p, password: '' }));
                                                    }
                                                }}
                                            />
                                        </div>
                                        {fieldErrors.password && (
                                            <span className="hb-field-error">{fieldErrors.password}</span>
                                        )}

                                        {/* Strength Meter */}
                                        <div className="hb-strength-wrap">
                                            <div className="hb-strength-header">
                                                <span>SARTORIAL KEY STRENGTH</span>
                                                <strong>{password ? strengthLabel : '—'}</strong>
                                            </div>
                                            <div className="hb-strength-bars">
                                                {[1, 2, 3, 4].map((bar) => (
                                                    <span
                                                        key={bar}
                                                        className={
                                                            strengthScore >= bar ? 'active' : ''
                                                        }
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
                                            <label htmlFor="reg-confirm">CONFIRM PASSWORD *</label>
                                        </div>
                                        <div className={`hb-input-box ${fieldErrors.confirm_password ? 'has-error' : ''}`}>
                                            <Lock size={15} />
                                            <input
                                                id="reg-confirm"
                                                type={showPassword ? 'text' : 'password'}
                                                placeholder="Re-enter password"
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
                                            {confirmPassword && password === confirmPassword && (
                                                <Check size={15} className="hb-match-check" />
                                            )}
                                        </div>
                                        {fieldErrors.confirm_password && (
                                            <span className="hb-field-error">
                                                {fieldErrors.confirm_password}
                                            </span>
                                        )}
                                    </div>

                                    <div className="hb-reg-agreements">
                                        <label className="hb-checkbox">
                                            <input
                                                type="checkbox"
                                                checked={agreeTerms}
                                                onChange={(e) => {
                                                    setAgreeTerms(e.target.checked);
                                                    if (fieldErrors.terms) {
                                                        setFieldErrors((p) => ({ ...p, terms: '' }));
                                                    }
                                                }}
                                            />
                                            <span>
                                                I agree to the <strong>Terms &amp; Conditions</strong> and
                                                acknowledge the <strong>Privacy Policy</strong> of
                                                HERRINGBONE Savile Row &amp; Milano.
                                            </span>
                                        </label>
                                        {fieldErrors.terms && (
                                            <span className="hb-field-error">{fieldErrors.terms}</span>
                                        )}

                                        <label className="hb-checkbox">
                                            <input
                                                type="checkbox"
                                                checked={marketingOptIn}
                                                onChange={(e) => setMarketingOptIn(e.target.checked)}
                                            />
                                            <span>
                                                Receive private salon correspondence, rare vintage cloth
                                                releases, and seasonal swatchbooks from our Master Cutters.
                                            </span>
                                        </label>
                                    </div>

                                    <button
                                        type="submit"
                                        className="hb-auth-submit"
                                        disabled={loading}
                                    >
                                        <span>{loading ? 'CREATING ACCOUNT...' : 'CREATE ACCOUNT'}</span>
                                        <ArrowRight size={15} />
                                    </button>
                                </form>

                                <p className="hb-auth-switch">
                                    Already hold an archival record?{' '}
                                    <Link to="/login">SIGN IN TO PATRON VAULT</Link>
                                </p>

                                <div className="hb-auth-concierge">
                                    <HelpCircle size={15} />
                                    <div>
                                        <strong>NEED ASSISTANCE WITH ENROLMENT?</strong>
                                        <p>
                                            Connect with our Mayfair Atelier Concierge at{' '}
                                            <a href="mailto:concierge@herringbone.com">
                                                concierge@herringbone.com
                                            </a>
                                            .
                                        </p>
                                    </div>
                                </div>
                            </>
                        )}

                        {step === 'otp' && (
                            <div className="hb-otp-panel">
                                <span className="hb-eyebrow">EMAIL VERIFICATION</span>
                                <h1>VERIFY YOUR ARCHIVE</h1>
                                <p className="hb-auth-subtitle">
                                    We have dispatched a 6-digit verification code to{' '}
                                    <strong>{registeredEmail}</strong>. Enter it below to activate
                                    your Patron account.
                                </p>

                                {otpMessage && (
                                    <div className="hb-auth-success-banner">{otpMessage}</div>
                                )}
                                {otpError && (
                                    <div className="hb-auth-alert" role="alert">
                                        {otpError}
                                    </div>
                                )}

                                <form className="hb-auth-form" onSubmit={handleOtpSubmit} noValidate>
                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="otp-code">6-DIGIT VERIFICATION CODE</label>
                                            <span className="hb-otp-timer">
                                                {expirySeconds > 0
                                                    ? `EXPIRES IN ${formatTime(expirySeconds)}`
                                                    : 'CODE EXPIRED'}
                                            </span>
                                        </div>
                                        <div className="hb-input-box">
                                            <input
                                                id="otp-code"
                                                type="text"
                                                inputMode="numeric"
                                                maxLength={6}
                                                placeholder="Enter 6-digit code"
                                                value={otpCode}
                                                onChange={(e) =>
                                                    setOtpCode(e.target.value.replace(/\D/g, ''))
                                                }
                                                className="hb-otp-input"
                                            />
                                        </div>
                                    </div>

                                    <button
                                        type="submit"
                                        className="hb-auth-submit"
                                        disabled={loading || expirySeconds === 0}
                                    >
                                        <span>{loading ? 'VERIFYING...' : 'VERIFY & ACTIVATE ACCOUNT'}</span>
                                        <ArrowRight size={15} />
                                    </button>
                                </form>

                                <div className="hb-otp-resend-row">
                                    <button
                                        type="button"
                                        className="hb-resend-btn"
                                        onClick={handleResendOtp}
                                        disabled={resendCooldown > 0 || resending}
                                    >
                                        <RefreshCw size={13} />
                                        <span>
                                            {resending
                                                ? 'SENDING...'
                                                : resendCooldown > 0
                                                    ? `RESEND CODE IN ${resendCooldown}S`
                                                    : 'RESEND VERIFICATION CODE'}
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        className="hb-back-link"
                                        onClick={() => setStep('form')}
                                    >
                                        Change Email
                                    </button>
                                </div>
                            </div>
                        )}

                        {step === 'success' && (
                            <div className="hb-otp-success">
                                <CheckCircle2 size={42} className="hb-success-icon" />
                                <span className="hb-eyebrow">ENROLMENT COMPLETE</span>
                                <h1>WELCOME TO HERRINGBONE</h1>
                                <p className="hb-auth-subtitle">
                                    Your email <strong>{registeredEmail}</strong> has been verified
                                    and your Patron account is now active.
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

                {/* Privilege Cards */}
                <div className="hb-privileges-grid">
                    <article className="hb-privilege-card">
                        <div className="hb-privilege-icon">
                            <Scissors size={16} />
                        </div>
                        <span className="hb-privilege-tag">PRIVILEGE I</span>
                        <h3>Master Alterations</h3>
                        <p>
                            Complimentary hand-stitched adjustments, sleeve re-pitching, and button
                            upgrades at 14 Savile Row, London or Via Monte Napoleone, Milano.
                        </p>
                        <span className="hb-privilege-foot">LIFETIME GARMENT GUARANTEE</span>
                    </article>

                    <article className="hb-privilege-card">
                        <div className="hb-privilege-icon">
                            <Layers size={16} />
                        </div>
                        <span className="hb-privilege-tag">PRIVILEGE II</span>
                        <h3>Priority Fabric Allocation</h3>
                        <p>
                            Exclusive 72-hour preview privileges for limited-run deadstock worsteds,
                            Vitale Barberis Canonico Super 160s, and rare Loro Piana cashmere runs.
                        </p>
                        <span className="hb-privilege-foot">MILL RESERVE SWATCHES DISPATCHED</span>
                    </article>

                    <article className="hb-privilege-card">
                        <div className="hb-privilege-icon">
                            <Calendar size={16} />
                        </div>
                        <span className="hb-privilege-tag">PRIVILEGE III</span>
                        <h3>Wardrobe Vault &amp; Courier</h3>
                        <p>
                            Seasonal cedar-lined climate storage in Mayfair and private white-glove
                            courier deliveries direct to hotels and residences globally.
                        </p>
                        <span className="hb-privilege-foot">GLOBAL SALON CONCIERGE</span>
                    </article>
                </div>
            </section>
        </div>
    );
}

export default Register;
