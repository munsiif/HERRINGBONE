import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
    ShieldCheck,
    Mail,
    ArrowLeft,
    ArrowRight,
    RefreshCw,
    CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
    requestEmailChange,
    verifyEmailChange,
} from '../../api/customerAuthService';
import CustomerSidebar from '../components/CustomerSidebar';
import './Login.css';
import './Register.css';
import './Profile.css';

function ChangeEmail() {
    const { user, refreshUser } = useAuth();

    // 'request' | 'verify' | 'success'
    const [step, setStep] = useState('request');
    const [newEmail, setNewEmail] = useState('');
    const [otp, setOtp] = useState('');

    const [fieldError, setFieldError] = useState('');
    const [apiError, setApiError] = useState('');
    const [infoMsg, setInfoMsg] = useState('');
    const [loading, setLoading] = useState(false);

    const [expirySeconds, setExpirySeconds] = useState(300);
    const [resendCooldown, setResendCooldown] = useState(60);
    const [resending, setResending] = useState(false);

    useEffect(() => {
        if (step !== 'verify') return;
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

    const handleRequest = async (e) => {
        e.preventDefault();
        setApiError('');
        setFieldError('');
        setInfoMsg('');

        const trimmed = newEmail.trim().toLowerCase();
        if (!trimmed) {
            setFieldError('New email address is required.');
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
            setFieldError('Please enter a valid email address.');
            return;
        }
        if (trimmed === user?.email?.toLowerCase()) {
            setFieldError('This is already your current email address.');
            return;
        }

        setLoading(true);
        try {
            const res = await requestEmailChange(trimmed);
            setNewEmail(trimmed);
            setOtp('');
            setExpirySeconds(300);
            setResendCooldown(60);
            setInfoMsg(res.message || 'Verification code sent to your new email address.');
            setStep('verify');
        } catch (err) {
            const status = err.response?.status;
            const data = err.response?.data;
            if (status === 429) {
                setApiError('Too many requests. Please wait a minute before trying again.');
            } else {
                setFieldError(data?.new_email?.[0] || '');
                setApiError(data?.error || (data?.new_email ? '' : 'Failed to send verification code.'));
            }
        } finally {
            setLoading(false);
        }
    };

    const handleVerify = async (e) => {
        e.preventDefault();
        setApiError('');
        setFieldError('');
        setInfoMsg('');

        const cleanOtp = otp.trim();
        if (!/^[0-9]{6}$/.test(cleanOtp)) {
            setFieldError('Enter the 6-digit verification code.');
            return;
        }
        if (expirySeconds === 0) {
            setFieldError('This code has expired. Please request a new one.');
            return;
        }

        setLoading(true);
        try {
            await verifyEmailChange(newEmail, cleanOtp);
            await refreshUser();
            setStep('success');
        } catch (err) {
            const data = err.response?.data;
            setApiError(data?.error || data?.otp?.[0] || 'Invalid or expired verification code.');
        } finally {
            setLoading(false);
        }
    };

    const handleResend = async () => {
        if (resendCooldown > 0 || resending) return;
        setApiError('');
        setInfoMsg('');
        setResending(true);
        try {
            await requestEmailChange(newEmail);
            setExpirySeconds(300);
            setResendCooldown(60);
            setInfoMsg('A new 6-digit verification code has been sent.');
        } catch (err) {
            const status = err.response?.status;
            const data = err.response?.data;
            if (status === 429) {
                setApiError('Please wait before requesting another code.');
            } else {
                setApiError(data?.error || 'Failed to resend code.');
            }
        } finally {
            setResending(false);
        }
    };

    return (
        <div className="hb-account-page">
            <div className="hb-auth-topbar">
                <div className="hb-auth-breadcrumbs">
                    <Link to="/">HOME</Link>
                    <span>/</span>
                    <Link to="/profile">MY ACCOUNT</Link>
                    <span>/</span>
                    <strong>CHANGE EMAIL</strong>
                </div>
                <div className="hb-auth-protocol">
                    <ShieldCheck size={13} />
                    <span>VERIFIED EMAIL UPDATE</span>
                </div>
            </div>

            <div className="hb-account-container">
                <CustomerSidebar />

                <section className="hb-account-card">
                    <div className="hb-account-card-head">
                        <div>
                            <span className="hb-eyebrow">EMAIL VERIFICATION</span>
                            <h1>CHANGE EMAIL ADDRESS</h1>
                            <p>
                                Current email: <strong>{user?.email}</strong>
                            </p>
                        </div>
                        <Link to="/profile" className="hb-btn-outline">
                            <ArrowLeft size={14} />
                            <span>Back to Profile</span>
                        </Link>
                    </div>

                    {infoMsg && <div className="hb-auth-success-banner">{infoMsg}</div>}
                    {apiError && (
                        <div className="hb-auth-alert" role="alert">
                            {apiError}
                        </div>
                    )}

                    {step === 'request' && (
                        <form className="hb-auth-form hb-form-narrow" onSubmit={handleRequest} noValidate>
                            <div className="hb-field">
                                <div className="hb-field-label-row">
                                    <label htmlFor="ce-email">NEW EMAIL ADDRESS *</label>
                                </div>
                                <div className={`hb-input-box ${fieldError ? 'has-error' : ''}`}>
                                    <Mail size={15} />
                                    <input
                                        id="ce-email"
                                        type="email"
                                        placeholder="new.email@herringbone.com"
                                        value={newEmail}
                                        onChange={(e) => {
                                            setNewEmail(e.target.value);
                                            if (fieldError) setFieldError('');
                                        }}
                                    />
                                </div>
                                {fieldError && <span className="hb-field-error">{fieldError}</span>}
                            </div>

                            <button type="submit" className="hb-auth-submit" disabled={loading}>
                                <span>{loading ? 'SENDING CODE...' : 'SEND VERIFICATION CODE'}</span>
                                <ArrowRight size={15} />
                            </button>
                        </form>
                    )}

                    {step === 'verify' && (
                        <div className="hb-form-narrow">
                            <p className="hb-auth-subtitle">
                                Enter the 6-digit verification code sent to{' '}
                                <strong>{newEmail}</strong>.
                            </p>
                            <form className="hb-auth-form" onSubmit={handleVerify} noValidate>
                                <div className="hb-field">
                                    <div className="hb-field-label-row">
                                        <label htmlFor="ce-otp">6-DIGIT VERIFICATION CODE</label>
                                        <span className="hb-otp-timer">
                                            {expirySeconds > 0
                                                ? `EXPIRES IN ${formatTime(expirySeconds)}`
                                                : 'CODE EXPIRED'}
                                        </span>
                                    </div>
                                    <div className={`hb-input-box ${fieldError ? 'has-error' : ''}`}>
                                        <input
                                            id="ce-otp"
                                            type="text"
                                            inputMode="numeric"
                                            maxLength={6}
                                            placeholder="Enter 6-digit code"
                                            value={otp}
                                            onChange={(e) => {
                                                setOtp(e.target.value.replace(/\D/g, ''));
                                                if (fieldError) setFieldError('');
                                            }}
                                            className="hb-otp-input"
                                        />
                                    </div>
                                    {fieldError && <span className="hb-field-error">{fieldError}</span>}
                                </div>

                                <button
                                    type="submit"
                                    className="hb-auth-submit"
                                    disabled={loading || expirySeconds === 0}
                                >
                                    <span>{loading ? 'VERIFYING...' : 'VERIFY & UPDATE EMAIL'}</span>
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
                                                : 'RESEND CODE'}
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    className="hb-back-link"
                                    onClick={() => {
                                        setStep('request');
                                        setApiError('');
                                        setInfoMsg('');
                                    }}
                                >
                                    Change New Email
                                </button>
                            </div>
                        </div>
                    )}

                    {step === 'success' && (
                        <div className="hb-otp-success hb-form-narrow">
                            <CheckCircle2 size={40} className="hb-success-icon" />
                            <h2>EMAIL UPDATED</h2>
                            <p className="hb-auth-subtitle">
                                Your account email has been updated to <strong>{user?.email}</strong>.
                            </p>
                            <Link to="/profile" className="hb-auth-submit" style={{ textDecoration: 'none' }}>
                                <span>RETURN TO PROFILE</span>
                                <ArrowRight size={15} />
                            </Link>
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}

export default ChangeEmail;
