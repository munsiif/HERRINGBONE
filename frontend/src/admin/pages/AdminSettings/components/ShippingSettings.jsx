import { useEffect, useState } from 'react';
import adminSettingsService from '../../../../api/adminSettingsService';
import {
    FormField,
    InfoCallout,
    SectionHeader,
    SettingsActionBar,
    StatusBadge,
    ToggleSwitch,
    extractFieldErrors,
} from './SettingsUI';

function ShippingSettings({ initialData, onSaved, onDirtyChange, notify }) {
    const [form, setForm] = useState(() => ({ ...initialData }));
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState({});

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

    const handleSave = async () => {
        if (Number(form.estimated_delivery_min_days) > Number(form.estimated_delivery_max_days)) {
            setErrors({
                estimated_delivery_max_days: 'Max days must be greater than or equal to min days.',
            });
            return;
        }
        setSaving(true);
        setErrors({});
        try {
            const updated = await adminSettingsService.updateSection('shipping', {
                shipping_enabled: Boolean(form.shipping_enabled),
                standard_shipping_charge: form.standard_shipping_charge,
                free_shipping_threshold: form.free_shipping_threshold,
                delivery_regions: form.delivery_regions || '',
                estimated_delivery_min_days: Number(form.estimated_delivery_min_days),
                estimated_delivery_max_days: Number(form.estimated_delivery_max_days),
                estimated_delivery_note: (form.estimated_delivery_note || '').trim(),
            });
            onSaved(updated);
            notify('success', 'Shipping settings saved and applied to live checkout calculations.');
        } catch (err) {
            const fieldErrs = extractFieldErrors(err);
            setErrors(fieldErrs);
            notify('error', fieldErrs._form || 'Unable to save shipping settings.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="settings-section">
            <SectionHeader
                title="Shipping Settings"
                description="Set live checkout shipping rates, free-shipping thresholds, delivery zones, and fulfillment estimates."
                badge={
                    <StatusBadge variant={form.shipping_enabled ? 'success' : 'neutral'}>
                        {form.shipping_enabled ? 'Shipping Active' : 'Free Shipping Only'}
                    </StatusBadge>
                }
            />

            {errors._form && <InfoCallout variant="warning">{errors._form}</InfoCallout>}

            <div className="settings-card">
                <h3 className="settings-card-title">Rates &amp; Thresholds</h3>
                <ToggleSwitch
                    id="shipping_enabled"
                    checked={Boolean(form.shipping_enabled)}
                    onChange={(v) => handleChange('shipping_enabled', v)}
                    label="Charge Shipping Below Threshold"
                    description="When disabled, all orders receive complimentary shipping at checkout."
                />
                <div className="settings-grid-2" style={{ marginTop: 14 }}>
                    <FormField
                        label="Standard Shipping Charge (₹)"
                        htmlFor="standard_shipping_charge"
                        hint="Applied to checkout orders below the free shipping threshold."
                        error={errors.standard_shipping_charge}
                    >
                        <input
                            id="standard_shipping_charge"
                            type="number"
                            min="0"
                            step="0.01"
                            className="settings-input"
                            value={form.standard_shipping_charge ?? '149.00'}
                            onChange={(e) => handleChange('standard_shipping_charge', e.target.value)}
                        />
                    </FormField>
                    <FormField
                        label="Free Shipping Threshold (₹)"
                        htmlFor="free_shipping_threshold"
                        hint="Orders at or above this discounted subtotal ship free."
                        error={errors.free_shipping_threshold}
                    >
                        <input
                            id="free_shipping_threshold"
                            type="number"
                            min="0"
                            step="0.01"
                            className="settings-input"
                            value={form.free_shipping_threshold ?? '2999.00'}
                            onChange={(e) => handleChange('free_shipping_threshold', e.target.value)}
                        />
                    </FormField>
                </div>
            </div>

            <div className="settings-card">
                <h3 className="settings-card-title">Delivery Regions &amp; Estimates</h3>
                <FormField
                    label="Available Delivery Regions"
                    htmlFor="delivery_regions"
                    hint="Comma-separated or line-separated regions served by your couriers."
                    error={errors.delivery_regions}
                >
                    <textarea
                        id="delivery_regions"
                        className="settings-textarea"
                        rows={2}
                        value={form.delivery_regions || ''}
                        onChange={(e) => handleChange('delivery_regions', e.target.value)}
                    />
                </FormField>

                <div className="settings-grid-2">
                    <FormField
                        label="Estimated Delivery Min (Days)"
                        htmlFor="estimated_delivery_min_days"
                        error={errors.estimated_delivery_min_days}
                    >
                        <input
                            id="estimated_delivery_min_days"
                            type="number"
                            min="1"
                            max="60"
                            className="settings-input"
                            value={form.estimated_delivery_min_days ?? 3}
                            onChange={(e) => handleChange('estimated_delivery_min_days', e.target.value)}
                        />
                    </FormField>
                    <FormField
                        label="Estimated Delivery Max (Days)"
                        htmlFor="estimated_delivery_max_days"
                        error={errors.estimated_delivery_max_days}
                    >
                        <input
                            id="estimated_delivery_max_days"
                            type="number"
                            min="1"
                            max="90"
                            className="settings-input"
                            value={form.estimated_delivery_max_days ?? 7}
                            onChange={(e) => handleChange('estimated_delivery_max_days', e.target.value)}
                        />
                    </FormField>
                </div>

                <FormField
                    label="Delivery Note"
                    htmlFor="estimated_delivery_note"
                    error={errors.estimated_delivery_note}
                >
                    <input
                        id="estimated_delivery_note"
                        type="text"
                        maxLength={220}
                        className="settings-input"
                        value={form.estimated_delivery_note || ''}
                        onChange={(e) => handleChange('estimated_delivery_note', e.target.value)}
                    />
                </FormField>
            </div>

            <SettingsActionBar
                dirty={dirty}
                saving={saving}
                onSave={handleSave}
                onReset={() => {
                    setForm({ ...initialData });
                    setErrors({});
                }}
            />
        </div>
    );
}

export default ShippingSettings;
