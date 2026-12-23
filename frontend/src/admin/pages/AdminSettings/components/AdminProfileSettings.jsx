import { useEffect, useState } from 'react';
import { KeyRound } from 'lucide-react';
import adminSettingsService from '../../../../api/adminSettingsService';
import {
    FormField,
    ImageUploadField,
    InfoCallout,
    SectionHeader,
    SettingsActionBar,
    StatusBadge,
    extractFieldErrors,
} from './SettingsUI';

function getPasswordStrength(pw) {
    if (!pw) return { score: 0, label: '', variant: 'neutral' };
    let score = 0;
    if (pw.length >= 8) score += 1;
    if (pw.length >= 12) score += 1;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
    if (/\d/.test(pw)) score += 1;
    if (/[^A-Za-z0-9]/.test(pw)) score += 1;

    if (score <= 2) return { score: 1, label: 'Weak', variant: 'danger' };
    if (score === 3) return { score: 2, label: 'Fair', variant: 'warning' };
    if (score === 4) return { score: 3, label: 'Strong', variant: 'success' };
    return { score: 4, label: 'Very Strong', variant: 'success' };
}

function AdminProfileSettings({ initialData, onSaved, onDirtyChange, notify }) {
    const [form, setForm] = useState(() => ({
        first_name: initialData?.first_name || '',
        last_name: initialData?.last_name || '',
        phone: initialData?.phone || '',
    }));
    const [imageFile, setImageFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState(initialData?.profile_image_url || null);
    const [removeImage, setRemoveImage] = useState(false);
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileErrors, setProfileErrors] = useState({});

    const [pwForm, setPwForm] = useState({
        current_password: '',
        new_password: '',
        confirm_password: '',
    });
    const [savingPw, setSavingPw] = useState(false);
    const [pwErrors, setPwErrors] = useState({});

    useEffect(() => {
        setForm({
            first_name: initialData?.first_name || '',
            last_name: initialData?.last_name || '',
            phone: initialData?.phone || '',
        });
        setImageFile(null);
        setPreviewUrl(initialData?.profile_image_url || null);
        setRemoveImage(false);
        setProfileErrors({});
    }, [initialData]);

    const dirty =
        form.first_name !== (initialData?.first_name || '') ||
        form.last_name !== (initialData?.last_name || '') ||
        form.phone !== (initialData?.phone || '') ||
        Boolean(imageFile) ||
        removeImage;

    useEffect(() => {
        onDirtyChange(dirty);
    }, [dirty, onDirtyChange]);

    const handleSelectImage = (file) => {
        if (file.size > 2 * 1024 * 1024) {
            setProfileErrors((prev) => ({ ...prev, profile_image: 'Profile image must not exceed 2 MB.' }));
            return;
        }
        setImageFile(file);
        setRemoveImage(false);
        setPreviewUrl(URL.createObjectURL(file));
        setProfileErrors((prev) => ({ ...prev, profile_image: undefined }));
    };

    const handleSaveProfile = async () => {
        setSavingProfile(true);
        setProfileErrors({});
        try {
            const fd = new FormData();
            fd.append('first_name', form.first_name.trim());
            fd.append('last_name', form.last_name.trim());
            fd.append('phone', form.phone.trim());
            if (imageFile) fd.append('profile_image', imageFile);
            if (removeImage) fd.append('remove_image', 'true');

            const updated = await adminSettingsService.updateAdminProfile(fd, true);
            onSaved(updated);
            notify('success', 'Admin profile updated successfully.');
        } catch (err) {
            const fieldErrs = extractFieldErrors(err);
            setProfileErrors(fieldErrs);
            notify('error', fieldErrs._form || 'Unable to update admin profile.');
        } finally {
            setSavingProfile(false);
        }
    };

    const handlePasswordSubmit = async (e) => {
        e.preventDefault();
        const localErrors = {};
        if (!pwForm.current_password) localErrors.current_password = 'Current password is required.';
        if (!pwForm.new_password || pwForm.new_password.length < 8) {
            localErrors.new_password = 'New password must be at least 8 characters.';
        }
        if (pwForm.new_password !== pwForm.confirm_password) {
            localErrors.confirm_password = 'New passwords do not match.';
        }
        if (Object.keys(localErrors).length > 0) {
            setPwErrors(localErrors);
            return;
        }

        setSavingPw(true);
        setPwErrors({});
        try {
            await adminSettingsService.changeAdminPassword(pwForm);
            setPwForm({ current_password: '', new_password: '', confirm_password: '' });
            notify('success', 'Password changed successfully.');
        } catch (err) {
            const fieldErrs = extractFieldErrors(err);
            setPwErrors(fieldErrs);
            notify('error', fieldErrs._form || 'Unable to update password.');
        } finally {
            setSavingPw(false);
        }
    };

    const strength = getPasswordStrength(pwForm.new_password);

    return (
        <div className="settings-section">
            <SectionHeader
                title="Admin Profile"
                description="Update your personal administrator details, portrait, and account password."
                badge={<StatusBadge variant="neutral">{initialData?.role || 'Administrator'}</StatusBadge>}
            />

            {profileErrors._form && <InfoCallout variant="warning">{profileErrors._form}</InfoCallout>}

            <div className="settings-card">
                <h3 className="settings-card-title">Personal Information</h3>

                <ImageUploadField
                    label="Profile Image"
                    hint="PNG, JPG, or WebP. Max 2 MB."
                    previewUrl={previewUrl}
                    onSelectFile={handleSelectImage}
                    onRemove={() => {
                        setImageFile(null);
                        setPreviewUrl(null);
                        setRemoveImage(true);
                    }}
                    accept="image/png,image/jpeg,image/webp"
                    error={profileErrors.profile_image}
                    compact
                />

                <div className="settings-grid-2" style={{ marginTop: 18 }}>
                    <FormField label="First Name" htmlFor="admin_first_name" error={profileErrors.first_name}>
                        <input
                            id="admin_first_name"
                            type="text"
                            className="settings-input"
                            value={form.first_name}
                            onChange={(e) => setForm((p) => ({ ...p, first_name: e.target.value }))}
                        />
                    </FormField>
                    <FormField label="Last Name" htmlFor="admin_last_name" error={profileErrors.last_name}>
                        <input
                            id="admin_last_name"
                            type="text"
                            className="settings-input"
                            value={form.last_name}
                            onChange={(e) => setForm((p) => ({ ...p, last_name: e.target.value }))}
                        />
                    </FormField>
                </div>

                <div className="settings-grid-2">
                    <FormField
                        label="Email Address"
                        htmlFor="admin_email"
                        hint="Account email is managed via backend admin authentication."
                    >
                        <input
                            id="admin_email"
                            type="email"
                            className="settings-input is-readonly"
                            value={initialData?.email || ''}
                            readOnly
                            disabled
                        />
                    </FormField>
                    <FormField label="Contact Number" htmlFor="admin_phone" error={profileErrors.phone}>
                        <input
                            id="admin_phone"
                            type="text"
                            className="settings-input"
                            placeholder="+91 98765 43210"
                            value={form.phone}
                            onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                        />
                    </FormField>
                </div>

                <SettingsActionBar
                    dirty={dirty}
                    saving={savingProfile}
                    onSave={handleSaveProfile}
                    onReset={() => {
                        setForm({
                            first_name: initialData?.first_name || '',
                            last_name: initialData?.last_name || '',
                            phone: initialData?.phone || '',
                        });
                        setImageFile(null);
                        setPreviewUrl(initialData?.profile_image_url || null);
                        setRemoveImage(false);
                        setProfileErrors({});
                    }}
                    saveLabel="Update Profile"
                />
            </div>

            <form className="settings-card" onSubmit={handlePasswordSubmit}>
                <h3 className="settings-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <KeyRound size={15} /> Change Password
                </h3>
                {pwErrors._form && <InfoCallout variant="warning">{pwErrors._form}</InfoCallout>}

                <div className="settings-grid-2">
                    <FormField
                        label="Current Password"
                        htmlFor="current_password"
                        required
                        error={pwErrors.current_password}
                    >
                        <input
                            id="current_password"
                            type="password"
                            autoComplete="current-password"
                            className="settings-input"
                            value={pwForm.current_password}
                            onChange={(e) => {
                                setPwForm((p) => ({ ...p, current_password: e.target.value }));
                                setPwErrors((p) => ({ ...p, current_password: undefined, _form: undefined }));
                            }}
                        />
                    </FormField>
                </div>

                <div className="settings-grid-2">
                    <FormField label="New Password" htmlFor="new_password" required error={pwErrors.new_password}>
                        <input
                            id="new_password"
                            type="password"
                            autoComplete="new-password"
                            className="settings-input"
                            value={pwForm.new_password}
                            onChange={(e) => {
                                setPwForm((p) => ({ ...p, new_password: e.target.value }));
                                setPwErrors((p) => ({ ...p, new_password: undefined, _form: undefined }));
                            }}
                        />
                        {pwForm.new_password && (
                            <div className="settings-pw-strength">
                                <div className="settings-pw-bars">
                                    {[1, 2, 3, 4].map((i) => (
                                        <span
                                            key={i}
                                            className={`bar ${i <= strength.score ? `bar--${strength.variant}` : ''}`}
                                        />
                                    ))}
                                </div>
                                <span className={`label label--${strength.variant}`}>{strength.label}</span>
                            </div>
                        )}
                    </FormField>
                    <FormField
                        label="Confirm New Password"
                        htmlFor="confirm_password"
                        required
                        error={pwErrors.confirm_password}
                    >
                        <input
                            id="confirm_password"
                            type="password"
                            autoComplete="new-password"
                            className="settings-input"
                            value={pwForm.confirm_password}
                            onChange={(e) => {
                                setPwForm((p) => ({ ...p, confirm_password: e.target.value }));
                                setPwErrors((p) => ({ ...p, confirm_password: undefined, _form: undefined }));
                            }}
                        />
                    </FormField>
                </div>

                <div className="settings-inline-actions">
                    <button type="submit" className="settings-btn settings-btn--primary" disabled={savingPw}>
                        {savingPw ? 'Updating Password...' : 'Change Password'}
                    </button>
                </div>
            </form>
        </div>
    );
}

export default AdminProfileSettings;
