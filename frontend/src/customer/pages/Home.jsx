import { useNavigate } from 'react-router-dom';
import HeroSection from '../home/HeroSection';
import TrustStrip from '../home/TrustStrip';
import CategoryGrid from '../home/CategoryGrid';
import NewArrivalsSection from '../home/NewArrivalsSection';
import HeritageSplit from '../home/HeritageSplit';
import HangingRack from '../home/HangingRack';
import MostLovedSection from '../home/MostLovedSection';
import PillarsSection from '../home/PillarsSection';
import NewsletterSection from '../home/NewsletterSection';
import './Home.css';

function Home() {
    const navigate = useNavigate();

    return (
        <div className="hb-home">
            <HeroSection />
            <TrustStrip />
            <CategoryGrid />
            <NewArrivalsSection />
            <HeritageSplit />
            <HangingRack
                collectionSlug="classic-collection"
                onNavigateProduct={(slug) => navigate(`/products/${slug}`)}
                onNavigateCollection={(url) => navigate(url)}
                showEditorBar={false}
            />
            <MostLovedSection />
            <PillarsSection />
            <NewsletterSection />
        </div>
    );
}

export default Home;
