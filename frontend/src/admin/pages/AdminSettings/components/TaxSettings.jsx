import { useEffect, useState } from 'react';
import adminSettingsService from '../../../../api/adminSettingsService';
import {
    ConfirmDialog,
    FormField,
    InfoCallout,
    SectionHeader,
    SettingsActionBar,
    StatusBadge,
    ToggleSwitch,
    extractFieldErrors,
} from './SettingsUI';

function TaxSettings({ initialData, onSaved, onDirtyChange, notify }) {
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
            const updated = await adminSettingsService.updateSection('tax', {
                tax_enabled: Boolean(form.tax_enabled),
                tax_label: (form.tax_label || 'GST').trim(),
                tax_registration_number: (form.tax_registration_number || '').trim(),
                default_tax_rate: form.default_tax_rate,
                tax_inclusive: Boolean(form.tax_inclusive),
            });
            onSaved(updated);
            notify('success', 'Tax settings updated. Existing orders remain unchanged.');
        } catch (err) {
            const fieldErrs = extractFieldErrors(err);
            setErrors(fieldErrs);
            notify('error', fieldErrs._form || 'Unable to save tax settings.');
        } finally {
            setSaving(false);
            setConfirmOpen(false);
        }
    };

    const handleSaveClick = () => {
        const rate = Number(form.default_tax_rate);
        if (Number.isNaN(rate) || rate < 0 || rate > 100) {
            setErrors({ default_tax_rate: 'Tax rate must be between 0% and 100%.' });
            return;
        }
        if (
            form.tax_enabled !== initialData.tax_enabled ||
            Number(form.default_tax_rate) !== Number(initialData.default_tax_rate) ||
            form.tax_inclusive !== initialData.tax_inclusive
        ) {
            setConfirmOpen(true);
            return;
        }
        performSave();
    };

    return (
        <div className="settings-section">
            <SectionHeader
                title="Tax Settings"
                description="Configure tax calculation for future orders. Previously placed orders preserve their original tax snapshots."
                badge={
                    <StatusBadge variant={form.tax_enabled ? 'success' : 'neutral'}>
                        {form.tax_enabled ? `${form.tax_label || 'Tax'} ${form.default_tax_rate}%` : 'Tax Disabled'}
                    </StatusBadge>
                }
            />

            {errors._form && <InfoCallout variant="warning">{errors._form}</InfoCallout>}

            <InfoCallout>
                Changes to tax rates or inclusive/exclusive mode apply only to new checkouts and never retroactively alter historical orders or invoices.
            </InfoCallout>

            <div className="settings-card">
                <h3 className="settings-card-title">Tax Calculation</h3>
                <ToggleSwitch
                    id="tax_enabled"
                    checked={Boolean(form.tax_enabled)}
                    onChange={(v) => handleChange('tax_enabled', v)}
                    label="Enable Tax Calculation"
                    description="Enforced live at checkout preview and order placement."
                />
                <ToggleSwitch
                    id="tax_inclusive"
                    checked={Boolean(form.tax_inclusive)}
                    onChange={(v) => handleChange('tax_inclusive', v)}
                    label="Prices Are Tax-Inclusive"
                    description="When enabled, product prices already include tax and tax is extracted for display rather than added on top."
                />

                <div className="settings-grid-3" style={{ marginTop: 14 }}>
                    <FormField
                        label="Tax Label"
                        htmlFor="tax_label"
                        required
                        hint="e.g., GST, VAT, Sales Tax"
                        error={errors.tax_label}
                    >
                        <input
                            id="tax_label"
                            type="text"
                            maxLength={40}
                            className="settings-input"
                            value={form.tax_label || ''}
                            onChange={(e) => handleChange('tax_label', e.target.value)}
                        />
                    </FormField>
                    <FormField
                        label="Default Tax Rate (%)"
                        htmlFor="default_tax_rate"
                        hint="Valid range: 0.00 – 100.00"
                        error={errors.default_tax_rate}
                    >
                        <input
                            id="default_tax_rate"
                            type="number"
                            min="0"
                            max="100"
                            step="0.01"
                            className="settings-input"
                            value={form.default_tax_rate ?? '5.00'}
                            onChange={(e) => handleChange('default_tax_rate', e.target.value)}
                        />
                    </FormField>
                    <FormField
                        label="Tax Registration No."
                        htmlFor="tax_registration_number"
                        hint="e.g., GSTIN / VAT ID"
                        error={errors.tax_registration_number}
                    >
                        <input
                            id="tax_registration_number"
                            type="text"
                            maxLength={64}
                            className="settings-input settings-mono"
                            value={form.tax_registration_number || ''}
                            onChange={(e) => handleChange('tax_registration_number', e.target.value)}
                        />
                    </FormField>
                </div>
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
                title="Update Tax Configuration?"
                message="This change will immediately affect tax calculations for new customer checkouts. Existing orders will remain unchanged."
                confirmLabel="Apply Tax Changes"
                onConfirm={performSave}
                onCancel={() => setConfirmOpen(false)}
            />
        </div>
    );
}

export default TaxSettings;
