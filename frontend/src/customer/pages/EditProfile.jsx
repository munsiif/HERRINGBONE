import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
    ShieldCheck,
    Upload,
    Trash2,
    Save,
    Phone,
    User,
    ArrowLeft,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
    updateCustomerProfile,
    uploadProfileImage,
    deleteProfileImage,
} from '../../api/customerAuthService';
import CustomerSidebar from '../components/CustomerSidebar';
import './Login.css';
import './Profile.css';

const NAME_REGEX = /^[A-Za-zÀ-ÖØ-öø-ÿ]+(?:[ '\-][A-Za-zÀ-ÖØ-öø-ÿ]+)*$/;

function EditProfile() {
    const { user, refreshUser } = useAuth();
    const fileInputRef = useRef(null);

    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [phone, setPhone] = useState('');

    const [fieldErrors, setFieldErrors] = useState({});
    const [apiError, setApiError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [saving, setSaving] = useState(false);
    const [imageBusy, setImageBusy] = useState(false);

    useEffect(() => {
        if (user) {
            setFirstName(user.first_name || '');
            setLastName(user.last_name || '');
            setPhone(user.phone || '');
        }
    }, [user]);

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

    const validate = () => {
        const errors = {};
        const firstErr = validateName(firstName, 'First name');
        if (firstErr) errors.first_name = firstErr;

        const lastErr = validateName(lastName, 'Last name');
        if (lastErr) errors.last_name = lastErr;

        const cleanedPhone = phone.replace(/\s+/g, '');
        if (cleanedPhone && !/^\+?[0-9]{7,15}$/.test(cleanedPhone)) {
            errors.phone = 'Enter a valid phone number (7–15 digits, optional leading +).';
        }

        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setApiError('');
        setSuccessMsg('');

        if (!validate()) return;

        setSaving(true);
        try {
            await updateCustomerProfile({
                first_name: firstName.trim().replace(/\s+/g, ' '),
                last_name: lastName.trim().replace(/\s+/g, ' '),
                phone: phone.replace(/\s+/g, ''),
            });
            await refreshUser();
            setSuccessMsg('Your profile has been updated.');
        } catch (err) {
            const data = err.response?.data;
            if (data && typeof data === 'object') {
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
                setApiError('Failed to update profile.');
            }
        } finally {
            setSaving(false);
        }
    };

    const handleImageChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setApiError('');
        setSuccessMsg('');

        const allowed = ['image/jpeg', 'image/png', 'image/webp'];
        if (!allowed.includes(file.type)) {
            setApiError('Only JPEG, PNG, and WebP images are allowed.');
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setApiError('Image file size must be under 5MB.');
            return;
        }

        setImageBusy(true);
        try {
            await uploadProfileImage(file);
            await refreshUser();
            setSuccessMsg('Profile image updated.');
        } catch (err) {
            const data = err.response?.data;
            setApiError(data?.profile_image?.[0] || data?.error || 'Failed to upload image.');
        } finally {
            setImageBusy(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleRemoveImage = async () => {
        setApiError('');
        setSuccessMsg('');
        setImageBusy(true);
        try {
            await deleteProfileImage();
            await refreshUser();
            setSuccessMsg('Profile image removed.');
        } catch {
            setApiError('Failed to remove profile image.');
        } finally {
            setImageBusy(false);
        }
    };

    const initials = `${user?.first_name?.[0] || ''}${user?.last_name?.[0] || ''}`.toUpperCase() || 'HB';

    return (
        <div className="hb-account-page">
            <div className="hb-auth-topbar">
                <div className="hb-auth-breadcrumbs">
                    <Link to="/">HOME</Link>
                    <span>/</span>
                    <Link to="/profile">MY ACCOUNT</Link>
                    <span>/</span>
                    <strong>EDIT PROFILE</strong>
                </div>
                <div className="hb-auth-protocol">
                    <ShieldCheck size={13} />
                    <span>PATRON DOSSIER UPDATE</span>
                </div>
            </div>

            <div className="hb-account-container">
                <CustomerSidebar />

                <section className="hb-account-card">
                    <div className="hb-account-card-head">
                        <div>
                            <span className="hb-eyebrow">PERSONAL DETAILS</span>
                            <h1>EDIT PROFILE</h1>
                            <p>Update your name, telephone number, and profile portrait.</p>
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

                    {/* Profile Image Section */}
                    <div className="hb-image-upload-box">
                        <div className="hb-profile-avatar-lg">
                            {user?.profile_image ? (
                                <img
                                    src={user.profile_image}
                                    alt={`${user.first_name} ${user.last_name}`}
                                />
                            ) : (
                                <span>{initials}</span>
                            )}
                        </div>
                        <div className="hb-image-actions">
                            <div className="hb-image-btn-row">
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={handleImageChange}
                                    hidden
                                />
                                <button
                                    type="button"
                                    className="hb-btn-outline"
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={imageBusy}
                                >
                                    <Upload size={14} />
                                    <span>{imageBusy ? 'UPLOADING...' : 'UPLOAD PHOTO'}</span>
                                </button>
                                {user?.profile_image && (
                                    <button
                                        type="button"
                                        className="hb-btn-danger-outline"
                                        onClick={handleRemoveImage}
                                        disabled={imageBusy}
                                    >
                                        <Trash2 size={14} />
                                        <span>REMOVE</span>
                                    </button>
                                )}
                            </div>
                            <span className="hb-image-hint">
                                JPEG, PNG, or WebP · Maximum file size 5MB.
                            </span>
                        </div>
                    </div>

                    {/* Profile Details Form */}
                    <form className="hb-auth-form hb-form-narrow" onSubmit={handleSubmit} noValidate>
                        <div className="hb-field">
                            <div className="hb-field-label-row">
                                <label htmlFor="edit-first">FIRST NAME *</label>
                            </div>
                            <div className={`hb-input-box ${fieldErrors.first_name ? 'has-error' : ''}`}>
                                <User size={15} />
                                <input
                                    id="edit-first"
                                    type="text"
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
                                <label htmlFor="edit-last">LAST NAME *</label>
                            </div>
                            <div className={`hb-input-box ${fieldErrors.last_name ? 'has-error' : ''}`}>
                                <User size={15} />
                                <input
                                    id="edit-last"
                                    type="text"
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

                        <div className="hb-field">
                            <div className="hb-field-label-row">
                                <label htmlFor="edit-phone">TELEPHONE NUMBER</label>
                            </div>
                            <div className={`hb-input-box ${fieldErrors.phone ? 'has-error' : ''}`}>
                                <Phone size={15} />
                                <input
                                    id="edit-phone"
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

                        <button type="submit" className="hb-auth-submit" disabled={saving}>
                            <Save size={15} />
                            <span>{saving ? 'SAVING CHANGES...' : 'SAVE PROFILE CHANGES'}</span>
                        </button>
                    </form>
                </section>
            </div>
        </div>
    );
}

export default EditProfile;
