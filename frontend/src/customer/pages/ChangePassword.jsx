import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
    ShieldCheck,
    Lock,
    Eye,
    EyeOff,
    Check,
    ArrowLeft,
    KeyRound,
} from 'lucide-react';
import { changePassword } from '../../api/customerAuthService';
import CustomerSidebar from '../components/CustomerSidebar';
import './Login.css';
import './Register.css';
import './Profile.css';

function ChangePassword() {
    const [oldPassword, setOldPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPasswords, setShowPasswords] = useState(false);

    const [fieldErrors, setFieldErrors] = useState({});
    const [apiError, setApiError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [loading, setLoading] = useState(false);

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

    const validate = () => {
        const errors = {};
        if (!oldPassword) errors.old_password = 'Current password is required.';

        if (!newPassword) {
            errors.new_password = 'New password is required.';
        } else if (!hasMinLength || !hasUppercase || !hasNumberOrSymbol) {
            errors.new_password =
                'Password must be at least 8 characters with 1 uppercase letter and 1 number or symbol.';
        } else if (newPassword === oldPassword) {
            errors.new_password = 'New password must be different from your current password.';
        }

        if (!confirmPassword) {
            errors.confirm_password = 'Please confirm your new password.';
        } else if (newPassword !== confirmPassword) {
            errors.confirm_password = 'Passwords do not match.';
        }

        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setApiError('');
        setSuccessMsg('');

        if (!validate()) return;

        setLoading(true);
        try {
            const res = await changePassword({
                old_password: oldPassword,
                new_password: newPassword,
                confirm_password: confirmPassword,
            });
            setSuccessMsg(res.message || 'Password changed successfully.');
            setOldPassword('');
            setNewPassword('');
            setConfirmPassword('');
            setFieldErrors({});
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
                setApiError('Failed to change password.');
            }
        } finally {
            setLoading(false);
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
                    <strong>CHANGE PASSWORD</strong>
                </div>
                <div className="hb-auth-protocol">
                    <ShieldCheck size={13} />
                    <span>CREDENTIAL SECURITY</span>
                </div>
            </div>

            <div className="hb-account-container">
                <CustomerSidebar />

                <section className="hb-account-card">
                    <div className="hb-account-card-head">
                        <div>
                            <span className="hb-eyebrow">ACCOUNT SECURITY</span>
                            <h1>CHANGE PASSWORD</h1>
                            <p>Update your password regularly to keep your Patron account secure.</p>
                        </div>
                        <Link to="/profile" className="hb-btn-outline">
                            <ArrowLeft size={14} />
                            <span>Back to Profile</span>
                        </Link>
                    </div>

                    {successMsg && <div className="hb-auth-success-banner">{successMsg}</div>}
                    {apiError && (
                        <div className="hb-auth-alert" role="alert">
                            {apiError}
                        </div>
                    )}

                    <form className="hb-auth-form hb-form-narrow" onSubmit={handleSubmit} noValidate>
                        <div className="hb-field">
                            <div className="hb-field-label-row">
                                <label htmlFor="cp-old">CURRENT PASSWORD *</label>
                                <button
                                    type="button"
                                    className="hb-toggle-pw"
                                    onClick={() => setShowPasswords((prev) => !prev)}
                                >
                                    {showPasswords ? (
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
                            <div className={`hb-input-box ${fieldErrors.old_password ? 'has-error' : ''}`}>
                                <Lock size={15} />
                                <input
                                    id="cp-old"
                                    type={showPasswords ? 'text' : 'password'}
                                    placeholder="Enter current password"
                                    value={oldPassword}
                                    onChange={(e) => {
                                        setOldPassword(e.target.value);
                                        if (fieldErrors.old_password) {
                                            setFieldErrors((p) => ({ ...p, old_password: '' }));
                                        }
                                    }}
                                />
                            </div>
                            {fieldErrors.old_password && (
                                <span className="hb-field-error">{fieldErrors.old_password}</span>
                            )}
                        </div>

                        <div className="hb-field">
                            <div className="hb-field-label-row">
                                <label htmlFor="cp-new">NEW PASSWORD *</label>
                            </div>
                            <div className={`hb-input-box ${fieldErrors.new_password ? 'has-error' : ''}`}>
                                <Lock size={15} />
                                <input
                                    id="cp-new"
                                    type={showPasswords ? 'text' : 'password'}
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
                                <label htmlFor="cp-confirm">CONFIRM NEW PASSWORD *</label>
                            </div>
                            <div className={`hb-input-box ${fieldErrors.confirm_password ? 'has-error' : ''}`}>
                                <Lock size={15} />
                                <input
                                    id="cp-confirm"
                                    type={showPasswords ? 'text' : 'password'}
                                    placeholder="Re-enter new password"
                                    value={confirmPassword}
                                    onChange={(e) => {
                                        setConfirmPassword(e.target.value);
                                        if (fieldErrors.confirm_password) {
                                            setFieldErrors((p) => ({ ...p, confirm_password: '' }));
                                        }
                                    }}
                                />
                                {confirmPassword && newPassword === confirmPassword && (
                                    <Check size={15} className="hb-match-check" />
                                )}
                            </div>
                            {fieldErrors.confirm_password && (
                                <span className="hb-field-error">{fieldErrors.confirm_password}</span>
                            )}
                        </div>

                        <button type="submit" className="hb-auth-submit" disabled={loading}>
                            <KeyRound size={15} />
                            <span>{loading ? 'UPDATING PASSWORD...' : 'UPDATE PASSWORD'}</span>
                        </button>
                    </form>
                </section>
            </div>
        </div>
    );
}

export default ChangePassword;
