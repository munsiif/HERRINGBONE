import { useCallback, useEffect, useState } from 'react';
import {
    Bell,
    CreditCard,
    Info,
    Percent,
    Shield,
    ShoppingBag,
    Store,
    Truck,
    UserRound,
    LayoutTemplate,
    CheckCircle2,
    AlertTriangle,
    X,
} from 'lucide-react';

import adminSettingsService from '../../../api/adminSettingsService';
import GeneralSettings from './components/GeneralSettings';
import StorefrontSettings from './components/StorefrontSettings';
import OrderSettings from './components/OrderSettings';
import PaymentSettings from './components/PaymentSettings';
import ShippingSettings from './components/ShippingSettings';
import TaxSettings from './components/TaxSettings';
import NotificationSettings from './components/NotificationSettings';
import AdminProfileSettings from './components/AdminProfileSettings';
import SecuritySettings from './components/SecuritySettings';
import SystemInformation from './components/SystemInformation';
import { ConfirmDialog } from './components/SettingsUI';

import './AdminSettings.css';

const TABS = [
    { key: 'general', label: 'General', icon: Store },
    { key: 'storefront', label: 'Storefront', icon: LayoutTemplate },
    { key: 'orders', label: 'Orders', icon: ShoppingBag },
    { key: 'payments', label: 'Payments', icon: CreditCard },
    { key: 'shipping', label: 'Shipping', icon: Truck },
    { key: 'tax', label: 'Tax', icon: Percent },
    { key: 'notifications', label: 'Notifications', icon: Bell },
    { key: 'admin_profile', label: 'Admin Profile', icon: UserRound },
    { key: 'security', label: 'Security', icon: Shield },
    { key: 'system', label: 'System Info', icon: Info },
];

function AdminSettings() {
    const [activeTab, setActiveTab] = useState('general');
    const [pendingTab, setPendingTab] = useState(null);
    const [settingsData, setSettingsData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [isDirty, setIsDirty] = useState(false);
    const [toast, setToast] = useState(null);

    const notify = useCallback((type, message) => {
        setToast({ type, message, id: Date.now() });
    }, []);

    useEffect(() => {
        if (!toast) return undefined;
        const timer = setTimeout(() => setToast(null), 4500);
        return () => clearTimeout(timer);
    }, [toast]);

    const fetchAllSettings = useCallback(async () => {
        setLoading(true);
        setLoadError('');
        try {
            const data = await adminSettingsService.getAll();
            setSettingsData(data);
        } catch (err) {
            setLoadError(
                err?.response?.data?.detail ||
                    err?.response?.data?.error ||
                    'Failed to load store settings. Please verify your admin session and retry.'
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchAllSettings();
    }, [fetchAllSettings]);

    useEffect(() => {
        const handleBeforeUnload = (e) => {
            if (!isDirty) return;
            e.preventDefault();
            e.returnValue = '';
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [isDirty]);

    const handleTabSelect = (tabKey) => {
        if (tabKey === activeTab) return;
        if (isDirty) {
            setPendingTab(tabKey);
            return;
        }
        setActiveTab(tabKey);
    };

    const confirmTabSwitch = () => {
        setIsDirty(false);
        setActiveTab(pendingTab);
        setPendingTab(null);
    };

    const handleSectionSaved = useCallback((sectionKey, updated) => {
        setSettingsData((prev) => {
            if (!prev) return prev;
            const next = { ...prev, [sectionKey]: updated };
            // Mirror server-side free_shipping_threshold sync between Shipping & Orders
            if (sectionKey === 'shipping' && prev.orders) {
                next.orders = {
                    ...prev.orders,
                    free_shipping_threshold: updated.free_shipping_threshold,
                };
            }
            if (sectionKey === 'orders' && prev.shipping) {
                next.shipping = {
                    ...prev.shipping,
                    free_shipping_threshold: updated.free_shipping_threshold,
                };
            }
            return next;
        });
        setIsDirty(false);
    }, []);

    const renderSection = () => {
        if (!settingsData) return null;
        switch (activeTab) {
            case 'general':
                return (
                    <GeneralSettings
                        initialData={settingsData.general}
                        onSaved={(d) => handleSectionSaved('general', d)}
                        onDirtyChange={setIsDirty}
                        notify={notify}
                    />
                );
            case 'storefront':
                return (
                    <StorefrontSettings
                        initialData={settingsData.storefront}
                        onSaved={(d) => handleSectionSaved('storefront', d)}
                        onDirtyChange={setIsDirty}
                        notify={notify}
                    />
                );
            case 'orders':
                return (
                    <OrderSettings
                        initialData={settingsData.orders}
                        onSaved={(d) => handleSectionSaved('orders', d)}
                        onDirtyChange={setIsDirty}
                        notify={notify}
                    />
                );
            case 'payments':
                return (
                    <PaymentSettings
                        initialData={settingsData.payments}
                        onSaved={(d) => handleSectionSaved('payments', d)}
                        onDirtyChange={setIsDirty}
                        notify={notify}
                    />
                );
            case 'shipping':
                return (
                    <ShippingSettings
                        initialData={settingsData.shipping}
                        onSaved={(d) => handleSectionSaved('shipping', d)}
                        onDirtyChange={setIsDirty}
                        notify={notify}
                    />
                );
            case 'tax':
                return (
                    <TaxSettings
                        initialData={settingsData.tax}
                        onSaved={(d) => handleSectionSaved('tax', d)}
                        onDirtyChange={setIsDirty}
                        notify={notify}
                    />
                );
            case 'notifications':
                return (
                    <NotificationSettings
                        initialData={settingsData.notifications}
                        onSaved={(d) => handleSectionSaved('notifications', d)}
                        onDirtyChange={setIsDirty}
                        notify={notify}
                    />
                );
            case 'admin_profile':
                return (
                    <AdminProfileSettings
                        initialData={settingsData.admin_profile}
                        onSaved={(d) => handleSectionSaved('admin_profile', d)}
                        onDirtyChange={setIsDirty}
                        notify={notify}
                    />
                );
            case 'security':
                return <SecuritySettings />;
            case 'system':
                return <SystemInformation />;
            default:
                return null;
        }
    };

    return (
        <div className="admin-settings-page">
            <div className="settings-page-header">
                <div>
                    <p className="settings-eyebrow">ATELIER ADMINISTRATION</p>
                    <h1>Store Settings</h1>
                    <p className="settings-subtitle">
                        Manage brand identity, storefront features, checkout rules, payments, taxes, and system health.
                    </p>
                </div>
            </div>

            {toast && (
                <div className={`settings-toast settings-toast--${toast.type}`} role="status">
                    {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                    <span>{toast.message}</span>
                    <button type="button" onClick={() => setToast(null)} aria-label="Dismiss notification">
                        <X size={14} />
                    </button>
                </div>
            )}

            {loading ? (
                <div className="settings-loading-card">Loading store configuration…</div>
            ) : loadError ? (
                <div className="settings-error-state">
                    <p>{loadError}</p>
                    <button type="button" className="settings-btn settings-btn--primary" onClick={fetchAllSettings}>
                        Retry
                    </button>
                </div>
            ) : (
                <div className="settings-shell">
                    <nav className="settings-nav" aria-label="Store settings sections">
                        {TABS.map((tab) => {
                            const Icon = tab.icon;
                            const active = activeTab === tab.key;
                            return (
                                <button
                                    key={tab.key}
                                    type="button"
                                    className={`settings-nav-item ${active ? 'is-active' : ''}`}
                                    aria-current={active ? 'page' : undefined}
                                    onClick={() => handleTabSelect(tab.key)}
                                >
                                    <Icon size={15} />
                                    <span>{tab.label}</span>
                                    {active && isDirty && <span className="settings-nav-dirty-dot" title="Unsaved changes" />}
                                </button>
                            );
                        })}
                    </nav>

                    <div className="settings-content">{renderSection()}</div>
                </div>
            )}

            <ConfirmDialog
                open={Boolean(pendingTab)}
                title="Discard Unsaved Changes?"
                message="You have unsaved changes in this section. Leaving now will discard them."
                confirmLabel="Discard Changes"
                cancelLabel="Stay Here"
                danger
                onConfirm={confirmTabSwitch}
                onCancel={() => setPendingTab(null)}
            />
        </div>
    );
}

export default AdminSettings;
