

import { useState } from 'react';
import { Outlet } from 'react-router-dom';

import AdminSidebar from '../components/AdminSidebar';
import AdminTopbar from '../components/AdminTopbar';

import './AdminLayout.css';

function AdminLayout() {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);

    const toggleSidebar = () => {
        setIsSidebarOpen(!isSidebarOpen);
    };

    const closeSidebar = () => {
        setIsSidebarOpen(false);
    };

    return (
        <div className="admin-layout">

            <AdminSidebar
                isOpen={isSidebarOpen}
                onClose={closeSidebar}
            />

            <main className="admin-main-content">

                <AdminTopbar
                    onMenuClick={toggleSidebar}
                />

                <Outlet />

            </main>

        </div>
    );
}

export default AdminLayout;
