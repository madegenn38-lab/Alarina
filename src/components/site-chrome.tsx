import Link from "next/link";
import { ScrollHeader } from "@/components/motion";

export function BrandMark({ size = 22 }: { size?: number }) {
  // Two halves of a deal meeting in a held centre: our own mark.
  return (
    <svg
      className="brand-glyph"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M3 18 L10 5 L12 9 L7 18 Z" fill="currentColor" />
      <path d="M21 18 L14 5 L12 9 L17 18 Z" fill="currentColor" opacity="0.55" />
      <rect x="10" y="13" width="4" height="4" rx="1" fill="currentColor" />
    </svg>
  );
}

const menus = [
  {
    label: "Products",
    items: [
      { title: "Alarina Pay", text: "Hold payment until delivery is confirmed.", href: "/#pay" },
      { title: "Alarina Offer", text: "Negotiate price and terms on one thread.", href: "/#offer" },
      { title: "Dispute support", text: "Evidence, review and a fair decision.", href: "/#protection" },
      { title: "Alarina for Platforms", text: "Escrow inside your marketplace.", href: "/#platforms" },
    ],
  },
  {
    label: "Resources",
    items: [
      { title: "How it works", text: "Four steps from handshake to payout.", href: "/#how-it-works" },
      { title: "FAQ", text: "Who holds the money, and what if it goes wrong.", href: "/#resources" },
      { title: "Try the prototype", text: "Explore a deal with demo data.", href: "/app" },
    ],
  },
];

export function SiteNav() {
  return (
    <ScrollHeader className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="brand" aria-label="Alarina home">
          <BrandMark />
          <span className="brand-word">Alarina</span>
        </Link>

        <nav className="nav-links" aria-label="Main">
          {menus.map((menu) => (
            <div className="nav-dropdown" key={menu.label}>
              <button type="button" className="nav-link" aria-haspopup="true">
                {menu.label}
                <svg className="nav-chevron" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </button>
              <div className="nav-panel">
                <div className="nav-panel-inner">
                  {menu.items.map((item) => (
                    <Link key={item.title} href={item.href} className="nav-panel-item">
                      <strong>{item.title}</strong>
                      <span>{item.text}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          ))}
          <Link href="/#platforms" className="nav-link">
            Enterprise
          </Link>
          <Link href="/#pricing" className="nav-link">
            Pricing
          </Link>
        </nav>

        <div className="nav-actions">
          <Link href="/demo" className="btn-pill btn-pill-secondary btn-pill-sm nav-demo">
            Get a Demo
          </Link>
          <Link href="/login" className="btn-pill btn-pill-secondary btn-pill-sm">
            Log In
          </Link>
          <Link href="/signup" className="btn-pill btn-pill-primary btn-pill-sm">
            Sign Up
          </Link>
        </div>
      </div>
      <div className="nav-dim" aria-hidden="true" />
    </ScrollHeader>
  );
}

const footerColumns = [
  {
    title: "Products",
    links: [
      { label: "Alarina Pay", href: "/#pay" },
      { label: "Alarina Offer", href: "/#offer" },
      { label: "Dispute support", href: "/#protection" },
      { label: "Platforms", href: "/#platforms" },
    ],
  },
  {
    title: "Use cases",
    links: [
      { label: "Freelance work", href: "/#pay" },
      { label: "Second-hand goods", href: "/#pay" },
      { label: "Agency projects", href: "/#offer" },
      { label: "Marketplaces", href: "/#platforms" },
    ],
  },
  {
    title: "Learn",
    links: [
      { label: "How it works", href: "/#how-it-works" },
      { label: "Pricing", href: "/#pricing" },
      { label: "FAQ", href: "/#resources" },
      { label: "Try the prototype", href: "/app" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "Get a demo", href: "/demo" },
      { label: "Log in", href: "/login" },
      { label: "Sign up", href: "/signup" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <nav className="footer-grid" aria-label="Footer">
          {footerColumns.map((col) => (
            <div className="footer-col" key={col.title}>
              <h2>{col.title}</h2>
              <ul>
                {col.links.map((l) => (
                  <li key={l.label}>
                    <Link href={l.href}>{l.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="footer-bottom">
          <Link href="/" className="footer-logo" aria-label="Alarina home">
            <BrandMark size={20} />
          </Link>
          <span className="footer-status">
            <span className="footer-status-dot" /> Prototype. Product screens use illustrative data.
          </span>
          <span className="footer-copy">© 2026 Alarina</span>
        </div>
      </div>
    </footer>
  );
}
