import { Hourglass, Scissors, Gem } from 'lucide-react';

const pillars = [
    {
        icon: Hourglass,
        tag: 'PILLAR 01',
        title: 'TIMELESS DESIGN',
        text: 'Styles that remain relevant beyond seasons, rooted in classic proportions, understated palettes, and uncompromising balance.',
    },
    {
        icon: Scissors,
        tag: 'PILLAR 02',
        title: 'QUALITY CRAFTSMANSHIP',
        text: 'Thoughtful natural materials, genuine horn buttons, floating canvas chest pieces, and artisanally finished seams.',
    },
    {
        icon: Gem,
        tag: 'PILLAR 03',
        title: 'EVERYDAY ELEGANCE',
        text: 'Sophisticated clothing engineered for modern comfort, unrestrained movement, and effortless natural poise.',
    },
];

function PillarsSection() {
    return (
        <section id="pillars" className="hb-section hb-sand-bg">
            <div className="hb-pillars-grid">
                {pillars.map((pillar) => {
                    const Icon = pillar.icon;
                    return (
                        <article key={pillar.tag} className="hb-pillar-card">
                            <div className="hb-pillar-icon">
                                <Icon size={18} />
                            </div>
                            <span className="hb-pillar-tag">{pillar.tag}</span>
                            <h3>{pillar.title}</h3>
                            <p>{pillar.text}</p>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}

export default PillarsSection;
