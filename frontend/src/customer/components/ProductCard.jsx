import { Link, useNavigate } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWishlist } from '../../context/WishlistContext';
import './ProductCard.css';

function ProductCard({ product }) {
    const navigate = useNavigate();
    const { isAuthenticated } = useAuth();
    const { isWishlisted, toggleWishlist } = useWishlist();

    const imageSrc =
        product.images?.[0]?.image_url ||
        product.image ||
        'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=600';

    const title = product.title || product.name;
    const subtitle = product.subtitle || product.category_name || 'HERRINGBONE';
    const detailPath = product.slug ? `/products/${product.slug}` : '/shop';
    const saved = product.slug ? isWishlisted(product.id) : false;
    const colorList = Array.isArray(product.colors)
        ? product.colors
        : Array.isArray(product.colors_list)
        ? product.colors_list
        : typeof product.colors === 'string'
        ? product.colors.split(',').map((c) => c.trim()).filter(Boolean)
        : [];

    const handleWishlistClick = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!isAuthenticated) {
            navigate('/login');
            return;
        }
        if (product.slug) {
            await toggleWishlist(product.id);
        }
    };

    return (
        <article className="hb-product-card">
            <div className="hb-product-img-wrap">
                {product.badge && <span className="hb-product-badge">{product.badge}</span>}
                <button
                    type="button"
                    className={`hb-wishlist-btn ${saved ? 'is-saved' : ''}`}
                    onClick={handleWishlistClick}
                    aria-label="Toggle wishlist"
                >
                    <Heart size={15} fill={saved ? 'currentColor' : 'none'} />
                </button>
                <Link to={detailPath}>
                    <img src={imageSrc} alt={title} loading="lazy" />
                </Link>
            </div>

            <div className="hb-product-info">
                <span className="hb-product-fabric">{subtitle}</span>
                <Link to={detailPath} style={{ textDecoration: 'none' }}>
                    <h3 className="hb-product-title">{title}</h3>
                </Link>
                <div className="hb-product-bottom">
                    <span className="hb-product-price">
                        ₹{Number(
                            product.discount_price && Number(product.discount_price) < Number(product.price)
                                ? product.discount_price
                                : product.price
                        ).toLocaleString('en-IN')}
                    </span>
                    {colorList.length > 0 && (
                        <div className="hb-swatches">
                            {colorList.map((hex) => (
                                <span key={hex} className="hb-swatch" style={{ backgroundColor: hex }} />
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </article>
    );
}

export default ProductCard;
