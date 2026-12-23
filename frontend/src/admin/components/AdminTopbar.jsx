
import {
    Search,
    ExternalLink,
    Bell,
    UserRound,
    Menu,
} from 'lucide-react';

import './AdminTopbar.css';

function AdminTopbar({ onMenuClick }) {
    return (
        <header className="admin-topbar">

            <div className="topbar-left">
                <button
                    className="mobile-menu-button"
                    onClick={onMenuClick}
                    aria-label="Open navigation menu"
                >
                    <Menu size={22} />
                </button>

                <div className="topbar-breadcrumb">
                    <span>ADMIN</span>
                    <span>/</span>
                    <strong>DASHBOARD</strong>
                </div>
            </div>

            <div className="topbar-search">
                <Search size={15} />
                <input
                    type="text"
                    placeholder="Search orders, customers, products..."
                />
            </div>

            <div className="topbar-actions">

                <button className="storefront-link">
                    <ExternalLink size={14} />
                    <span>VIEW LIVE STOREFRONT</span>
                </button>

                <button className="topbar-icon-button">
                    <Bell size={17} />
                </button>

                <div className="admin-profile">
                    <div className="admin-profile-info">
                        <strong>Administrator</strong>
                        <span>ACTIVE</span>
                    </div>

                    <div className="admin-avatar">
                        <UserRound size={16} />
                    </div>
                </div>

            </div>

        </header>
    );
}

export default AdminTopbar;
