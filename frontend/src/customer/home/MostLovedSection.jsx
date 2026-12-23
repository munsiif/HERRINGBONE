import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { getStoreProducts } from '../../api/catalogService';
import ProductCard from '../components/ProductCard';
import { mostLoved as mockMostLoved } from '../data/homeMockData';

function MostLovedSection() {
    const [products, setProducts] = useState([]);

    useEffect(() => {
        getStoreProducts({ sort: 'price_desc', page_size: 4 })
            .then((data) => {
                if (data?.results?.length > 0) {
                    setProducts(data.results.slice(0, 4));
                }
            })
            .catch(() => {});
    }, []);

    const items = products.length > 0 ? products : mockMostLoved;

    return (
        <section id="most-loved" className="hb-section">
            <div className="hb-section-header-row">
                <div>
                    <span className="hb-eyebrow">PATRON FAVORITES</span>
                    <h2>MOST LOVED</h2>
                    <p>Permanent wardrobe anchors chosen by discerning patrons worldwide.</p>
                </div>
                <Link to="/shop" className="hb-view-all">
                    VIEW FULL CATALOGUE <ArrowRight size={14} />
                </Link>
            </div>

            <div className="hb-product-grid">
                {items.map((product) => (
                    <ProductCard key={product.id} product={product} />
                ))}
            </div>
        </section>
    );
}

export default MostLovedSection;
