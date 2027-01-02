import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { PulseOnHover, Reveal } from "@/components/motion";

/* ------------------------------------------------------------------ */
/* Feature rows                                                        */
/* ------------------------------------------------------------------ */

function Screen({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="screen" aria-label={label} role="img">
      <div className="screen-bar">
        <span />
        <span />
        <span />
        <em>alarina.app</em>
      </div>
      <div className="screen-body">{children}</div>
    </div>
  );
}

function PayScreen() {
  return (
    <Screen label="Illustration: a payment held by Alarina while the seller works">
      <div className="pay-ui">
        <div className="ui-col">
          <span className="ui-label">Transaction</span>
          <h3>Website redesign</h3>
          <p className="ui-muted">Alex Morgan → Studio North</p>
          <div className="pay-amount">
            ₦250,000
            <span className="ui-pill ui-pill-live">
              <i /> Held by Alarina
            </span>
          </div>
          <div className="pay-track" aria-hidden="true">
            <span className="pay-track-fill" />
          </div>
          <ol className="pay-steps">
            <li data-state="done">Terms agreed</li>
            <li data-state="done">Payment held</li>
            <li data-state="active">Work in progress</li>
            <li>Released</li>
          </ol>
        </div>
        <div className="ui-col ui-col-side">
          <div className="ui-card">
            <span className="ui-label">Seller sees</span>
            <strong>Funds secured</strong>
            <p className="ui-muted">Start work knowing the money is there.</p>
          </div>
          <div className="ui-card">
            <span className="ui-label">Buyer sees</span>
            <strong>Nothing released yet</strong>
            <p className="ui-muted">You confirm delivery before anything moves.</p>
          </div>
        </div>
      </div>
    </Screen>
  );
}

function OfferScreen() {
  return (
    <Screen label="Illustration: an offer thread where buyer and seller agree on terms">
      <div className="offer-ui">
        <div className="offer-head">
          <div>
            <span className="ui-label">Alarina Offer</span>
            <h3>Logo and brand kit</h3>
          </div>
          <span className="ui-pill">3 offers</span>
        </div>
        <ul className="offer-thread">
          <li className="offer-msg">
            <span className="offer-who">Buyer</span>
            <strong>₦180,000</strong> · 7 days
          </li>
          <li className="offer-msg offer-msg-right">
            <span className="offer-who">Seller</span>
            <strong>₦220,000</strong> · 10 days, 2 revisions
          </li>
          <li className="offer-msg offer-msg-accepted">
            <span className="offer-who">Buyer</span>
            <strong>₦210,000</strong> · 10 days, 2 revisions
            <span className="offer-stamp">Accepted · terms locked</span>
          </li>
        </ul>
      </div>
    </Screen>
  );
}

const ledger = [
  { id: "TX-2041", item: "iPhone 14, used", amount: "₦420,000", state: "Held" },
  { id: "TX-2040", item: "Office fit-out, phase 1", amount: "₦1,850,000", state: "Released" },
  { id: "TX-2039", item: "Product photography", amount: "₦95,000", state: "Disputed" },
  { id: "TX-2038", item: "Generator, 7.5kVA", amount: "₦610,000", state: "Released" },
  { id: "TX-2037", item: "Mobile app sprint", amount: "₦1,200,000", state: "Held" },
];

function PlatformScreen() {
  return (
    <Screen label="Illustration: a marketplace dashboard of held, released and disputed payments">
      <div className="platform-ui">
        <div className="platform-stats">
          <div>
            <span className="ui-label">Held</span>
            <strong>₦18.4m</strong>
          </div>
          <div>
            <span className="ui-label">Released this week</span>
            <strong>₦42.9m</strong>
          </div>
          <div>
            <span className="ui-label">Open disputes</span>
            <strong>3</strong>
          </div>
        </div>
        <table className="platform-table">
          <tbody>
            {ledger.map((row) => (
              <tr key={row.id}>
                <td className="ui-mono">{row.id}</td>
                <td>{row.item}</td>
                <td className="ui-mono">{row.amount}</td>
                <td>
                  <span className="ui-pill" data-state={row.state.toLowerCase()}>
                    {row.state}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Screen>
  );
}

type Feature = {
  id: string;
  title: string;
  /** Which side the heading starts on, like an editorial layout. */
  align: "left" | "right";
  lead: string;
  rest: string;
  features: string[];
  visual: ReactNode;
};

const featureRows: Feature[] = [
  {
    id: "pay",
    title: "Hold the payment until the work is delivered",
    align: "left",
    lead: "Neither side has to go first.",
    rest: "Buyers pay into Alarina, sellers see the money is secured, and it moves only when delivery is confirmed.",
    features: ["Held payments", "Delivery confirmation", "Milestone releases", "Refunds on non-delivery"],
    visual: <PayScreen />,
  },
  {
    id: "offer",
    title: "Agree on price and terms before anyone pays",
    align: "right",
    lead: "Every offer lives on one thread.",
    rest: "Counter until it's right. Once the buyer pays, the agreed terms lock so nobody can move the goalposts.",
    features: ["Alarina Offer", "Counter-offers", "Locked terms", "Shared timeline"],
    visual: <OfferScreen />,
  },
  {
    id: "platforms",
    title: "Put a trusted middle ground inside your marketplace",
    align: "left",
    lead: "Let your users trade with strangers.",
    rest: "Embed held payments, offers and dispute handling in your product, and we run the reviews for you.",
    features: ["Embedded checkout", "Volume pricing", "Dispute operations", "Reporting"],
    visual: <PlatformScreen />,
  },
];

export function FeatureRows() {
  return (
    <section className="features" aria-label="What Alarina does">
      {featureRows.map((row) => (
        <div className="feature" key={row.id} id={row.id} data-align={row.align}>
          <div className="page-grid">
            <Reveal as="h2" className="feature-title">
              {row.title}
            </Reveal>
          </div>

          <div className="page-grid feature-body">
            <div className="feature-glow" aria-hidden="true" />
            <Reveal className="feature-visual" delay={80}>
              {row.visual}
              <div className="feature-fade" aria-hidden="true" />
            </Reveal>
            <Reveal className="feature-side" delay={160}>
              <p className="feature-lead">
                <span>{row.lead}</span> {row.rest}
              </p>
              <ul className="feature-list">
                <li className="feature-list-label">Features</li>
                {row.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </Reveal>
          </div>
        </div>
      ))}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Protection cards ("when things go wrong")                           */
/* ------------------------------------------------------------------ */

function CardHeader({ title, text }: { title: string; text: string }) {
  return (
    <header className="ship-card-header">
      <p className="ship-card-title">{title}</p>
      <p className="ship-card-text">{text}</p>
    </header>
  );
}

function HeldCard() {
  const chips = ["Deposit · held", "Milestone 2 · held", "Final · released"];
  return (
    <Link href="/app" className="ship-card ship-card-peel">
      <div className="peel-under" aria-hidden="true">
        {chips.map((c, i) => (
          <span key={c} className="peel-chip" style={{ "--i": i } as CSSProperties}>
            {c}
          </span>
        ))}
      </div>
      <div className="peel-top">
        <CardHeader
          title="Payment held, not sent"
          text="The seller is paid after delivery, once the buyer confirms or a dispute is decided."
        />
      </div>
      <div className="peel-flap" aria-hidden="true" />
    </Link>
  );
}

const thread = [
  { side: "right", text: "Seller marked the order as delivered.\nTracking: GIG-88213", delay: 0 },
  { side: "left", text: "The screen has a crack.\nAdded links to 3 photos as evidence.", delay: 110 },
  { side: "right", text: "Reviewer: full refund to the buyer, including the fee.", delay: 220 },
];

function RecordCard() {
  return (
    <PulseOnHover className="ship-card-wrap">
      <Link href="/app" className="ship-card ship-card-chat">
        <div className="chat-stack" aria-hidden="true">
          {thread.map((m) => (
            <span
              key={m.text}
              className={`chat-bubble chat-${m.side}`}
              style={{ "--d": `${m.delay}ms` } as CSSProperties}
            >
              {m.text}
              <span className="chat-shine" />
            </span>
          ))}
        </div>
        <CardHeader
          title="A record of every step"
          text="Offers, payments, delivery notes and evidence, timestamped on one timeline."
        />
      </Link>
    </PulseOnHover>
  );
}

const evidence = [
  "09:12  Offer accepted · ₦210,000",
  "09:14  Payment held by Alarina",
  "13:40  Seller marked it as delivered",
  "13:41  Buyer opened a dispute",
  "15:02  Buyer added a link to photos",
  "16:30  Reviewer assigned",
  "Day 2  Decision: full refund",
  "Day 2  ₦213,150 refunded to buyer",
];

function DisputeCard() {
  return (
    <Link href="/app" className="ship-card ship-card-log">
      <div className="log-window" aria-hidden="true">
        <div className="log-scroll">
          {[...evidence, ...evidence].map((line, i) => (
            <span key={i} className="log-line">
              {line}
            </span>
          ))}
        </div>
      </div>
      <CardHeader
        title="Disputes with a real review"
        text="Either side can open a case and add evidence. A reviewer decides on the agreed terms, usually within 2 business days."
      />
    </Link>
  );
}

export function ProtectionSection() {
  return (
    <section className="block" id="protection">
      <div className="page-grid">
        <Reveal as="h2" className="block-title">
          Built for when things go wrong
        </Reveal>
      </div>
      <div className="ship-grid">
        <Reveal className="ship-cell ship-cell-7">
          <HeldCard />
        </Reveal>
        <Reveal className="ship-cell ship-cell-5" delay={100}>
          <RecordCard />
        </Reveal>
        <Reveal className="ship-cell ship-cell-12" delay={200}>
          <DisputeCard />
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Pricing                                                             */
/* ------------------------------------------------------------------ */

const plans = [
  {
    name: "Personal",
    price: "1.5%",
    unit: "per transaction",
    note: "Minimum ₦500, capped at ₦25,000. No monthly fee.",
    features: [
      "Unlimited offers and counter-offers",
      "Payment held until delivery is confirmed",
      "Dispute support",
      "Full transaction timeline",
    ],
    cta: { label: "Start a transaction", href: "/signup" },
    featured: true,
  },
  {
    name: "Business",
    price: "1%",
    unit: "per transaction",
    note: "For teams closing more than 20 deals a month.",
    features: ["Everything in Personal", "Team members", "Priority dispute review", "Exportable records"],
    cta: { label: "Get a demo", href: "/demo" },
  },
  {
    name: "Platforms",
    price: "Custom",
    unit: "",
    note: "For marketplaces that hold payments for their users.",
    features: ["Volume pricing", "Embedded offer and payment flows", "Dedicated support", "Reporting"],
    cta: { label: "Talk to our team", href: "/demo" },
  },
];

export function PricingSection() {
  return (
    <section className="block" id="pricing">
      <div className="page-grid">
        <Reveal as="h2" className="block-title">
          Pay only when a deal goes through
        </Reveal>
      </div>
      <div className="price-grid">
        {plans.map((p, i) => (
          <Reveal
            key={p.name}
            className={`price-card${p.featured ? " price-card-featured" : ""}`}
            delay={i * 90}
          >
            <h3>{p.name}</h3>
            <div className="price-figure">
              <strong>{p.price}</strong>
              {p.unit && <span>{p.unit}</span>}
            </div>
            <p className="price-note">{p.note}</p>
            <ul>
              {p.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <Link
              href={p.cta.href}
              className={`btn-pill ${p.featured ? "btn-pill-primary" : "btn-pill-secondary"}`}
            >
              {p.cta.label}
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* FAQ                                                                 */
/* ------------------------------------------------------------------ */

const faqs = [
  {
    q: "Who holds the money during a transaction?",
    a: "Alarina does. The buyer pays into Alarina, and the seller is paid when the buyer confirms delivery, when the buyer doesn't answer within 3 days of delivery, or when a dispute is decided for the seller.",
  },
  {
    q: "What can I use Alarina for?",
    a: "Freelance and agency work, second-hand goods, online purchases from people you don't know, and any deal where one side would otherwise have to pay or deliver first.",
  },
  {
    q: "What happens if the seller never delivers?",
    a: "Open a dispute from the transaction page. The payment stays on hold, both sides can add evidence, and if the work wasn't delivered as agreed you get all your money back, including our fee.",
  },
  {
    q: "Can we change the price after agreeing?",
    a: "No. The terms are locked as soon as both sides accept, so everyone knows what was promised. If something has to change before payment, cancel the deal and start a new one.",
  },
  {
    q: "How long do disputes take?",
    a: "A reviewer replies within 2 business days. Most cases are settled within a week once both sides have added their evidence.",
  },
];

export function FaqSection() {
  return (
    <section className="block" id="resources">
      <div className="page-grid faq-layout">
        <Reveal as="h2" className="block-title faq-title">
          Questions teams ask
        </Reveal>
        <Reveal className="faq-list" delay={100}>
          {faqs.map((f) => (
            <details key={f.q} className="faq-item">
              <summary>
                {f.q}
                <span className="faq-icon" aria-hidden="true" />
              </summary>
              <div className="faq-answer">
                <p>{f.a}</p>
              </div>
            </details>
          ))}
          <p className="faq-more">
            Want to see it working? <Link href="/app">Try the prototype</Link> with demo data, no
            sign-up needed.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Closing call to action                                              */
/* ------------------------------------------------------------------ */

export function CtaSection() {
  return (
    <section className="cta">
      <Reveal as="h2" className="cta-title">
        Close your next deal with a middle ground
      </Reveal>
      <Reveal className="cta-actions" delay={120}>
        <Link href="/signup" className="btn-pill btn-pill-primary btn-pill-lg">
          Start a transaction
        </Link>
        <Link href="/demo" className="btn-pill btn-pill-secondary btn-pill-lg cta-swap">
          <span className="cta-swap-a">Talk to our team</span>
          <span className="cta-swap-b" aria-hidden="true">
            Book a 20-min demo
          </span>
          <svg className="cta-arrow" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </Link>
      </Reveal>
    </section>
  );
}
