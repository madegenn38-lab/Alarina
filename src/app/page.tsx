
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
    </main>
  );
}
