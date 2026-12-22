import Link from "next/link";
import { SiteFooter, SiteNav } from "@/components/site-chrome";
import { HeroSteps, ScrambleText } from "@/components/motion";
import {
  CtaSection,
  FaqSection,
  FeatureRows,
  PricingSection,
  ProtectionSection,
} from "@/components/home-sections";

const steps = [
  { title: "Agree on terms", text: "with Alarina Offer: price, timeline and what counts as delivered." },
  { title: "Buyer pays Alarina", text: "and we hold it, so the seller knows the money is there." },
  { title: "Seller delivers", text: "the work or the item, with a note or proof of delivery." },
  { title: "Payment is released", text: "once the buyer confirms. Deal closed, nobody went first." },
];

// The kinds of people Alarina is for, set as wordmarks (not customer logos).
const audiences = [
  { name: "Freelancers", style: "wm-serif" },
  { name: "AGENCIES", style: "wm-wide" },
  { name: "online sellers", style: "wm-lower" },
  { name: "Marketplaces", style: "wm-bold" },
  { name: "Car dealers", style: "wm-italic" },
  { name: "LANDLORDS", style: "wm-mono" },
];

function HeroVisual() {
  return (
    <div className="hero-visual" aria-hidden="true">
      <div className="hero-halo" />
      <svg className="hero-prism" viewBox="0 0 600 400">
        <defs>
          <linearGradient id="prism-edge" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0a0a0a" />
            <stop offset="55%" stopColor="#3a4a63" />
            <stop offset="100%" stopColor="#9aa8bd" />
          </linearGradient>
          <linearGradient id="prism-face" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#e9edf3" stopOpacity="0.6" />
          </linearGradient>
          <radialGradient id="prism-core">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="60%" stopColor="#c9d3e2" />
            <stop offset="100%" stopColor="#c9d3e2" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Flow lines: buyer → held centre → seller */}
        <path className="flow flow-a" d="M130 250 C 200 250, 220 200, 300 200" />
        <path className="flow flow-b" d="M300 200 C 380 200, 400 250, 470 250" />
        <path className="flow-base" d="M130 250 C 200 250, 220 200, 300 200 C 380 200, 400 250, 470 250" />

        {/* Concentric diamonds: the "vault" */}
        <g className="prism-rings">
          <path className="ring ring-1" d="M300 60 L440 200 L300 340 L160 200 Z" />
          <path className="ring ring-2" d="M300 95 L405 200 L300 305 L195 200 Z" />
          <path className="ring ring-3" d="M300 130 L370 200 L300 270 L230 200 Z" />
        </g>
        <path className="prism-face" d="M300 130 L370 200 L300 270 L230 200 Z" />
        <circle className="prism-core" cx="300" cy="200" r="46" />
        <rect className="prism-lock" x="290" y="194" width="20" height="16" rx="3" />
        <path className="prism-shackle" d="M294 194 v-5 a6 6 0 0 1 12 0 v5" />

        {/* The two parties */}
        <circle className="party" cx="130" cy="250" r="7" />
        <circle className="party" cx="470" cy="250" r="7" />
        <circle className="party-pulse" cx="130" cy="250" r="7" />
        <circle className="party-pulse party-pulse-b" cx="470" cy="250" r="7" />
      </svg>
      <span className="hero-visual-label">
        <span className="hvl-a">Held in the middle</span>
      </span>
    </div>
  );
}

function AudienceStrip() {
  const items = audiences.map((a) => (
    <span key={a.name} className={`wordmark ${a.style}`}>
      {a.name}
    </span>
  ));
  return (
    <div className="audience" aria-label="Who uses Alarina">
      <div className="audience-row">{items}</div>
      <div className="marquee">
        <div className="marquee-track">{items}</div>
        <div className="marquee-track" aria-hidden="true">
          {items}
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <div className="homepage">
      <SiteNav />

      <main>
        <div className="announce">
          <span className="announce-badge">New</span>
          <span className="announce-text">Alarina Offer: negotiate price and terms before you pay</span>
          <Link href="/#offer" className="announce-link">
            See how it works
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </Link>
        </div>

        <section className="hero" id="how-it-works">
          <div className="hero-stage">
            <HeroVisual />

            <header className="hero-copy">
              <h1>Escrow for every deal</h1>
              <p className="hero-sub hero-sub-mobile">
                <ScrambleText
                  phrases={[
                    "For buyers who pay on delivery",
                    "For sellers who get paid for sure",
                    "For marketplaces built on trust",
                  ]}
                />
              </p>
              <div className="hero-actions">
                <Link href="/signup" className="btn-pill btn-pill-primary btn-pill-lg">
                  Start a transaction
                </Link>
                <Link href="/demo" className="btn-pill btn-pill-secondary btn-pill-lg">
                  Talk to our team
                </Link>
              </div>
            </header>

            <div className="hero-aside">
              <HeroSteps items={steps} />
            </div>
          </div>

          <AudienceStrip />
        </section>

        <FeatureRows />
        <ProtectionSection />
        <PricingSection />
        <FaqSection />
        <CtaSection />
      </main>

      <SiteFooter />
    </div>
  );
}
