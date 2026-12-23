import { useState } from 'react';

function NewsletterSection() {
    const [email, setEmail] = useState('');
    const [subscribed, setSubscribed] = useState(false);

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!email.trim()) return;
        setSubscribed(true);
        setEmail('');
    };

    return (
        <section id="newsletter" className="hb-newsletter">
            <div className="hb-newsletter-inner">
                <span className="hb-eyebrow">THE SARTORIAL DISPATCH</span>
                <h2>LET&apos;S STAY CONNECTED</h2>
                <p>
                    Be the first to discover new seasonal arrivals, private atelier invitations,
                    and the quarterly sartorial journal.
                </p>

                <form className="hb-newsletter-form" onSubmit={handleSubmit}>
                    <input
                        type="email"
                        placeholder="Enter your email address"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                    />
                    <button type="submit">SUBSCRIBE</button>
                </form>

                {subscribed ? (
                    <span className="hb-newsletter-success">
                        Thank you for joining The Sartorial Dispatch.
                    </span>
                ) : (
                    <span className="hb-newsletter-note">
                        WE RESPECT YOUR DISCRETION · COMPLIMENTARY TAILORING GUIDE INCLUDED WITH SUBSCRIPTION
                    </span>
                )}
            </div>
        </section>
    );
}

export default NewsletterSection;
