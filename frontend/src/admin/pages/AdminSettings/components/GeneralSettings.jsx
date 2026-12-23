import { useEffect, useState } from 'react';
import adminSettingsService from '../../../../api/adminSettingsService';
import {
    ConfirmDialog,
    FormField,
    ImageUploadField,
    InfoCallout,
    SectionHeader,
    SettingsActionBar,
    StatusBadge,
    ToggleSwitch,
    extractFieldErrors,
} from './SettingsUI';

const CURRENCY_OPTIONS = [
    { code: 'INR', symbol: '₹', label: 'Indian Rupee (INR — ₹)' },
    { code: 'USD', symbol: '$', label: 'US Dollar (USD — $)' },
    { code: 'GBP', symbol: '£', label: 'British Pound (GBP — £)' },
    { code: 'EUR', symbol: '€', label: 'Euro (EUR — €)' },
];

const TIMEZONE_OPTIONS = [
    'Asia/Kolkata',
    'UTC',
    'Europe/London',
    'America/New_York',
    'America/Los_Angeles',
    'Asia/Dubai',
    'Asia/Singapore',
];

function GeneralSettings({ initialData, onSaved, onDirtyChange, notify }) {
    const [form, setForm] = useState(() => ({ ...initialData }));
    const [logoFile, setLogoFile] = useState(null);
    const [logoPreview, setLogoPreview] = useState(initialData?.store_logo_url || null);
    const [removeLogo, setRemoveLogo] = useState(false);

    const [faviconFile, setFaviconFile] = useState(null);
    const [faviconPreview, setFaviconPreview] = useState(initialData?.store_favicon_url || null);
    const [removeFavicon, setRemoveFavicon] = useState(false);

    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState({});
    const [confirmOpen, setConfirmOpen] = useState(false);

    useEffect(() => {
        setForm({ ...initialData });
        setLogoFile(null);
        setLogoPreview(initialData?.store_logo_url || null);
        setRemoveLogo(false);
        setFaviconFile(null);
        setFaviconPreview(initialData?.store_favicon_url || null);
        setRemoveFavicon(false);
        setErrors({});
    }, [initialData]);

    const dirty =
        JSON.stringify({
            store_name: form.store_name,
            store_description: form.store_description,
            store_email: form.store_email,
            store_phone: form.store_phone,
            business_address: form.business_address,
            country: form.country,
            state: form.state,
            city: form.city,
            currency_code: form.currency_code,
            timezone: form.timezone,
            maintenance_mode: form.maintenance_mode,
            store_status: form.store_status,
        }) !==
            JSON.stringify({
                store_name: initialData.store_name,
                store_description: initialData.store_description,
                store_email: initialData.store_email,
                store_phone: initialData.store_phone,
                business_address: initialData.business_address,
                country: initialData.country,
                state: initialData.state,
                city: initialData.city,
                currency_code: initialData.currency_code,
                timezone: initialData.timezone,
                maintenance_mode: initialData.maintenance_mode,
                store_status: initialData.store_status,
            }) ||
        Boolean(logoFile) ||
        removeLogo ||
        Boolean(faviconFile) ||
        removeFavicon;

    useEffect(() => {
        onDirtyChange(dirty);
    }, [dirty, onDirtyChange]);

    const handleChange = (field, value) => {
        setForm((prev) => {
            const next = { ...prev, [field]: value };
            if (field === 'currency_code') {
                const match = CURRENCY_OPTIONS.find((c) => c.code === value);
                if (match) next.currency_symbol = match.symbol;
            }
            if (field === 'maintenance_mode') {
                next.store_status = value ? 'maintenance' : 'live';
            }
            if (field === 'store_status') {
                next.maintenance_mode = value === 'maintenance';
            }
            return next;
        });
        setErrors((prev) => ({ ...prev, [field]: undefined, _form: undefined }));
    };

    const handleSelectLogo = (file) => {
        if (file.size > 2 * 1024 * 1024) {
            setErrors((prev) => ({ ...prev, store_logo: 'Store logo must not exceed 2 MB.' }));
            return;
        }
        setLogoFile(file);
        setRemoveLogo(false);
        setLogoPreview(URL.createObjectURL(file));
        setErrors((prev) => ({ ...prev, store_logo: undefined }));
    };

    const handleSelectFavicon = (file) => {
        if (file.size > 512 * 1024) {
            setErrors((prev) => ({ ...prev, store_favicon: 'Store favicon must not exceed 512 KB.' }));
            return;
        }
        setFaviconFile(file);
        setRemoveFavicon(false);
        setFaviconPreview(URL.createObjectURL(file));
        setErrors((prev) => ({ ...prev, store_favicon: undefined }));
    };

    const handleReset = () => {
        setForm({ ...initialData });
        setLogoFile(null);
        setLogoPreview(initialData?.store_logo_url || null);
        setRemoveLogo(false);
        setFaviconFile(null);
        setFaviconPreview(initialData?.store_favicon_url || null);
        setRemoveFavicon(false);
        setErrors({});
    };

    const performSave = async () => {
        setSaving(true);
        setErrors({});
        try {
            const fd = new FormData();
            fd.append('store_name', (form.store_name || '').trim());
            fd.append('store_description', form.store_description || '');
            fd.append('store_email', (form.store_email || '').trim());
            fd.append('store_phone', (form.store_phone || '').trim());
            fd.append('business_address', form.business_address || '');
            fd.append('country', form.country || '');
            fd.append('state', form.state || '');
            fd.append('city', form.city || '');
            fd.append('currency_code', form.currency_code || 'INR');
            fd.append('currency_symbol', form.currency_symbol || '₹');
            fd.append('timezone', form.timezone || 'Asia/Kolkata');
            fd.append('maintenance_mode', String(Boolean(form.maintenance_mode)));
            fd.append('store_status', form.store_status || 'live');

            if (logoFile) fd.append('store_logo', logoFile);
            if (removeLogo) fd.append('remove_logo', 'true');
            if (faviconFile) fd.append('store_favicon', faviconFile);
            if (removeFavicon) fd.append('remove_favicon', 'true');

            const updated = await adminSettingsService.updateSection('general', fd, true);
            onSaved(updated);
            notify('success', 'General store settings updated successfully.');
        } catch (err) {
            const fieldErrs = extractFieldErrors(err);
            setErrors(fieldErrs);
            notify('error', fieldErrs._form || 'Please review the highlighted fields.');
        } finally {
            setSaving(false);
            setConfirmOpen(false);
        }
    };

    const handleSaveClick = () => {
        if ((form.store_name || '').trim().length < 2) {
            setErrors({ store_name: 'Store name must be at least 2 characters.' });
            return;
        }
        if (form.maintenance_mode && !initialData.maintenance_mode) {
            setConfirmOpen(true);
            return;
        }
        performSave();
    };

    return (
        <div className="settings-section">
            <SectionHeader
                title="General Store Settings"
                description="Core brand identity, contact information, regional preferences, and storefront availability."
                badge={
                    <StatusBadge
                        variant={
                            form.store_status === 'live'
                                ? 'success'
                                : form.store_status === 'maintenance'
                                ? 'warning'
                                : 'neutral'
                        }
                    >
                        {form.store_status === 'live'
                            ? 'Live'
                            : form.store_status === 'maintenance'
                            ? 'Maintenance'
                            : 'Hidden'}
                    </StatusBadge>
                }
            />

            {errors._form && <InfoCallout variant="warning">{errors._form}</InfoCallout>}

            <div className="settings-card">
                <h3 className="settings-card-title">Brand Identity</h3>
                <div className="settings-grid-2">
                    <FormField label="Store Name" htmlFor="store_name" required error={errors.store_name}>
                        <input
                            id="store_name"
                            type="text"
                            className="settings-input"
                            value={form.store_name || ''}
                            onChange={(e) => handleChange('store_name', e.target.value)}
                            maxLength={120}
                        />
                    </FormField>
                    <FormField label="Store Visibility Status" htmlFor="store_status" error={errors.store_status}>
                        <select
                            id="store_status"
                            className="settings-select"
                            value={form.store_status || 'live'}
                            onChange={(e) => handleChange('store_status', e.target.value)}
                        >
                            <option value="live">Live &amp; Public</option>
                            <option value="maintenance">Maintenance Mode</option>
                            <option value="hidden">Temporarily Hidden</option>
                        </select>
                    </FormField>
                </div>

                <FormField
                    label="Store Description"
                    htmlFor="store_description"
                    hint="Displayed on storefront metadata and brand communications."
                    error={errors.store_description}
                >
                    <textarea
                        id="store_description"
                        className="settings-textarea"
                        rows={3}
                        value={form.store_description || ''}
                        onChange={(e) => handleChange('store_description', e.target.value)}
                    />
                </FormField>

                <div className="settings-grid-2">
                    <ImageUploadField
                        label="Store Logo"
                        hint="PNG, JPG, WebP, or SVG. Max 2 MB."
                        previewUrl={logoPreview}
                        onSelectFile={handleSelectLogo}
                        onRemove={() => {
                            setLogoFile(null);
                            setLogoPreview(null);
                            setRemoveLogo(true);
                        }}
                        error={errors.store_logo}
                    />
                    <ImageUploadField
                        label="Store Favicon"
                        hint="PNG, ICO, SVG, or WebP. Max 512 KB."
                        previewUrl={faviconPreview}
                        onSelectFile={handleSelectFavicon}
                        onRemove={() => {
                            setFaviconFile(null);
                            setFaviconPreview(null);
                            setRemoveFavicon(true);
                        }}
                        accept="image/png,image/x-icon,image/svg+xml,image/webp"
                        error={errors.store_favicon}
                        compact
                    />
                </div>
            </div>

            <div className="settings-card">
                <h3 className="settings-card-title">Contact &amp; Business Address</h3>
                <div className="settings-grid-2">
                    <FormField label="Store Email" htmlFor="store_email" error={errors.store_email}>
                        <input
                            id="store_email"
                            type="email"
                            className="settings-input"
                            value={form.store_email || ''}
                            onChange={(e) => handleChange('store_email', e.target.value)}
                        />
                    </FormField>
                    <FormField label="Contact Number" htmlFor="store_phone" error={errors.store_phone}>
                        <input
                            id="store_phone"
                            type="text"
                            className="settings-input"
                            placeholder="+91 98765 43210"
                            value={form.store_phone || ''}
                            onChange={(e) => handleChange('store_phone', e.target.value)}
                        />
                    </FormField>
                </div>

                <FormField label="Business Address" htmlFor="business_address" error={errors.business_address}>
                    <textarea
                        id="business_address"
                        className="settings-textarea"
                        rows={2}
                        value={form.business_address || ''}
                        onChange={(e) => handleChange('business_address', e.target.value)}
                    />
                </FormField>

                <div className="settings-grid-3">
                    <FormField label="Country" htmlFor="country" error={errors.country}>
                        <input
                            id="country"
                            type="text"
                            className="settings-input"
                            value={form.country || ''}
                            onChange={(e) => handleChange('country', e.target.value)}
                        />
                    </FormField>
                    <FormField label="State / Province" htmlFor="state" error={errors.state}>
                        <input
                            id="state"
                            type="text"
                            className="settings-input"
                            value={form.state || ''}
                            onChange={(e) => handleChange('state', e.target.value)}
                        />
                    </FormField>
                    <FormField label="City" htmlFor="city" error={errors.city}>
                        <input
                            id="city"
                            type="text"
                            className="settings-input"
                            value={form.city || ''}
                            onChange={(e) => handleChange('city', e.target.value)}
                        />
                    </FormField>
                </div>
            </div>

            <div className="settings-card">
                <h3 className="settings-card-title">Regional Configuration</h3>
                <div className="settings-grid-2">
                    <FormField label="Currency" htmlFor="currency_code" error={errors.currency_code}>
                        <select
                            id="currency_code"
                            className="settings-select"
                            value={form.currency_code || 'INR'}
                            onChange={(e) => handleChange('currency_code', e.target.value)}
                        >
                            {CURRENCY_OPTIONS.map((c) => (
                                <option key={c.code} value={c.code}>
                                    {c.label}
                                </option>
                            ))}
                        </select>
                    </FormField>
                    <FormField label="Timezone" htmlFor="timezone" error={errors.timezone}>
                        <select
                            id="timezone"
                            className="settings-select"
                            value={form.timezone || 'Asia/Kolkata'}
                            onChange={(e) => handleChange('timezone', e.target.value)}
                        >
                            {TIMEZONE_OPTIONS.map((tz) => (
                                <option key={tz} value={tz}>
                                    {tz}
                                </option>
                            ))}
                        </select>
                    </FormField>
                </div>
            </div>

            <div className="settings-card">
                <h3 className="settings-card-title">Store Availability</h3>
                <ToggleSwitch
                    id="maintenance_mode"
                    checked={Boolean(form.maintenance_mode)}
                    onChange={(val) => handleChange('maintenance_mode', val)}
                    label="Enable Maintenance Mode"
                    description="Temporarily marks the storefront as under maintenance in the public configuration API."
                />
            </div>

            <SettingsActionBar dirty={dirty} saving={saving} onSave={handleSaveClick} onReset={handleReset} />

            <ConfirmDialog
                open={confirmOpen}
                title="Enable Maintenance Mode?"
                message="Enabling maintenance mode updates the storefront status to Maintenance. Public API consumers will see that the store is temporarily unavailable."
                confirmLabel="Enable Maintenance"
                danger
                onConfirm={performSave}
                onCancel={() => setConfirmOpen(false)}
            />
        </div>
    );
}

export default GeneralSettings;
