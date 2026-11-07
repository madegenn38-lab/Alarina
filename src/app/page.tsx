
const companies = [
  "Meta",
  "DOORDASH",
  "OpenAI",
  "SPACEX",
  "The Weather Company",
  "Polymarket",
];

function BridgeMark() {
  return (
    <div className="bridge-mark" aria-label="Alarina bridge symbol">
      <svg
        viewBox="0 0 320 220"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="bridge-gradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#171717" />
            <stop offset="100%" stopColor="#526b8c" />
          </linearGradient>
        </defs>

        {/* Two sides of a transaction */}
        <circle cx="36" cy="110" r="10" fill="#171717" />
        <circle cx="284" cy="110" r="10" fill="#171717" />

        {/* Connecting bridge */}
        <path
          d="M46 110 H105 L160 48 L215 110 H274"
          fill="none"
          stroke="url(#bridge-gradient)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M105 110 L160 172 L215 110"
          fill="none"
          stroke="url(#bridge-gradient)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Central connection */}
        <circle cx="160" cy="110" r="13" fill="#171717" />
        <circle cx="160" cy="110" r="5" fill="white" />
      </svg>
    </div>
  );
}

function CompanyStrip() {
  return (
    <div className="company-strip" aria-label="Company names">
      <div className="company-track">
        {[...companies, ...companies].map((company, index) => (
          <div className="company-name" key={`${company}-${index}`}>
            {company === "The Weather Company" ? (
              <span className="weather-name">
                The <strong>Weather</strong>
                <br />
                Company
              </span>
            ) : (
              company
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function OverviewSection() {
  return (
    <section className="overview-section" id="products">
      <div className="overview-heading">
        <span className="overview-eyebrow">THE ALARINA EXPERIENCE</span>

        <h2>
          A clearer way to move
          <br />
          every deal forward.
        </h2>

        <p>
          From the first agreement to the final delivery,
          keep every part of your transaction organised
          in one place.
        </p>
      </div>

      <div className="overview-dashboard">
        <div className="dashboard-topbar">
          <div className="dashboard-brand">
            <span className="dashboard-brand-mark">A</span>
            <span>Alarina</span>
          </div>

          <span className="dashboard-status">
            ● Transaction active
          </span>
        </div>

        <div className="dashboard-content">
          <div className="dashboard-label">TRANSACTION WORKSPACE</div>

          <h3>Website redesign</h3>
          <p className="dashboard-description">
            A shared space for buyers and sellers.
          </p>

          <div className="dashboard-parties">
            <div>
              <span>BUYER</span>
              <strong>Alex Morgan</strong>
            </div>
            <div>
              <span>SELLER</span>
              <strong>Studio North</strong>
            </div>
          </div>

          <div className="dashboard-progress">
            <div className="progress-heading">
              <strong>Transaction progress</strong>
              <span>2 of 3 steps</span>
            </div>

            <div className="progress-line">
              <span />
            </div>

            <div className="progress-steps">
              <div>
                <span className="step-complete">✓</span>
                <p>Terms agreed</p>
              </div>

              <div>
                <span className="step-active">2</span>
                <p>Work in progress</p>
              </div>

              <div>
                <span className="step-pending">3</span>
                <p>Final delivery</p>
              </div>
            </div>
          </div>
        </div>

        <div className="dashboard-footer">
          <span>Agreement and progress, all in one place.</span>
          <span>Protected by Alarina</span>
        </div>
      </div>

      <span className="overview-disclaimer">
        Illustrative product interface — not a live transaction.
      </span>
    </section>
  );
}


export default function Home() {
  return (
    <main className="homepage">
      <nav className="navbar">
        <div className="nav-left">
          <a href="/" className="brand" aria-label="Alarina home">
            <span className="brand-mark">A</span>
          </a>

          <div className="nav-links">
            <a href="#products">Products <span>⌄</span></a>
            <a href="#resources">Resources <span>⌄</span></a>
            <a href="#enterprise">Enterprise</a>
            <a href="#pricing">Pricing</a>
          </div>
        </div>

        <div className="nav-actions">
          <a href="#demo" className="nav-button nav-button-light">
            Get a Demo
          </a>
          <a href="#login" className="nav-button nav-button-light">
            Log In
          </a>
          <a href="#signup" className="nav-button nav-button-dark">
            Sign Up
          </a>
        </div>
      </nav>

      <section className="hero">
        <div className="hero-copy">
          <h1>A trusted middle ground for every deal.</h1>

          <div className="hero-actions">
            <a href="#signup" className="primary-button">
              Start a transaction
            </a>
            <a href="#how-it-works" className="secondary-button">
              How it works
            </a>
          </div>
        </div>

        <div className="hero-visual">
          <BridgeMark />
        </div>

        <div className="hero-benefits">
          <p>For buying and selling with confidence</p>
          <p>To agree on terms and track fulfilment</p>
          <p>With evidence and support when things go wrong</p>
        </div>
      </section>

      <CompanyStrip />
      <OverviewSection />
    </main>
  );
}
