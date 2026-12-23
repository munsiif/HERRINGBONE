
import { Navigate, Outlet } from 'react-router-dom';

function AdminProtectedRoute() {
    const accessToken = sessionStorage.getItem('access_token');
    const refreshToken = sessionStorage.getItem('refresh_token');

    if (!accessToken || !refreshToken) {
        sessionStorage.removeItem('access_token');
        sessionStorage.removeItem('refresh_token');

        return <Navigate to="/admin/login" replace />;
    }

    return <Outlet />;
}

export default AdminProtectedRoute;
