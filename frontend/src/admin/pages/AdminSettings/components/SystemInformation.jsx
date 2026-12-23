import { useEffect, useState } from 'react';
import { Activity, Database, RefreshCw, Server } from 'lucide-react';
import adminSettingsService from '../../../../api/adminSettingsService';
import { InfoCallout, SectionHeader, StatusBadge } from './SettingsUI';

function formatDateTime(val) {
    if (!val) return 'No updates yet';
    try {
        return new Date(val).toLocaleString('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short',
        });
    } catch {
        return String(val);
    }
}

function SystemInformation() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const fetchSystem = async () => {
        setLoading(true);
        setError('');
        try {
            const res = await adminSettingsService.getSystemInfo();
            setData(res);
        } catch (err) {
            setError(err?.response?.data?.detail || 'Unable to retrieve system status.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSystem();
    }, []);

    if (loading) {
        return <div className="settings-loading-card">Checking system health…</div>;
    }

    if (error) {
        return (
            <div className="settings-section">
                <SectionHeader title="System Information" />
                <InfoCallout variant="warning">{error}</InfoCallout>
            </div>
        );
    }

    return (
        <div className="settings-section">
            <SectionHeader
                title="System Information"
                description="Live application health, API availability, and non-sensitive runtime status."
                badge={
                    <button
                        type="button"
                        className="settings-btn settings-btn--secondary settings-btn--sm"
                        onClick={fetchSystem}
                    >
                        <RefreshCw size={13} /> Re-check Health
                    </button>
                }
            />

            <div className="settings-card">
                <div className="settings-info-grid">
                    <div className="settings-info-tile">
                        <span className="settings-info-label">
                            <Server size={13} /> Backend Status
                        </span>
                        <StatusBadge variant="success">{data.backend_status}</StatusBadge>
                    </div>
                    <div className="settings-info-tile">
                        <span className="settings-info-label">
                            <Activity size={13} /> API Status
                        </span>
                        <StatusBadge variant="success">{data.api_status}</StatusBadge>
                    </div>
                    <div className="settings-info-tile">
                        <span className="settings-info-label">
                            <Database size={13} /> Database Status
                        </span>
                        <StatusBadge variant={data.database_status === 'Connected' ? 'success' : 'danger'}>
                            {data.database_status}
                            {data.database_latency_ms != null ? ` (${data.database_latency_ms} ms)` : ''}
                        </StatusBadge>
                    </div>
                </div>
            </div>

            <div className="settings-card">
                <h3 className="settings-card-title">Application Details</h3>
                <div className="settings-kv-list">
                    <div className="settings-kv-row">
                        <span className="settings-kv-key">Application Name</span>
                        <span className="settings-kv-val">{data.application_name}</span>
                    </div>
                    <div className="settings-kv-row">
                        <span className="settings-kv-key">Version</span>
                        <span className="settings-kv-val settings-mono">v{data.application_version}</span>
                    </div>
                    <div className="settings-kv-row">
                        <span className="settings-kv-key">Environment</span>
                        <span className="settings-kv-val">
                            <StatusBadge variant={data.environment === 'Production' ? 'success' : 'warning'}>
                                {data.environment}
                            </StatusBadge>
                        </span>
                    </div>
                    <div className="settings-kv-row">
                        <span className="settings-kv-key">Database Engine</span>
                        <span className="settings-kv-val">{data.database_engine}</span>
                    </div>
                    <div className="settings-kv-row">
                        <span className="settings-kv-key">Django / Python</span>
                        <span className="settings-kv-val settings-mono">
                            Django {data.django_version} · Python {data.python_version}
                        </span>
                    </div>
                    <div className="settings-kv-row">
                        <span className="settings-kv-key">Server Timezone</span>
                        <span className="settings-kv-val settings-mono">{data.timezone}</span>
                    </div>
                    <div className="settings-kv-row">
                        <span className="settings-kv-key">Email Service</span>
                        <span className="settings-kv-val">{data.email_service_status}</span>
                    </div>
                    <div className="settings-kv-row">
                        <span className="settings-kv-key">Payment Gateway</span>
                        <span className="settings-kv-val">
                            {data.payment_gateway_status}
                            {data.payment_gateway_mode && data.payment_gateway_mode !== 'unconfigured'
                                ? ` (${data.payment_gateway_mode})`
                                : ''}
                        </span>
                    </div>
                    <div className="settings-kv-row">
                        <span className="settings-kv-key">Last Configuration Update</span>
                        <span className="settings-kv-val">{formatDateTime(data.last_configuration_update)}</span>
                    </div>
                </div>
            </div>

            <InfoCallout>
                Database credentials, secret keys, signing keys, and internal infrastructure paths are intentionally excluded from this view.
            </InfoCallout>
        </div>
    );
}

export default SystemInformation;
