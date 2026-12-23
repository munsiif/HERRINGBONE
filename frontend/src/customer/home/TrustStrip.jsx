import { Sparkles, Scissors, Truck, ShieldCheck } from 'lucide-react';

const trustItems = [
    { icon: Sparkles, text: 'SUPER 150S & MONGOLIAN CASHMERE' },
    { icon: Scissors, text: 'FULL-CANVAS BESPOKE ARCHITECTURE' },
    { icon: Truck, text: 'DISCREET GLOBAL WHITE-GLOVE COURIER' },
    { icon: ShieldCheck, text: 'LIFETIME SARTORIAL ALTERATIONS' },
];

function TrustStrip() {
    return (
        <section id="trust" className="hb-trust-strip">
            <div className="hb-trust-grid">
                {trustItems.map((item) => {
                    const Icon = item.icon;
                    return (
                        <div key={item.text} className="hb-trust-item">
                            <Icon size={15} />
                            <span>{item.text}</span>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

export default TrustStrip;
