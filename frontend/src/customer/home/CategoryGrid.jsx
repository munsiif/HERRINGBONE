import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { getStoreCategories } from '../../api/catalogService';
import { categories as mockCategories } from '../data/homeMockData';
import accessoriesImg from '../../assets/category-accessories.jpg';
import poloImg from '../../assets/category-polo.jpg';
import shirtImg from '../../assets/category-shirt.jpg';
import shoeImg from '../../assets/category-shoe.jpg';

const CATEGORY_IMAGES = [
    accessoriesImg,
    poloImg,
    shirtImg,
    shoeImg,
];

function getCategoryImage(cat, idx) {
    const key = `${cat.slug || ''} ${cat.name || ''}`.toLowerCase();
    if (key.includes('accessor')) return accessoriesImg;
    if (key.includes('polo')) return poloImg;
    if (key.includes('shoe') || key.includes('footwear')) return shoeImg;
    if (key.includes('shirt')) return shirtImg;
    return CATEGORY_IMAGES[idx % CATEGORY_IMAGES.length];
}

function CategoryGrid() {
    const [categories, setCategories] = useState([]);

    useEffect(() => {
        getStoreCategories()
            .then((data) => {
                if (Array.isArray(data) && data.length > 0) {
                    setCategories(data.slice(0, 4));
                }
            })
            .catch(() => {});
    }, []);

    const displayItems = categories.length > 0
        ? categories.map((cat, idx) => ({
            tag: String(idx + 1).padStart(2, '0'),
            title: cat.name.toUpperCase(),
            subtitle: cat.description || 'Savile Row & Biella Craftsmanship',
            image: getCategoryImage(cat, idx),
            link: `/shop?category=${cat.slug}`,
        }))
        : mockCategories.map((c, idx) => ({
            ...c,
            image: getCategoryImage({ name: c.title }, idx),
            link: '/shop',
        }));

    return (
        <section id="categories" className="hb-section hb-categories-section">
            <div className="hb-section-header-center">
                <span className="hb-eyebrow">HERRINGBONE FOUNDATIONS</span>
                <h2>THE ART OF DRESSING</h2>
                <p>Explore timeless essentials crafted with quiet precision for every occasion.</p>
            </div>

            <div className="hb-category-grid">
                {displayItems.map((cat) => (
                    <article key={cat.title} className="hb-cat-card">
                        <div className="hb-cat-img-wrap">
                            <span className="hb-cat-tag">{cat.tag}</span>
                            <Link to={cat.link}>
                                <img src={cat.image} alt={cat.title} loading="lazy" />
                            </Link>
                        </div>
                        <div className="hb-cat-body">
                            <h3>{cat.title}</h3>
                            <p>{cat.subtitle}</p>
                            <Link to={cat.link} className="hb-cat-link">
                                <span>EXPLORE {cat.title}</span>
                                <ArrowRight size={13} />
                            </Link>
                        </div>
                    </article>
                ))}
            </div>
        </section>
    );
}

export default CategoryGrid;
