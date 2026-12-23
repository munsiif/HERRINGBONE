import { useEffect, useState } from 'react';
import { MailCheck, MailWarning } from 'lucide-react';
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

function NotificationSettings({ initialData, onSaved, onDirtyChange, notify }) {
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
            const updated = await adminSettingsService.updateSection('notifications', {
                notification_email: (form.notification_email || '').trim(),
                order_confirmation_email: Boolean(form.order_confirmation_email),
                order_status_update_email: Boolean(form.order_status_update_email),
                customer_registration_email: Boolean(form.customer_registration_email),
                low_stock_alerts: Boolean(form.low_stock_alerts),
                low_stock_threshold_default: Number(form.low_stock_threshold_default),
                new_order_alerts: Boolean(form.new_order_alerts),
                return_request_alerts: Boolean(form.return_request_alerts),
            });
            onSaved(updated);
            notify('success', 'Email and notification preferences updated.');
        } catch (err) {
            const fieldErrs = extractFieldErrors(err);
            setErrors(fieldErrs);
            notify('error', fieldErrs._form || 'Unable to save notification settings.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="settings-section">
            <SectionHeader
                title="Email & Notifications"
                description="Manage customer email triggers, internal admin alert preferences, and view SMTP transport status."
            />

            {errors._form && <InfoCallout variant="warning">{errors._form}</InfoCallout>}

            <div className="settings-card">
                <h3 className="settings-card-title">Email Transport Status (Read-Only)</h3>
                <div className="settings-info-grid">
                    <div className="settings-info-tile">
                        <span className="settings-info-label">Backend Mode</span>
                        <div className="settings-info-value-row">
                            {form.smtp_configured ? (
                                <MailCheck size={16} className="text-success" />
                            ) : (
                                <MailWarning size={16} className="text-warning" />
                            )}
                            <StatusBadge variant={form.smtp_configured ? 'success' : 'warning'}>
                                {form.email_backend_type || 'Console'}
                            </StatusBadge>
                        </div>
                    </div>
                    <div className="settings-info-tile">
                        <span className="settings-info-label">Sender Address</span>
                        <strong className="settings-info-value settings-mono">
                            {form.from_email || 'noreply@herringbone.com'}
                        </strong>
                    </div>
                    <div className="settings-info-tile">
                        <span className="settings-info-label">SMTP Account</span>
                        <strong className="settings-info-value settings-mono">
                            {form.smtp_user_masked || 'Not configured'}
                        </strong>
                    </div>
                </div>
                <InfoCallout>
                    Email credentials (<code>EMAIL_HOST_USER</code> and <code>EMAIL_HOST_PASSWORD</code>) are read strictly from server environment variables and are never exposed here.
                </InfoCallout>
            </div>

            <div className="settings-card">
                <h3 className="settings-card-title">Admin Recipient &amp; Customer Emails</h3>
                <FormField
                    label="Store Notification Email"
                    htmlFor="notification_email"
                    hint="Recipient address for internal order, low-stock, and return alerts."
                    error={errors.notification_email}
                >
                    <input
                        id="notification_email"
                        type="email"
                        className="settings-input"
                        placeholder="operations@herringbone.com"
                        value={form.notification_email || ''}
                        onChange={(e) => handleChange('notification_email', e.target.value)}
                    />
                </FormField>

                <ToggleSwitch
                    id="order_confirmation_email"
                    checked={Boolean(form.order_confirmation_email)}
                    onChange={(v) => handleChange('order_confirmation_email', v)}
                    label="Order Confirmation Emails"
                    description="Send confirmation emails to customers when an order is placed."
                />
                <ToggleSwitch
                    id="order_status_update_email"
                    checked={Boolean(form.order_status_update_email)}
                    onChange={(v) => handleChange('order_status_update_email', v)}
                    label="Order Status Update Notifications"
                    description="Notify customers when orders are shipped, out for delivery, or delivered."
                />
                <ToggleSwitch
                    id="customer_registration_email"
                    checked={Boolean(form.customer_registration_email)}
                    onChange={(v) => handleChange('customer_registration_email', v)}
                    label="Customer Registration Notifications"
                    description="Uses the existing OTP email verification infrastructure for new sign-ups."
                />
            </div>

            <div className="settings-card">
                <h3 className="settings-card-title">Admin Alert Preferences</h3>
                <ToggleSwitch
                    id="new_order_alerts"
                    checked={Boolean(form.new_order_alerts)}
                    onChange={(v) => handleChange('new_order_alerts', v)}
                    label="New Order Alerts"
                    description="Receive an alert when a new order is successfully placed."
                />
                <ToggleSwitch
                    id="return_request_alerts"
                    checked={Boolean(form.return_request_alerts)}
                    onChange={(v) => handleChange('return_request_alerts', v)}
                    label="Return Request Notifications"
                    description="Receive an alert whenever a customer submits a return request."
                />
                <ToggleSwitch
                    id="low_stock_alerts"
                    checked={Boolean(form.low_stock_alerts)}
                    onChange={(v) => handleChange('low_stock_alerts', v)}
                    label="Low-Stock Alerts"
                    description="Flag inventory alerts when variant stock drops to or below the threshold."
                />
                <div className="settings-grid-2" style={{ marginTop: 14 }}>
                    <FormField
                        label="Default Low-Stock Threshold"
                        htmlFor="low_stock_threshold_default"
                        error={errors.low_stock_threshold_default}
                    >
                        <input
                            id="low_stock_threshold_default"
                            type="number"
                            min="1"
                            max="500"
                            className="settings-input"
                            value={form.low_stock_threshold_default ?? 5}
                            onChange={(e) => handleChange('low_stock_threshold_default', e.target.value)}
                        />
                    </FormField>
                </div>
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

export default NotificationSettings;
