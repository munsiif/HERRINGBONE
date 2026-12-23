import { useEffect, useState } from 'react';
import { ShieldCheck, AlertCircle } from 'lucide-react';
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

function PaymentSettings({ initialData, onSaved, onDirtyChange, notify }) {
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
            const updated = await adminSettingsService.updateSection('payments', {
                cod_enabled: Boolean(form.cod_enabled),
                online_payment_enabled: Boolean(form.online_payment_enabled),
                payment_currency: (form.payment_currency || 'INR').toUpperCase(),
                cod_min_order_amount: form.cod_min_order_amount,
                cod_max_order_amount: form.cod_max_order_amount,
                payment_instructions: form.payment_instructions || '',
            });
            onSaved(updated);
            notify('success', 'Payment preferences updated successfully.');
        } catch (err) {
            const fieldErrs = extractFieldErrors(err);
            setErrors(fieldErrs);
            notify('error', fieldErrs._form || 'Unable to save payment settings.');
        } finally {
            setSaving(false);
            setConfirmOpen(false);
        }
    };

    const handleSaveClick = () => {
        if (!form.cod_enabled && !form.online_payment_enabled) {
            setErrors({ _form: 'At least one payment method must remain enabled.' });
            return;
        }
        const disablingMethod =
            (initialData.cod_enabled && !form.cod_enabled) ||
            (initialData.online_payment_enabled && !form.online_payment_enabled);
        if (disablingMethod) {
            setConfirmOpen(true);
            return;
        }
        performSave();
    };

    return (
        <div className="settings-section">
            <SectionHeader
                title="Payment Settings"
                description="Manage accepted payment methods and review gateway connectivity. Live credentials are stored strictly in server environment variables."
            />

            {errors._form && <InfoCallout variant="warning">{errors._form}</InfoCallout>}

            <div className="settings-card">
                <h3 className="settings-card-title">Gateway Status (Read-Only)</h3>
                <div className="settings-info-grid">
                    <div className="settings-info-tile">
                        <span className="settings-info-label">Razorpay Gateway</span>
                        <div className="settings-info-value-row">
                            {form.razorpay_configured ? (
                                <ShieldCheck size={16} className="text-success" />
                            ) : (
                                <AlertCircle size={16} className="text-warning" />
                            )}
                            <StatusBadge variant={form.razorpay_configured ? 'success' : 'warning'}>
                                {form.razorpay_configured ? 'Configured' : 'Not Configured'}
                            </StatusBadge>
                        </div>
                    </div>
                    <div className="settings-info-tile">
                        <span className="settings-info-label">Mode</span>
                        <strong className="settings-info-value">
                            {form.razorpay_mode === 'live'
                                ? 'Live Mode'
                                : form.razorpay_mode === 'test'
                                ? 'Test Mode'
                                : 'Unconfigured'}
                        </strong>
                    </div>
                    <div className="settings-info-tile">
                        <span className="settings-info-label">Masked Key ID</span>
                        <strong className="settings-info-value settings-mono">
                            {form.razorpay_key_id_masked || 'Not set'}
                        </strong>
                    </div>
                </div>
                <InfoCallout>
                    For security, Razorpay API secrets are never stored in the database or sent to the browser.
                    Update <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> in your backend environment file.
                </InfoCallout>
            </div>

            <div className="settings-card">
                <h3 className="settings-card-title">Payment Methods</h3>
                <ToggleSwitch
                    id="cod_enabled"
                    checked={Boolean(form.cod_enabled)}
                    onChange={(v) => handleChange('cod_enabled', v)}
                    label="Cash on Delivery (COD)"
                    description="Enforced live at checkout. Disabling prevents customers from selecting COD."
                />
                <ToggleSwitch
                    id="online_payment_enabled"
                    checked={Boolean(form.online_payment_enabled)}
                    onChange={(v) => handleChange('online_payment_enabled', v)}
                    label="Online Payment (Razorpay)"
                    description="Enforced live at checkout. Requires valid server-side Razorpay credentials to process transactions."
                />

                <div className="settings-grid-3" style={{ marginTop: 14 }}>
                    <FormField label="Payment Currency" htmlFor="payment_currency" error={errors.payment_currency}>
                        <select
                            id="payment_currency"
                            className="settings-select"
                            value={form.payment_currency || 'INR'}
                            onChange={(e) => handleChange('payment_currency', e.target.value)}
                        >
                            <option value="INR">INR</option>
                            <option value="USD">USD</option>
                            <option value="GBP">GBP</option>
                            <option value="EUR">EUR</option>
                        </select>
                    </FormField>
                    <FormField
                        label="COD Min Order (₹)"
                        htmlFor="cod_min_order_amount"
                        error={errors.cod_min_order_amount}
                    >
                        <input
                            id="cod_min_order_amount"
                            type="number"
                            min="0"
                            step="0.01"
                            className="settings-input"
                            value={form.cod_min_order_amount ?? '0.00'}
                            onChange={(e) => handleChange('cod_min_order_amount', e.target.value)}
                        />
                    </FormField>
                    <FormField
                        label="COD Max Order (₹)"
                        htmlFor="cod_max_order_amount"
                        hint="0 = no upper limit."
                        error={errors.cod_max_order_amount}
                    >
                        <input
                            id="cod_max_order_amount"
                            type="number"
                            min="0"
                            step="0.01"
                            className="settings-input"
                            value={form.cod_max_order_amount ?? '0.00'}
                            onChange={(e) => handleChange('cod_max_order_amount', e.target.value)}
                        />
                    </FormField>
                </div>

                <FormField
                    label="Checkout Payment Instructions"
                    htmlFor="payment_instructions"
                    hint="Optional note displayed alongside payment options."
                    error={errors.payment_instructions}
                >
                    <textarea
                        id="payment_instructions"
                        className="settings-textarea"
                        rows={2}
                        value={form.payment_instructions || ''}
                        onChange={(e) => handleChange('payment_instructions', e.target.value)}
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
                title="Disable Payment Method?"
                message="You are disabling an active payment method. This takes effect immediately at customer checkout."
                confirmLabel="Save Changes"
                danger
                onConfirm={performSave}
                onCancel={() => setConfirmOpen(false)}
            />
        </div>
    );
}

export default PaymentSettings;
