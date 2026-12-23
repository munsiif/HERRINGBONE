import { useRef } from 'react';
import { Upload, Trash2, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export function SectionHeader({ title, description, badge }) {
    return (
        <div className="settings-section-header">
            <div>
                <div className="settings-section-title-row">
                    <h2>{title}</h2>
                    {badge}
                </div>
                {description && <p className="settings-section-desc">{description}</p>}
            </div>
        </div>
    );
}

export function StatusBadge({ variant = 'neutral', children }) {
    return <span className={`settings-badge settings-badge--${variant}`}>{children}</span>;
}

export function FormField({ label, htmlFor, required, hint, error, children }) {
    return (
        <div className={`settings-field ${error ? 'has-error' : ''}`}>
            {label && (
                <label htmlFor={htmlFor} className="settings-label">
                    {label}
                    {required && <span className="settings-required">*</span>}
                </label>
            )}
            {children}
            {error && <span className="settings-field-error">{Array.isArray(error) ? error.join(' ') : error}</span>}
            {!error && hint && <span className="settings-field-hint">{hint}</span>}
        </div>
    );
}

export function ToggleSwitch({ id, checked, onChange, label, description, disabled = false }) {
    return (
        <div className={`settings-toggle-row ${disabled ? 'is-disabled' : ''}`}>
            <div className="settings-toggle-copy">
                <label htmlFor={id} className="settings-toggle-label">
                    {label}
                </label>
                {description && <p className="settings-toggle-desc">{description}</p>}
            </div>
            <button
                type="button"
                id={id}
                role="switch"
                aria-checked={checked}
                aria-label={label}
                disabled={disabled}
                onClick={() => !disabled && onChange(!checked)}
                className={`settings-switch ${checked ? 'is-on' : ''}`}
            >
                <span className="settings-switch-thumb" />
            </button>
        </div>
    );
}

export function SettingsActionBar({ dirty, saving, onSave, onReset, saveLabel = 'Save Changes' }) {
    return (
        <div className="settings-action-bar">
            <div className="settings-action-status">
                {dirty ? (
                    <span className="settings-unsaved-dot">
                        <span className="dot" /> Unsaved changes
                    </span>
                ) : (
                    <span className="settings-saved-text">
                        <CheckCircle2 size={14} /> All changes saved
                    </span>
                )}
            </div>
            <div className="settings-action-buttons">
                <button
                    type="button"
                    className="settings-btn settings-btn--secondary"
                    onClick={onReset}
                    disabled={!dirty || saving}
                >
                    Cancel
                </button>
                <button
                    type="button"
                    className="settings-btn settings-btn--primary"
                    onClick={onSave}
                    disabled={!dirty || saving}
                >
                    {saving ? 'Saving...' : saveLabel}
                </button>
            </div>
        </div>
    );
}

export function InfoCallout({ variant = 'info', children }) {
    const Icon = variant === 'warning' ? AlertTriangle : Info;
    return (
        <div className={`settings-callout settings-callout--${variant}`}>
            <Icon size={15} className="settings-callout-icon" />
            <div>{children}</div>
        </div>
    );
}

export function ImageUploadField({
    label,
    hint,
    previewUrl,
    onSelectFile,
    onRemove,
    error,
    accept = 'image/png,image/jpeg,image/webp,image/svg+xml',
    compact = false,
}) {
    const inputRef = useRef(null);

    const handleFileChange = (e) => {
        const file = e.target.files?.[0];
        if (file) {
            onSelectFile(file);
        }
        e.target.value = '';
    };

    return (
        <div className={`settings-upload-field ${compact ? 'is-compact' : ''}`}>
            <span className="settings-label">{label}</span>
            <div className="settings-upload-row">
                <div className={`settings-upload-preview ${compact ? 'is-compact' : ''}`}>
                    {previewUrl ? (
                        <img src={previewUrl} alt={label} />
                    ) : (
                        <span className="settings-upload-placeholder">No image</span>
                    )}
                </div>
                <div className="settings-upload-controls">
                    <div className="settings-upload-btns">
                        <button
                            type="button"
                            className="settings-btn settings-btn--secondary settings-btn--sm"
                            onClick={() => inputRef.current?.click()}
                        >
                            <Upload size={13} /> {previewUrl ? 'Replace' : 'Upload'}
                        </button>
                        {previewUrl && onRemove && (
                            <button
                                type="button"
                                className="settings-btn settings-btn--ghost-danger settings-btn--sm"
                                onClick={onRemove}
                            >
                                <Trash2 size={13} /> Remove
                            </button>
                        )}
                    </div>
                    <input
                        ref={inputRef}
                        type="file"
                        accept={accept}
                        onChange={handleFileChange}
                        className="settings-hidden-input"
                    />
                    {error ? (
                        <span className="settings-field-error">{Array.isArray(error) ? error.join(' ') : error}</span>
                    ) : (
                        hint && <span className="settings-field-hint">{hint}</span>
                    )}
                </div>
            </div>
        </div>
    );
}

export function ConfirmDialog({
    open,
    title,
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    danger = false,
    onConfirm,
    onCancel,
}) {
    if (!open) return null;
    return (
        <div className="settings-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title">
            <div className="settings-modal">
                <div className="settings-modal-header">
                    <h3 id="confirm-modal-title">{title}</h3>
                    <button type="button" className="settings-modal-close" onClick={onCancel} aria-label="Close dialog">
                        <X size={18} />
                    </button>
                </div>
                <p className="settings-modal-body">{message}</p>
                <div className="settings-modal-actions">
                    <button type="button" className="settings-btn settings-btn--secondary" onClick={onCancel}>
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        className={`settings-btn ${danger ? 'settings-btn--danger' : 'settings-btn--primary'}`}
                        onClick={onConfirm}
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}

export function extractFieldErrors(err) {
    const data = err?.response?.data;
    if (!data || typeof data !== 'object') {
        return { _form: err?.message || 'Unable to save settings. Please try again.' };
    }
    if (data.detail) return { _form: String(data.detail) };
    if (data.error) return { _form: String(data.error) };
    if (data.non_field_errors) {
        return {
            ...data,
            _form: Array.isArray(data.non_field_errors)
                ? data.non_field_errors.join(' ')
                : String(data.non_field_errors),
        };
    }
    return data;
}
