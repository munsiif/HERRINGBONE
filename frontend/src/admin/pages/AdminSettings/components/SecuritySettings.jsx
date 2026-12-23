import { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import adminSettingsService from '../../../../api/adminSettingsService';
import { InfoCallout, SectionHeader, StatusBadge } from './SettingsUI';

function formatDateTime(val) {
    if (!val) return 'Never';
    try {
        return new Date(val).toLocaleString('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short',
        });
    } catch {
        return String(val);
    }
}

function SecuritySettings() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const fetchSecurity = async () => {
        setLoading(true);
        setError('');
        try {
            const res = await adminSettingsService.getSecurityInfo();
            setData(res);
        } catch (err) {
            setError(err?.response?.data?.detail || 'Unable to load security overview.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSecurity();
    }, []);

    if (loading) {
        return <div className="settings-loading-card">Loading security configuration…</div>;
    }

    if (error) {
        return (
            <div className="settings-section">
                <SectionHeader title="Security Settings" />
                <InfoCallout variant="warning">{error}</InfoCallout>
            </div>
        );
    }

    return (
        <div className="settings-section">
            <SectionHeader
                title="Security Settings"
                description="Verified security policies enforced by the Django REST Framework backend and recent administrative audit events."
                badge={
                    <button
                        type="button"
                        className="settings-btn settings-btn--secondary settings-btn--sm"
                        onClick={fetchSecurity}
                    >
                        <RefreshCw size={13} /> Refresh
                    </button>
                }
            />

            <div className="settings-card">
                <h3 className="settings-card-title">Authentication &amp; Token Policy</h3>
                <div className="settings-info-grid">
                    <div className="settings-info-tile">
                        <span className="settings-info-label">Authentication</span>
                        <strong className="settings-info-value">{data.authentication_type}</strong>
                    </div>
                    <div className="settings-info-tile">
                        <span className="settings-info-label">Access Token Lifetime</span>
                        <strong className="settings-info-value">{data.access_token_lifetime_minutes} min</strong>
                    </div>
                    <div className="settings-info-tile">
                        <span className="settings-info-label">Refresh Token Lifetime</span>
                        <strong className="settings-info-value">{data.refresh_token_lifetime_hours} hrs</strong>
                    </div>
                    <div className="settings-info-tile">
                        <span className="settings-info-label">CSRF Middleware</span>
                        <StatusBadge variant={data.csrf_middleware_enabled ? 'success' : 'warning'}>
                            {data.csrf_middleware_enabled ? 'Enabled' : 'Disabled'}
                        </StatusBadge>
                    </div>
                    <div className="settings-info-tile">
                        <span className="settings-info-label">Admin 2FA</span>
                        <StatusBadge variant={data.two_factor_auth_supported ? 'success' : 'neutral'}>
                            {data.two_factor_auth_supported ? 'Active' : 'Not Implemented'}
                        </StatusBadge>
                    </div>
                    <div className="settings-info-tile">
                        <span className="settings-info-label">Environment Debug</span>
                        <StatusBadge variant={data.debug_mode ? 'warning' : 'success'}>
                            {data.debug_mode ? 'Debug On (Dev)' : 'Debug Off (Prod)'}
                        </StatusBadge>
                    </div>
                </div>
                <InfoCallout>{data.two_factor_note}</InfoCallout>
            </div>

            <div className="settings-card">
                <h3 className="settings-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <ShieldCheck size={15} /> Active Password Validators
                </h3>
                <div className="settings-chip-list">
                    {(data.password_validators || []).map((v) => (
                        <span key={v} className="settings-chip">
                            {v}
                        </span>
                    ))}
                </div>
            </div>

            <div className="settings-card">
                <h3 className="settings-card-title">API Rate Limiting (Throttling)</h3>
                <div className="settings-kv-list">
                    {Object.entries(data.throttle_rates || {}).map(([scope, rate]) => (
                        <div key={scope} className="settings-kv-row">
                            <span className="settings-kv-key">{scope}</span>
                            <span className="settings-kv-val settings-mono">{rate}</span>
                        </div>
                    ))}
                </div>
            </div>

            <div className="settings-card">
                <h3 className="settings-card-title">Your Admin Account</h3>
                <div className="settings-kv-list">
                    <div className="settings-kv-row">
                        <span className="settings-kv-key">Email</span>
                        <span className="settings-kv-val">{data.admin_account?.email}</span>
                    </div>
                    <div className="settings-kv-row">
                        <span className="settings-kv-key">Privilege</span>
                        <span className="settings-kv-val">
                            {data.admin_account?.is_superuser ? 'Superuser' : 'Staff Admin'}
                        </span>
                    </div>
                    <div className="settings-kv-row">
                        <span className="settings-kv-key">Last Login</span>
                        <span className="settings-kv-val">{formatDateTime(data.admin_account?.last_login)}</span>
                    </div>
                    <div className="settings-kv-row">
                        <span className="settings-kv-key">Account Created</span>
                        <span className="settings-kv-val">{formatDateTime(data.admin_account?.date_joined)}</span>
                    </div>
                </div>
            </div>

            <div className="settings-card">
                <h3 className="settings-card-title">Recent Configuration Audit Trail</h3>
                {(!data.recent_changes || data.recent_changes.length === 0) ? (
                    <p className="settings-empty-text">No configuration changes recorded yet.</p>
                ) : (
                    <div className="settings-audit-table-wrap">
                        <table className="settings-audit-table">
                            <thead>
                                <tr>
                                    <th>Section</th>
                                    <th>Admin</th>
                                    <th>Changed Fields</th>
                                    <th>Timestamp</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.recent_changes.map((log) => (
                                    <tr key={log.id}>
                                        <td>
                                            <StatusBadge variant="neutral">{log.section_label}</StatusBadge>
                                        </td>
                                        <td>{log.admin_email || 'System'}</td>
                                        <td className="settings-mono">
                                            {Object.keys(log.changes || {}).join(', ') || '—'}
                                        </td>
                                        <td>{formatDateTime(log.created_at)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}

export default SecuritySettings;
