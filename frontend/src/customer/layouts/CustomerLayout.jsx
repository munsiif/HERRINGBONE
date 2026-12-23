import { Outlet } from 'react-router-dom';
import { CheckCircle2, X } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useWishlist } from '../../context/WishlistContext';
import './CustomerLayout.css';

function CustomerLayout() {
    const { toastMessage, clearToast } = useWishlist();

    return (
        <div className="customer-theme">
            <Navbar />
            {toastMessage && (
                <div className="hb-global-toast" role="status">
                    <CheckCircle2 size={16} />
                    <span>{toastMessage}</span>
                    <button type="button" onClick={clearToast} aria-label="Close">
                        <X size={14} />
                    </button>
                </div>
            )}
            <main>
                <Outlet />
            </main>
            <Footer />
        </div>
    );
}

export default CustomerLayout;
