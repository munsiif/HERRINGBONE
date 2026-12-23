import { Link } from 'react-router-dom';
import {
    ShieldCheck,
    Edit3,
    KeyRound,
    Mail,
    MapPin,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import CustomerSidebar from '../components/CustomerSidebar';
import './Login.css';
import './Profile.css';

function Profile() {
    const { user } = useAuth();

    const initials = `${user?.first_name?.[0] || ''}${user?.last_name?.[0] || ''}`.toUpperCase() || 'HB';
    const joinedDate = user?.date_joined
        ? new Date(user.date_joined).toLocaleDateString('en-IN', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        })
        : '—';

    return (
        <div className="hb-account-page">
            <div className="hb-auth-topbar">
                <div className="hb-auth-breadcrumbs">
                    <Link to="/">HOME</Link>
                    <span>/</span>
                    <strong>MY ACCOUNT</strong>
                </div>
                <div className="hb-auth-protocol">
                    <ShieldCheck size={13} />
                    <span>PATRON ARCHIVE · VERIFIED SESSION</span>
                </div>
            </div>

            <div className="hb-account-container">
                <CustomerSidebar />

                <section className="hb-account-card">
                    <div className="hb-account-card-head">
                        <div>
                            <span className="hb-eyebrow">PATRON DOSSIER</span>
                            <h1>PROFILE OVERVIEW</h1>
                            <p>Review your personal details, security settings, and saved addresses.</p>
                        </div>
                        <Link to="/profile/edit" className="hb-btn-outline">
                            <Edit3 size={14} />
                            <span>Edit Profile</span>
                        </Link>
                    </div>

                    <div className="hb-profile-hero">
                        <div className="hb-profile-avatar-lg">
                            {user?.profile_image ? (
                                <img
                                    src={user.profile_image}
                                    alt={`${user.first_name} ${user.last_name}`}
                                />
                            ) : (
                                <span>{initials}</span>
                            )}
                        </div>
                        <div>
                            <h2>
                                {user?.first_name} {user?.last_name}
                            </h2>
                            <p>{user?.email}</p>
                        </div>
                    </div>

                    <div className="hb-profile-details-grid">
                        <div className="hb-detail-item">
                            <span>FIRST NAME</span>
                            <strong>{user?.first_name || '—'}</strong>
                        </div>
                        <div className="hb-detail-item">
                            <span>LAST NAME</span>
                            <strong>{user?.last_name || '—'}</strong>
                        </div>
                        <div className="hb-detail-item">
                            <span>EMAIL ADDRESS</span>
                            <strong>{user?.email || '—'}</strong>
                        </div>
                        <div className="hb-detail-item">
                            <span>TELEPHONE</span>
                            <strong>{user?.phone || 'Not provided'}</strong>
                        </div>
                        <div className="hb-detail-item">
                            <span>MEMBER SINCE</span>
                            <strong>{joinedDate}</strong>
                        </div>
                        <div className="hb-detail-item">
                            <span>ACCOUNT STATUS</span>
                            <strong>Verified Patron</strong>
                        </div>
                    </div>

                    <div className="hb-quick-actions-grid">
                        <Link to="/profile/change-password" className="hb-quick-action-tile">
                            <KeyRound size={18} />
                            <strong>Change Password</strong>
                            <span>Update your account credentials</span>
                        </Link>
                        <Link to="/profile/change-email" className="hb-quick-action-tile">
                            <Mail size={18} />
                            <strong>Change Email</strong>
                            <span>Verify and update your email</span>
                        </Link>
                        <Link to="/profile/addresses" className="hb-quick-action-tile">
                            <MapPin size={18} />
                            <strong>Manage Addresses</strong>
                            <span>Add, edit, or set default address</span>
                        </Link>
                    </div>
                </section>
            </div>
        </div>
    );
}

export default Profile;
