import { useEffect, useState } from 'react';
import adminSettingsService from '../../../../api/adminSettingsService';
import {
    ConfirmDialog,
    FormField,
    InfoCallout,
    SectionHeader,
    SettingsActionBar,
    ToggleSwitch,
    extractFieldErrors,
} from './SettingsUI';

function StorefrontSettings({ initialData, onSaved, onDirtyChange, notify }) {
    const [form, setForm] = useState(() => ({ ...initialData }));
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState({});
    const [confirmOpen, setConfirmOpen] = useState(false);

    useEffect(() => {
        setForm({ ...initialData });
        setErrors({});
    }, [initialData]);

    const dirty = JSON.stringify(form) !== JSON.stringify(initialData);

    useEffect(() => {
        onDirtyChange(dirty);
    }, [dirty, onDirtyChange]);

    const handleChange = (field, value) => {
        setForm((prev) => ({ ...prev, [field]: value }));
        setErrors((prev) => ({ ...prev, [field]: undefined, _form: undefined }));
    };

    const performSave = async () => {
        setSaving(true);
        setErrors({});
        try {
            const updated = await adminSettingsService.updateSection('storefront', {
                allow_customer_registration: Boolean(form.allow_customer_registration),
                allow_guest_checkout: Boolean(form.allow_guest_checkout),
                enable_product_reviews: Boolean(form.enable_product_reviews),
                enable_wishlist: Boolean(form.enable_wishlist),
                enable_newsletter: Boolean(form.enable_newsletter),
                show_stock_status: Boolean(form.show_stock_status),
                allow_out_of_stock_purchase: Boolean(form.allow_out_of_stock_purchase),
                announcement_enabled: Boolean(form.announcement_enabled),
                announcement_text: (form.announcement_text || '').trim(),
            });
            onSaved(updated);
            notify('success', 'Storefront configuration updated.');
        } catch (err) {
            const fieldErrs = extractFieldErrors(err);
            setErrors(fieldErrs);
            notify('error', fieldErrs._form || 'Unable to save storefront settings.');
        } finally {
            setSaving(false);
            setConfirmOpen(false);
        }
    };

    const handleSaveClick = () => {
        if (form.announcement_enabled && !(form.announcement_text || '').trim()) {
            setErrors({ announcement_text: 'Announcement text is required when enabled.' });
            return;
        }
        if (!form.allow_customer_registration && initialData.allow_customer_registration) {
            setConfirmOpen(true);
            return;
        }
        performSave();
    };

    return (
        <div className="settings-section">
            <SectionHeader
                title="Storefront Configuration"
                description="Control customer-facing features, stock visibility, and promotional announcements exposed via the public settings API."
            />

            {errors._form && <InfoCallout variant="warning">{errors._form}</InfoCallout>}

            <div className="settings-card">
                <h3 className="settings-card-title">Customer Accounts &amp; Shopping</h3>
                <ToggleSwitch
                    id="allow_customer_registration"
                    checked={Boolean(form.allow_customer_registration)}
                    onChange={(v) => handleChange('allow_customer_registration', v)}
                    label="Enable Customer Registration"
                    description="Allow new visitors to create customer accounts on the storefront."
                />
                <ToggleSwitch
                    id="allow_guest_checkout"
                    checked={Boolean(form.allow_guest_checkout)}
                    onChange={(v) => handleChange('allow_guest_checkout', v)}
                    label="Allow Guest Checkout"
                    description="Preference flag only — checkout currently requires an authenticated customer account."
                />
                <ToggleSwitch
                    id="enable_product_reviews"
                    checked={Boolean(form.enable_product_reviews)}
                    onChange={(v) => handleChange('enable_product_reviews', v)}
                    label="Enable Product Reviews"
                    description="Display and accept verified customer reviews on product detail pages."
                />
                <ToggleSwitch
                    id="enable_wishlist"
                    checked={Boolean(form.enable_wishlist)}
                    onChange={(v) => handleChange('enable_wishlist', v)}
                    label="Enable Wishlist"
                    description="Allow customers to save pieces to their personal wishlist."
                />
                <ToggleSwitch
                    id="enable_newsletter"
                    checked={Boolean(form.enable_newsletter)}
                    onChange={(v) => handleChange('enable_newsletter', v)}
                    label="Enable Newsletter Section"
                    description="Show the newsletter subscription callout on the storefront homepage."
                />
            </div>

            <div className="settings-card">
                <h3 className="settings-card-title">Inventory Display</h3>
                <ToggleSwitch
                    id="show_stock_status"
                    checked={Boolean(form.show_stock_status)}
                    onChange={(v) => handleChange('show_stock_status', v)}
                    label="Show Product Stock Status"
                    description="Display availability and low-stock indicators on product pages."
                />
                <ToggleSwitch
                    id="allow_out_of_stock_purchase"
                    checked={Boolean(form.allow_out_of_stock_purchase)}
                    onChange={(v) => handleChange('allow_out_of_stock_purchase', v)}
                    label="Allow Out-of-Stock Purchasing (Backorders)"
                    description="When disabled, checkout blocks items with insufficient stock."
                />
            </div>

            <div className="settings-card">
                <h3 className="settings-card-title">Announcement Bar</h3>
                <ToggleSwitch
                    id="announcement_enabled"
                    checked={Boolean(form.announcement_enabled)}
                    onChange={(v) => handleChange('announcement_enabled', v)}
                    label="Display Announcement Bar"
                    description="Expose a top announcement banner message for the storefront header."
                />
                <FormField
                    label="Announcement Message"
                    htmlFor="announcement_text"
                    hint="Keep concise for optimal display on mobile devices (max 220 characters)."
                    error={errors.announcement_text}
                >
                    <input
                        id="announcement_text"
                        type="text"
                        className="settings-input"
                        maxLength={220}
                        placeholder="Complimentary insured shipping on orders above ₹2,999."
                        value={form.announcement_text || ''}
                        onChange={(e) => handleChange('announcement_text', e.target.value)}
                    />
                </FormField>
            </div>

            <SettingsActionBar
                dirty={dirty}
                saving={saving}
                onSave={handleSaveClick}
                onReset={() => {
                    setForm({ ...initialData });
                    setErrors({});
                }}
            />

            <ConfirmDialog
                open={confirmOpen}
                title="Disable Customer Registration?"
                message="New shoppers will no longer be flagged as allowed to register on the storefront. Existing customers can continue signing in."
                confirmLabel="Disable Registration"
                danger
                onConfirm={performSave}
                onCancel={() => setConfirmOpen(false)}
            />
        </div>
    );
}

export default StorefrontSettings;
