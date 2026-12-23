import { useEffect, useState } from 'react';
import adminSettingsService from '../../../../api/adminSettingsService';
import {
    FormField,
    InfoCallout,
    SectionHeader,
    SettingsActionBar,
    ToggleSwitch,
    extractFieldErrors,
} from './SettingsUI';

function OrderSettings({ initialData, onSaved, onDirtyChange, notify }) {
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
        setSaving(true);
        setErrors({});
        try {
            const updated = await adminSettingsService.updateSection('orders', {
                order_id_prefix: (form.order_id_prefix || 'HB').trim().toUpperCase(),
                default_order_status: form.default_order_status || 'placed',
                allow_order_cancellation: Boolean(form.allow_order_cancellation),
                allow_returns: Boolean(form.allow_returns),
                return_window_days: Number(form.return_window_days),
                min_order_amount: form.min_order_amount,
                free_shipping_threshold: form.free_shipping_threshold,
                auto_confirm_cod_orders: Boolean(form.auto_confirm_cod_orders),
                require_order_confirmation_note: Boolean(form.require_order_confirmation_note),
            });
            onSaved(updated);
            notify('success', 'Order settings updated. Free shipping threshold stays synced with Shipping.');
        } catch (err) {
            const fieldErrs = extractFieldErrors(err);
            setErrors(fieldErrs);
            notify('error', fieldErrs._form || 'Unable to save order settings.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="settings-section">
            <SectionHeader
                title="Order Settings"
                description="Configure order numbering, default lifecycle status, cancellations, and return policies."
            />

            {errors._form && <InfoCallout variant="warning">{errors._form}</InfoCallout>}

            <div className="settings-card">
                <h3 className="settings-card-title">Order Identification &amp; Defaults</h3>
                <div className="settings-grid-2">
                    <FormField
                        label="Order ID Prefix"
                        htmlFor="order_id_prefix"
                        hint="Uppercase letters/digits (e.g., HB → HB-2026-00001)."
                        error={errors.order_id_prefix}
                    >
                        <input
                            id="order_id_prefix"
                            type="text"
                            maxLength={10}
                            className="settings-input"
                            value={form.order_id_prefix || ''}
                            onChange={(e) => handleChange('order_id_prefix', e.target.value.toUpperCase())}
                        />
                    </FormField>
                    <FormField
                        label="Default Order Status"
                        htmlFor="default_order_status"
                        error={errors.default_order_status}
                    >
                        <select
                            id="default_order_status"
                            className="settings-select"
                            value={form.default_order_status || 'placed'}
                            onChange={(e) => handleChange('default_order_status', e.target.value)}
                        >
                            <option value="pending_payment">Pending Payment</option>
                            <option value="placed">Pending</option>
                            <option value="confirmed">Confirmed</option>
                        </select>
                    </FormField>
                </div>

                <div className="settings-grid-2">
                    <FormField
                        label="Minimum Order Amount (₹)"
                        htmlFor="min_order_amount"
                        hint="Set to 0 for no minimum."
                        error={errors.min_order_amount}
                    >
                        <input
                            id="min_order_amount"
                            type="number"
                            min="0"
                            step="0.01"
                            className="settings-input"
                            value={form.min_order_amount ?? '0.00'}
                            onChange={(e) => handleChange('min_order_amount', e.target.value)}
                        />
                    </FormField>
                    <FormField
                        label="Free Shipping Threshold (₹)"
                        htmlFor="order_free_shipping_threshold"
                        hint="Automatically synced with Shipping Settings."
                        error={errors.free_shipping_threshold}
                    >
                        <input
                            id="order_free_shipping_threshold"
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
                <h3 className="settings-card-title">Cancellations &amp; Returns</h3>
                <ToggleSwitch
                    id="allow_order_cancellation"
                    checked={Boolean(form.allow_order_cancellation)}
                    onChange={(v) => handleChange('allow_order_cancellation', v)}
                    label="Allow Customer Order Cancellation"
                    description="Permits cancellation before shipment in accordance with the order transition policy."
                />
                <ToggleSwitch
                    id="allow_returns"
                    checked={Boolean(form.allow_returns)}
                    onChange={(v) => handleChange('allow_returns', v)}
                    label="Allow Return Requests"
                    description="Enables return requests on delivered orders within the configured return window."
                />
                <div className="settings-grid-2" style={{ marginTop: 14 }}>
                    <FormField
                        label="Return Request Deadline (Days)"
                        htmlFor="return_window_days"
                        hint="Days after delivery during which returns may be requested (0–90)."
                        error={errors.return_window_days}
                    >
                        <input
                            id="return_window_days"
                            type="number"
                            min="0"
                            max="90"
                            className="settings-input"
                            value={form.return_window_days ?? 7}
                            onChange={(e) => handleChange('return_window_days', e.target.value)}
                        />
                    </FormField>
                </div>
            </div>

            <div className="settings-card">
                <h3 className="settings-card-title">Confirmation Workflow</h3>
                <ToggleSwitch
                    id="auto_confirm_cod_orders"
                    checked={Boolean(form.auto_confirm_cod_orders)}
                    onChange={(v) => handleChange('auto_confirm_cod_orders', v)}
                    label="Auto-Confirm COD Orders"
                    description="Automatically treat newly placed Cash on Delivery orders as confirmed for fulfillment."
                />
                <ToggleSwitch
                    id="require_order_confirmation_note"
                    checked={Boolean(form.require_order_confirmation_note)}
                    onChange={(v) => handleChange('require_order_confirmation_note', v)}
                    label="Require Note on Manual Status Changes"
                    description="Prompts administrators to record a note when updating order status."
                />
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

export default OrderSettings;
