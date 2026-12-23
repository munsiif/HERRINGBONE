import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import './Footer.css';

function Footer() {
    return (
        <footer className="hb-footer">
            <div className="hb-footer-grid">
                <div className="hb-footer-brand">
                    <h2>HERRINGBONE</h2>
                    <p>
                        Timeless sartorial excellence founded on the heritage of
                        classic European bespoke tailoring.
                    </p>
                    <span className="hb-footer-locations">
                        MILANO · SAVILE ROW LONDON
                    </span>
                </div>

                <div className="hb-footer-col">
                    <h4>SHOP</h4>
                    <ul>
                        <li><a href="#new-arrivals">New Arrivals</a></li>
                        <li><a href="#categories">Shirts</a></li>
                        <li><a href="#categories">Trousers</a></li>
                        <li><a href="#categories">Knitwear</a></li>
                        <li><a href="#categories">Shoes</a></li>
                        <li><a href="#classic-collection">Collections</a></li>
                    </ul>
                </div>

                <div className="hb-footer-col">
                    <h4>CUSTOMER CARE</h4>
                    <ul>
                        <li><Link to="/login">My Account</Link></li>
                        <li><a href="#newsletter">Contact Us</a></li>
                        <li><a href="#trust">Shipping Policy</a></li>
                        <li><a href="#trust">Returns &amp; Refunds</a></li>
                        <li><a href="#categories">Size Guide</a></li>
                    </ul>
                </div>

                <div className="hb-footer-col">
                    <h4>INFORMATION</h4>
                    <ul>
                        <li><a href="#heritage">About Us</a></li>
                        <li><a href="#pillars">Our Philosophy</a></li>
                        <li><a href="#newsletter">Privacy Policy</a></li>
                        <li><a href="#newsletter">Terms &amp; Conditions</a></li>
                    </ul>

                    <div className="hb-footer-mini-news">
                        <span>NEWSLETTER</span>
                        <form onSubmit={(e) => e.preventDefault()}>
                            <input type="email" placeholder="EMAIL ADDRESS" />
                            <button type="submit" aria-label="Subscribe">
                                <ArrowRight size={14} />
                            </button>
                        </form>
                    </div>
                </div>
            </div>

            <div className="hb-footer-bottom">
                <span>© 2026 HERRINGBONE SAVILE ROW &amp; MILANO. ALL RIGHTS RESERVED.</span>
                <span>BESPOKE SARTORIAL HOUSE</span>
            </div>
        </footer>
    );
}

export default Footer;
