import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    ShieldCheck,
    MapPin,
    Plus,
    Edit3,
    Trash2,
    Star,
    X,
    Save,
} from 'lucide-react';
import {
    getAddresses,
    createAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
} from '../../api/customerAuthService';
import CustomerSidebar from '../components/CustomerSidebar';
import './Login.css';
import './Profile.css';
import './Addresses.css';

const EMPTY_FORM = {
    full_name: '',
    phone: '',
    street_address: '',
    city: '',
    state: '',
    postal_code: '',
    country: 'India',
    is_default: false,
};

const NAME_REGEX = /^[A-Za-zÀ-ÖØ-öø-ÿ]+(?:[ '\-][A-Za-zÀ-ÖØ-öø-ÿ]+)*$/;

function Addresses() {
    const [addresses, setAddresses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [apiError, setApiError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    // Form state
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [fieldErrors, setFieldErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);
    const [busyId, setBusyId] = useState(null);

    const fetchAddresses = async () => {
        try {
            setLoading(true);
            setApiError('');
            const data = await getAddresses();
            setAddresses(data);
        } catch {
            setApiError('Failed to load saved addresses.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAddresses();
    }, []);

    const openAddForm = () => {
        setEditingId(null);
        setForm(EMPTY_FORM);
        setFieldErrors({});
        setApiError('');
        setSuccessMsg('');
        setShowForm(true);
    };

    const openEditForm = (addr) => {
        setEditingId(addr.id);
        setForm({
            full_name: addr.full_name || '',
            phone: addr.phone || '',
            street_address: addr.street_address || '',
            city: addr.city || '',
            state: addr.state || '',
            postal_code: addr.postal_code || '',
            country: addr.country || 'India',
            is_default: Boolean(addr.is_default),
        });
        setFieldErrors({});
        setApiError('');
        setSuccessMsg('');
        setShowForm(true);
    };

    const closeForm = () => {
        setShowForm(false);
        setEditingId(null);
        setForm(EMPTY_FORM);
        setFieldErrors({});
    };

    const handleChange = (field, value) => {
        setForm((prev) => ({ ...prev, [field]: value }));
        if (fieldErrors[field]) {
            setFieldErrors((prev) => ({ ...prev, [field]: '' }));
        }
    };

    const validate = () => {
        const errors = {};
        const name = form.full_name.trim().replace(/\s+/g, ' ');
        if (!name) {
            errors.full_name = 'Full name is required.';
        } else if (name.length < 2 || !NAME_REGEX.test(name)) {
            errors.full_name = 'Enter a valid full name (letters only).';
        }

        const cleanedPhone = form.phone.replace(/\s+/g, '');
        if (!cleanedPhone) {
            errors.phone = 'Phone number is required.';
        } else if (!/^\+?[0-9]{7,15}$/.test(cleanedPhone)) {
            errors.phone = 'Enter a valid phone number (7–15 digits).';
        }

        if (!form.street_address.trim()) {
            errors.street_address = 'Street address is required.';
        }
        if (!form.city.trim()) {
            errors.city = 'City is required.';
        }
        if (!form.state.trim()) {
            errors.state = 'State is required.';
        }
        if (!form.postal_code.trim()) {
            errors.postal_code = 'Postal code is required.';
        } else if (!/^[A-Za-z0-9\-\s]{3,12}$/.test(form.postal_code.trim())) {
            errors.postal_code = 'Enter a valid postal code.';
        }
        if (!form.country.trim()) {
            errors.country = 'Country is required.';
        }

        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setApiError('');
        setSuccessMsg('');

        if (!validate()) return;

        const payload = {
            full_name: form.full_name.trim().replace(/\s+/g, ' '),
            phone: form.phone.replace(/\s+/g, ''),
            street_address: form.street_address.trim(),
            city: form.city.trim(),
            state: form.state.trim(),
            postal_code: form.postal_code.trim(),
            country: form.country.trim(),
            is_default: form.is_default,
        };

        setSubmitting(true);
        try {
            if (editingId) {
                await updateAddress(editingId, payload);
                setSuccessMsg('Address updated successfully.');
            } else {
                await createAddress(payload);
                setSuccessMsg('New address added successfully.');
            }
            closeForm();
            await fetchAddresses();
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
                setApiError('Failed to save address.');
            }
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (addrId) => {
        if (!window.confirm('Are you sure you want to delete this address?')) return;

        setApiError('');
        setSuccessMsg('');
        setBusyId(addrId);
        try {
            await deleteAddress(addrId);
            setSuccessMsg('Address deleted.');
            if (editingId === addrId) closeForm();
            await fetchAddresses();
        } catch {
            setApiError('Failed to delete address.');
        } finally {
            setBusyId(null);
        }
    };

    const handleSetDefault = async (addrId) => {
        setApiError('');
        setSuccessMsg('');
        setBusyId(addrId);
        try {
            await setDefaultAddress(addrId);
            setSuccessMsg('Default delivery address updated.');
            await fetchAddresses();
        } catch {
            setApiError('Failed to update default address.');
        } finally {
            setBusyId(null);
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
                    <strong>ADDRESS BOOK</strong>
                </div>
                <div className="hb-auth-protocol">
                    <ShieldCheck size={13} />
                    <span>WHITE-GLOVE DELIVERY DESTINATIONS</span>
                </div>
            </div>

            <div className="hb-account-container">
                <CustomerSidebar />

                <section className="hb-account-card">
                    <div className="hb-account-card-head">
                        <div>
                            <span className="hb-eyebrow">DELIVERY DESTINATIONS</span>
                            <h1>ADDRESS BOOK</h1>
                            <p>Manage your saved residences and select your default shipping address.</p>
                        </div>
                        {!showForm && (
                            <button type="button" className="hb-btn-outline" onClick={openAddForm}>
                                <Plus size={14} />
                                <span>Add New Address</span>
                            </button>
                        )}
                    </div>

                    {successMsg && <div className="hb-auth-success-banner">{successMsg}</div>}
                    {apiError && (
                        <div className="hb-auth-alert" role="alert">
                            {apiError}
                        </div>
                    )}

                    {/* Add / Edit Form */}
                    {showForm && (
                        <div className="hb-addr-form-box">
                            <div className="hb-addr-form-head">
                                <h2>{editingId ? 'EDIT ADDRESS' : 'ADD NEW ADDRESS'}</h2>
                                <button
                                    type="button"
                                    className="hb-addr-close"
                                    onClick={closeForm}
                                    aria-label="Close form"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <form className="hb-auth-form" onSubmit={handleSubmit} noValidate>
                                <div className="hb-addr-two-col">
                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="addr-name">FULL NAME *</label>
                                        </div>
                                        <div className={`hb-input-box ${fieldErrors.full_name ? 'has-error' : ''}`}>
                                            <input
                                                id="addr-name"
                                                type="text"
                                                placeholder="Alistair Vance"
                                                value={form.full_name}
                                                onChange={(e) => handleChange('full_name', e.target.value)}
                                            />
                                        </div>
                                        {fieldErrors.full_name && (
                                            <span className="hb-field-error">{fieldErrors.full_name}</span>
                                        )}
                                    </div>

                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="addr-phone">TELEPHONE *</label>
                                        </div>
                                        <div className={`hb-input-box ${fieldErrors.phone ? 'has-error' : ''}`}>
                                            <input
                                                id="addr-phone"
                                                type="tel"
                                                placeholder="+91 9876543210"
                                                value={form.phone}
                                                onChange={(e) => handleChange('phone', e.target.value)}
                                            />
                                        </div>
                                        {fieldErrors.phone && (
                                            <span className="hb-field-error">{fieldErrors.phone}</span>
                                        )}
                                    </div>
                                </div>

                                <div className="hb-field">
                                    <div className="hb-field-label-row">
                                        <label htmlFor="addr-street">STREET ADDRESS *</label>
                                    </div>
                                    <div className={`hb-input-box ${fieldErrors.street_address ? 'has-error' : ''}`}>
                                        <input
                                            id="addr-street"
                                            type="text"
                                            placeholder="14 Savile Row, Mayfair"
                                            value={form.street_address}
                                            onChange={(e) => handleChange('street_address', e.target.value)}
                                        />
                                    </div>
                                    {fieldErrors.street_address && (
                                        <span className="hb-field-error">{fieldErrors.street_address}</span>
                                    )}
                                </div>

                                <div className="hb-addr-two-col">
                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="addr-city">CITY *</label>
                                        </div>
                                        <div className={`hb-input-box ${fieldErrors.city ? 'has-error' : ''}`}>
                                            <input
                                                id="addr-city"
                                                type="text"
                                                placeholder="Mumbai"
                                                value={form.city}
                                                onChange={(e) => handleChange('city', e.target.value)}
                                            />
                                        </div>
                                        {fieldErrors.city && (
                                            <span className="hb-field-error">{fieldErrors.city}</span>
                                        )}
                                    </div>

                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="addr-state">STATE / PROVINCE *</label>
                                        </div>
                                        <div className={`hb-input-box ${fieldErrors.state ? 'has-error' : ''}`}>
                                            <input
                                                id="addr-state"
                                                type="text"
                                                placeholder="Maharashtra"
                                                value={form.state}
                                                onChange={(e) => handleChange('state', e.target.value)}
                                            />
                                        </div>
                                        {fieldErrors.state && (
                                            <span className="hb-field-error">{fieldErrors.state}</span>
                                        )}
                                    </div>
                                </div>

                                <div className="hb-addr-two-col">
                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="addr-zip">POSTAL CODE *</label>
                                        </div>
                                        <div className={`hb-input-box ${fieldErrors.postal_code ? 'has-error' : ''}`}>
                                            <input
                                                id="addr-zip"
                                                type="text"
                                                placeholder="400001"
                                                value={form.postal_code}
                                                onChange={(e) => handleChange('postal_code', e.target.value)}
                                            />
                                        </div>
                                        {fieldErrors.postal_code && (
                                            <span className="hb-field-error">{fieldErrors.postal_code}</span>
                                        )}
                                    </div>

                                    <div className="hb-field">
                                        <div className="hb-field-label-row">
                                            <label htmlFor="addr-country">COUNTRY *</label>
                                        </div>
                                        <div className={`hb-input-box ${fieldErrors.country ? 'has-error' : ''}`}>
                                            <input
                                                id="addr-country"
                                                type="text"
                                                placeholder="India"
                                                value={form.country}
                                                onChange={(e) => handleChange('country', e.target.value)}
                                            />
                                        </div>
                                        {fieldErrors.country && (
                                            <span className="hb-field-error">{fieldErrors.country}</span>
                                        )}
                                    </div>
                                </div>

                                <label className="hb-checkbox">
                                    <input
                                        type="checkbox"
                                        checked={form.is_default}
                                        onChange={(e) => handleChange('is_default', e.target.checked)}
                                    />
                                    <span>Set as my default delivery address</span>
                                </label>

                                <div className="hb-addr-form-actions">
                                    <button type="submit" className="hb-auth-submit" disabled={submitting}>
                                        <Save size={15} />
                                        <span>
                                            {submitting
                                                ? 'SAVING...'
                                                : editingId
                                                    ? 'UPDATE ADDRESS'
                                                    : 'SAVE ADDRESS'}
                                        </span>
                                    </button>
                                    <button type="button" className="hb-btn-outline" onClick={closeForm}>
                                        Cancel
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}

                    {/* Address List */}
                    {loading ? (
                        <p className="hb-addr-empty">Loading saved addresses...</p>
                    ) : addresses.length === 0 ? (
                        <div className="hb-addr-empty-box">
                            <MapPin size={28} />
                            <h3>No Saved Addresses Yet</h3>
                            <p>Add a delivery address for faster bespoke checkout.</p>
                            {!showForm && (
                                <button type="button" className="hb-btn-outline" onClick={openAddForm}>
                                    <Plus size={14} />
                                    <span>Add Your First Address</span>
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="hb-addr-grid">
                            {addresses.map((addr) => (
                                <article
                                    key={addr.id}
                                    className={`hb-addr-card ${addr.is_default ? 'is-default' : ''}`}
                                >
                                    <div className="hb-addr-card-top">
                                        <h3>{addr.full_name}</h3>
                                        {addr.is_default && (
                                            <span className="hb-addr-default-badge">DEFAULT</span>
                                        )}
                                    </div>

                                    <p className="hb-addr-lines">
                                        {addr.street_address}
                                        <br />
                                        {addr.city}, {addr.state} {addr.postal_code}
                                        <br />
                                        {addr.country}
                                    </p>

                                    <p className="hb-addr-phone">Tel: {addr.phone}</p>

                                    <div className="hb-addr-card-actions">
                                        <button
                                            type="button"
                                            className="hb-addr-action-btn"
                                            onClick={() => openEditForm(addr)}
                                            disabled={busyId === addr.id}
                                        >
                                            <Edit3 size={13} />
                                            <span>Edit</span>
                                        </button>

                                        {!addr.is_default && (
                                            <button
                                                type="button"
                                                className="hb-addr-action-btn"
                                                onClick={() => handleSetDefault(addr.id)}
                                                disabled={busyId === addr.id}
                                            >
                                                <Star size={13} />
                                                <span>Set Default</span>
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            className="hb-addr-action-btn danger"
                                            onClick={() => handleDelete(addr.id)}
                                            disabled={busyId === addr.id}
                                        >
                                            <Trash2 size={13} />
                                            <span>Delete</span>
                                        </button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}

export default Addresses;
