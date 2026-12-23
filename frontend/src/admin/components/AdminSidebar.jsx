
import { NavLink, useNavigate } from 'react-router-dom';

import {
    LayoutDashboard,
    Package,
    Tags,
    Warehouse,
    ShoppingCart,
    Users,
    Star,
    TicketPercent,
    ChartNoAxesColumn,
    Settings,
    Store,
    LogOut,
    X,
} from 'lucide-react';

import './AdminSidebar.css';

function AdminSidebar({ isOpen, onClose }) {
    const navigate = useNavigate();

    const menuItems = [
        { name: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
        { name: 'Products', path: '/admin/products', icon: Package },
        { name: 'Categories', path: '/admin/categories', icon: Tags },
        { name: 'Inventory', path: '/admin/inventory', icon: Warehouse },
        { name: 'Orders', path: '/admin/orders', icon: ShoppingCart },
        { name: 'Customers', path: '/admin/customers', icon: Users },
        { name: 'Reviews', path: '/admin/reviews', icon: Star },
        { name: 'Coupons', path: '/admin/coupons', icon: TicketPercent },
        { name: 'Reports', path: '/admin/reports', icon: ChartNoAxesColumn },
        { name: 'Settings', path: '/admin/settings', icon: Settings },
    ];


const handleLogout = () => {
    sessionStorage.removeItem('access_token');
    sessionStorage.removeItem('refresh_token');

    onClose();
    window.location.replace('/admin/login');
};


    return (
        <>
            {isOpen && (
                <div
                    className="sidebar-overlay"
                    onClick={onClose}
                />
            )}

            <aside className={`admin-sidebar ${isOpen ? 'sidebar-open' : ''}`}>

                <div className="sidebar-brand">
                    <div>
                        <h2>HERRINGBONE</h2>
                        <span>ATELIER ADMINISTRATION</span>
                    </div>

                    <button
                        className="sidebar-close-button"
                        onClick={onClose}
                        aria-label="Close navigation menu"
                    >
                        <X size={21} />
                    </button>
                </div>

                <nav className="sidebar-navigation">

                    <p className="sidebar-section-title">
                        MAIN MENU
                    </p>

                    {menuItems.map((item) => {
                        const Icon = item.icon;

                        return (
                            <NavLink
                                key={item.name}
                                to={item.path}
                                end={item.path === '/admin/dashboard'}
                                onClick={onClose}
                                className={({ isActive }) =>
                                    isActive
                                        ? 'sidebar-link active'
                                        : 'sidebar-link'
                                }
                            >
                                <Icon size={16} />
                                <span>{item.name}</span>
                            </NavLink>
                        );
                    })}

                </nav>

                <div className="sidebar-bottom">

                    <NavLink
                        to="/"
                        className="sidebar-link"
                        onClick={onClose}
                    >
                        <Store size={16} />
                        <span>Visit Storefront</span>
                    </NavLink>

                    <button
                        className="sidebar-logout"
                        onClick={handleLogout}
                    >
                        <LogOut size={16} />
                        <span>Exit Atelier</span>
                    </button>

                </div>

            </aside>
        </>
    );
}

export default AdminSidebar;
