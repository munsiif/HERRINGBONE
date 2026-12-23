import { useState, useEffect } from 'react';
import { X, Save } from 'lucide-react';
import { createAddress, updateAddress } from '../../api/customerAuthService';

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

function CheckoutAddressModal({ isOpen, onClose, editingAddress, onSaved }) {
    const [form, setForm] = useState(EMPTY_FORM);
    const [fieldErrors, setFieldErrors] = useState({});
    const [apiError, setApiError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setApiError('');
        setFieldErrors({});
        if (editingAddress) {
            setForm({
                full_name: editingAddress.full_name || '',
                phone: editingAddress.phone || '',
                street_address: editingAddress.street_address || '',
                city: editingAddress.city || '',
                state: editingAddress.state || '',
                postal_code: editingAddress.postal_code || '',
                country: editingAddress.country || 'India',
                is_default: Boolean(editingAddress.is_default),
            });
        } else {
            setForm(EMPTY_FORM);
        }
    }, [isOpen, editingAddress]);

    if (!isOpen) return null;

    const handleChange = (field, value) => {
        setForm((prev) => ({ ...prev, [field]: value }));
        if (fieldErrors[field]) {
            setFieldErrors((prev) => ({ ...prev, [field]: '' }));
        }
    };

    const validate = () => {
        const errors = {};
        const name = form.full_name.trim().replace(/\s+/g, ' ');
        if (!name || name.length < 2 || !NAME_REGEX.test(name)) {
            errors.full_name = 'Enter a valid full name.';
        }
        const cleanedPhone = form.phone.replace(/\s+/g, '');
        if (!/^\+?[0-9]{7,15}$/.test(cleanedPhone)) {
            errors.phone = 'Enter a valid phone number (7–15 digits).';
        }
        if (!form.street_address.trim()) errors.street_address = 'Street address is required.';
        if (!form.city.trim()) errors.city = 'City is required.';
        if (!form.state.trim()) errors.state = 'State is required.';
        if (!/^[A-Za-z0-9\-\s]{3,12}$/.test(form.postal_code.trim())) {
            errors.postal_code = 'Enter a valid postal code.';
        }
        if (!form.country.trim()) errors.country = 'Country is required.';

        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setApiError('');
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
            let saved;
            if (editingAddress) {
                saved = await updateAddress(editingAddress.id, payload);
            } else {
                saved = await createAddress(payload);
            }
            onSaved(saved);
            onClose();
        } catch (err) {
            const data = err.response?.data;
            if (data && typeof data === 'object') {
                const nextErrors = {};
                Object.entries(data).forEach(([k, v]) => {
                    nextErrors[k] = Array.isArray(v) ? v[0] : String(v);
                });
                if (nextErrors.error || nextErrors.detail) {
                    setApiError(nextErrors.error || nextErrors.detail);
                } else {
                    setFieldErrors(nextErrors);
                }
            } else {
                setApiError('Could not save address. Please try again.');
            }
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="hb-modal-backdrop" onClick={onClose}>
            <div className="hb-modal-card" onClick={(e) => e.stopPropagation()}>
                <div className="hb-modal-head">
                    <div>
                        <span>DELIVERY DESTINATION</span>
                        <h2>{editingAddress ? 'EDIT ADDRESS' : 'ADD NEW ADDRESS'}</h2>
                    </div>
                    <button type="button" className="hb-modal-close" onClick={onClose}>
                        <X size={18} />
                    </button>
                </div>

                {apiError && <div className="hb-checkout-error">{apiError}</div>}

                <form onSubmit={handleSubmit} className="hb-modal-form" noValidate>
                    <div className="hb-modal-grid">
                        <div className="hb-co-field">
                            <label>FULL NAME *</label>
                            <input
                                type="text"
                                placeholder="Alistair Vance"
                                value={form.full_name}
                                onChange={(e) => handleChange('full_name', e.target.value)}
                            />
                            {fieldErrors.full_name && <span>{fieldErrors.full_name}</span>}
                        </div>

                        <div className="hb-co-field">
                            <label>TELEPHONE *</label>
                            <input
                                type="tel"
                                placeholder="+91 9876543210"
                                value={form.phone}
                                onChange={(e) => handleChange('phone', e.target.value)}
                            />
                            {fieldErrors.phone && <span>{fieldErrors.phone}</span>}
                        </div>
                    </div>

                    <div className="hb-co-field">
                        <label>STREET ADDRESS *</label>
                        <input
                            type="text"
                            placeholder="14 Savile Row, Mayfair"
                            value={form.street_address}
                            onChange={(e) => handleChange('street_address', e.target.value)}
                        />
                        {fieldErrors.street_address && <span>{fieldErrors.street_address}</span>}
                    </div>

                    <div className="hb-modal-grid">
                        <div className="hb-co-field">
                            <label>CITY *</label>
                            <input
                                type="text"
                                placeholder="Mumbai"
                                value={form.city}
                                onChange={(e) => handleChange('city', e.target.value)}
                            />
                            {fieldErrors.city && <span>{fieldErrors.city}</span>}
                        </div>

                        <div className="hb-co-field">
                            <label>STATE *</label>
                            <input
                                type="text"
                                placeholder="Maharashtra"
                                value={form.state}
                                onChange={(e) => handleChange('state', e.target.value)}
                            />
                            {fieldErrors.state && <span>{fieldErrors.state}</span>}
                        </div>
                    </div>

                    <div className="hb-modal-grid">
                        <div className="hb-co-field">
                            <label>POSTAL CODE *</label>
                            <input
                                type="text"
                                placeholder="400001"
                                value={form.postal_code}
                                onChange={(e) => handleChange('postal_code', e.target.value)}
                            />
                            {fieldErrors.postal_code && <span>{fieldErrors.postal_code}</span>}
                        </div>

                        <div className="hb-co-field">
                            <label>COUNTRY *</label>
                            <input
                                type="text"
                                placeholder="India"
                                value={form.country}
                                onChange={(e) => handleChange('country', e.target.value)}
                            />
                            {fieldErrors.country && <span>{fieldErrors.country}</span>}
                        </div>
                    </div>

                    <label className="hb-co-checkbox">
                        <input
                            type="checkbox"
                            checked={form.is_default}
                            onChange={(e) => handleChange('is_default', e.target.checked)}
                        />
                        <span>Set as default delivery address</span>
                    </label>

                    <div className="hb-modal-actions">
                        <button type="submit" className="hb-co-primary-btn" disabled={submitting}>
                            <Save size={14} />
                            <span>{submitting ? 'SAVING...' : editingAddress ? 'UPDATE ADDRESS' : 'SAVE ADDRESS'}</span>
                        </button>
                        <button type="button" className="hb-co-secondary-btn" onClick={onClose}>
                            CANCEL
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default CheckoutAddressModal;