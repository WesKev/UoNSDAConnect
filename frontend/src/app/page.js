import Link from "next/link";
import ScrollToTop from "./components/ScrollToTop";

const campuses = [
  {
    number: "01",
    name: "Chiromo Church",
    slug: "chiromo",
    description: "A church home for members worshipping and fellowshipping around Chiromo.",
    location: "Chiromo",
  },
  {
    number: "02",
    name: "Kenya Science Church",
    slug: "kenya-science",
    description: "A place to worship, grow spiritually and build meaningful Christian friendships.",
    location: "Kenya Science",
  },
  {
    number: "03",
    name: "Kikuyu Church",
    slug: "kikuyu",
    description: "A welcoming church community where members grow together in faith and service.",
    location: "Kikuyu",
  },
  {
    number: "04",
    name: "Lower Kabete Church",
    slug: "lower-kabete",
    description: "Connecting members through worship, fellowship, discipleship and mission.",
    location: "Lower Kabete",
  },
  {
    number: "05",
    name: "Main Church",
    slug: "main",
    description: "Part of the wider UoNSDA family, united in worship and service.",
    location: "Main Campus",
  },
  {
    number: "06",
    name: "Medical School Church",
    slug: "medical-school",
    description: "A spiritual home for the Medical School community and its members.",
    location: "Medical School",
  },
  {
    number: "07",
    name: "Parklands Church",
    slug: "parklands",
    description: "Growing together in Christ through worship, fellowship and outreach.",
    location: "Parklands",
  },
  {
    number: "08",
    name: "PUEA Church",
    slug: "puea",
    description: "A community of believers united by faith, fellowship and Christian service.",
    location: "PUEA",
  },
  {
    number: "09",
    name: "Upper Kabete Church",
    slug: "upper-kabete",
    description: "A church community committed to spiritual growth and sharing God's love.",
    location: "Upper Kabete",
  },
];

const churchLife = [
  {
    number: "01",
    title: "Worship",
    slug: "worship",
    description: "Gather together in praise, prayer and the study of God's Word.",
    accent: "uc-accent-blue",
  },
  {
    number: "02",
    title: "Prayer",
    slug: "prayer",
    description: "Building a stronger relationship with God through a life of prayer.",
    accent: "uc-accent-purple",
  },
  {
    number: "03",
    title: "Fellowship",
    slug: "fellowship",
    description: "Building friendships and finding a family away from home.",
    accent: "uc-accent-orange",
  },
  {
    number: "04",
    title: "Bible Study",
    slug: "bible-study",
    description: "Growing in biblical understanding and developing a deeper faith.",
    accent: "uc-accent-green",
  },
  {
    number: "05",
    title: "Mission",
    slug: "mission",
    description: "Sharing the love of Christ through outreach and Christian service.",
    accent: "uc-accent-red",
  },
];

const yearGroups = [
  {
    name: "Waldenses",
    description: "A community within our church family.",
  },
  {
    name: "Emeralds",
    description: "Growing together in faith and friendship.",
  },
  {
    name: "Waggoners",
    description: "Building connections and serving together.",
  },
  {
    name: "Berean",
    description: "Studying God's Word and growing spiritually.",
  },
];

const platformFeatures = [
  {
    number: "01",
    title: "Membership Management",
    description: "Organise member profiles, campus assignments, membership records and transfers in one place.",
    accent: "uc-feature-blue",
  },
  {
    number: "02",
    title: "Church Finance",
    description: "Support secure contributions, payment tracking, financial records and transparent reporting.",
    accent: "uc-feature-orange",
  },
  {
    number: "03",
    title: "Announcements",
    description: "Keep members informed with church-wide, campus and departmental announcements.",
    accent: "uc-feature-purple",
  },
  {
    number: "04",
    title: "Events and Attendance",
    description: "Discover church events, register for programmes and manage attendance.",
    accent: "uc-feature-green",
  },
  {
    number: "05",
    title: "Departments and Ministries",
    description: "Coordinate departmental activities, leadership, plans and communication.",
    accent: "uc-feature-red",
  },
  {
    number: "06",
    title: "Leadership and Administration",
    description: "Support church leadership with organised responsibilities, records and administration.",
    accent: "uc-feature-gold",
  },
];

export default function Home() {
  return (
    <main>
      {/* NAVIGATION */}
      <nav className="uc-navbar">
        <div className="uc-nav-container">
          <Link href="/" className="uc-brand">
            <span className="uc-brand-mark">9</span>

            <span className="uc-brand-text">
              <strong>UoNSDA Connect</strong>
              <small>Nine campuses. One church family.</small>
            </span>
          </Link>

          <div className="uc-nav-links">
            <Link href="#home" className="uc-nav-link">Home</Link>
            <Link href="#about" className="uc-nav-link">About</Link>
            <Link href="#campuses" className="uc-nav-link">Campuses</Link>
            <Link href="#church-life" className="uc-nav-link">Church Life</Link>
            <Link href="#platform" className="uc-nav-link">Platform</Link>
          </div>

          <div className="uc-nav-actions">
            <Link href="/login" className="uc-button-signin">
              Sign In
            </Link>

            <Link href="/register" className="uc-button-register">
              Register
            </Link>
          </div>
        </div>
      </nav>

      {/* HERO */}
      <section className="uc-hero" id="home">
        <div className="uc-hero-content">
          <span className="uc-hero-eyebrow">
            UNIVERSITY OF NAIROBI SEVENTH-DAY ADVENTIST CHURCH
          </span>

          <h1>
            Nine campuses.
            <br />
            <span>One church family.</span>
          </h1>

          <p className="uc-hero-tagline">
            Your Home far away from home
          </p>

          <p className="uc-hero-description">
            Wherever your campus journey takes you, you are part of one
            church family. Connect, worship, grow and serve together.
          </p>

          <div className="uc-hero-actions">
            <Link href="/register" className="uc-hero-primary">
              Join Our Church Family
            </Link>

            <Link href="#about" className="uc-hero-secondary">
              Discover UoNSDA
            </Link>
          </div>
        </div>

        <div className="uc-hero-visual">
          <div className="uc-hero-emblem">
            <span>9</span>
            <small>IN 1</small>
          </div>

          <div className="uc-hero-visual-caption">
            <strong>One church family.</strong>
            <span>United in Christ across nine campuses.</span>
          </div>
        </div>
      </section>

      {/* ABOUT */}
      <section className="uc-section uc-about-section" id="about">
        <div className="uc-section-container">
          <div className="uc-about-content">
            <span className="uc-section-eyebrow">WHO WE ARE</span>

            <h2>
              Nine campuses.
              <br />
              <span>One family in Christ.</span>
            </h2>

            <p>
              UoNSDA is a united church family serving the University of
              Nairobi community across nine campuses. We bring students,
              staff and members together through worship, fellowship,
              discipleship and mission.
            </p>

            <p>
              UoNSDA Connect brings our church family closer by making
              information, communication and church services easier to
              access.
            </p>

            <Link href="/about" className="uc-text-link">
              Learn more about us →
            </Link>
          </div>

          <div className="uc-about-highlight">
            <span className="uc-about-number">9</span>
            <h3>Campuses. One Church.</h3>
            <p>Anchored in Christ. Active in missions.</p>
          </div>
        </div>
      </section>

      {/* CAMPUSES */}
      <section className="uc-section uc-campus-section" id="campuses">
        <div className="uc-section-container">
          <div className="uc-section-heading">
            <span className="uc-section-eyebrow">OUR CHURCH FAMILY</span>

            <h2>
              Find your <span>campus church.</span>
            </h2>

            <p>
              Nine campus churches, united in one UoNSDA family.
              Explore your campus community.
            </p>
          </div>

          <div className="uc-campus-grid">
            {campuses.map((campus) => (
              <article className="uc-campus-card" key={campus.slug}>
                <div className="uc-campus-card-top">
                  <span className="uc-campus-number">{campus.number}</span>
                  <span className="uc-campus-location">{campus.location}</span>
                </div>

                <h3>{campus.name}</h3>
                <p>{campus.description}</p>

                <Link
                  href={`/campuses/${campus.slug}`}
                  className="uc-campus-link"
                >
                  Explore UoNSDA {campus.name} →
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* CHURCH LIFE */}
      <section className="uc-section uc-church-life-section" id="church-life">
        <div className="uc-section-container">
          <div className="uc-section-heading">
            <span className="uc-section-eyebrow">LIFE TOGETHER</span>

            <h2>
              Experience <span>church life.</span>
            </h2>

            <p>
              Faith is more than attending a service. Discover the
              different ways we worship, grow, connect and serve.
            </p>
          </div>

          <div className="uc-life-grid">
            {churchLife.map((activity) => (
              <article
                className={`uc-activity-card ${activity.accent}`}
                key={activity.slug}
              >
                <span className="uc-life-number">{activity.number}</span>
                <h3>{activity.title}</h3>
                <p>{activity.description}</p>

                <Link
                  href={`/church-life/${activity.slug}`}
                  className="uc-life-link"
                >
                  Discover {activity.title} →
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* YEAR GROUPS */}
      <section className="uc-section uc-year-section" id="year-groups">
        <div className="uc-section-container">
          <div className="uc-section-heading">
            <span className="uc-section-eyebrow">BELONGING TOGETHER</span>

            <h2>
              Find your <span>Year Group.</span>
            </h2>

            <p>
              Connect with fellow members, build friendships and grow
              together in your church family.
            </p>
          </div>

          <div className="uc-year-grid">
            {yearGroups.map((group) => (
              <article className="uc-year-card" key={group.name}>
                <h3>{group.name}</h3>
                <p>{group.description}</p>
              </article>
            ))}
          </div>

          <div className="uc-year-action">
            <Link href="/year-groups" className="uc-year-button">
              Explore All Year Groups →
            </Link>
          </div>
        </div>
      </section>

      {/* PLATFORM FEATURES */}
      <section className="uc-section uc-platform-section" id="platform">
        <div className="uc-section-container">
          <div className="uc-section-heading">
            <span className="uc-section-eyebrow">ONE CONNECTED CHURCH</span>

            <h2>
              Everything connected.
              <br />
              <span>Everyone included.</span>
            </h2>

            <p>
              UoNSDA Connect makes church administration and
              communication more accessible across our nine campuses.
            </p>
          </div>

          <div className="uc-feature-grid">
            {platformFeatures.map((feature) => (
              <article
                className={`uc-feature-card ${feature.accent}`}
                key={feature.number}
              >
                <span className="uc-feature-number">{feature.number}</span>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* CALL TO ACTION */}
      <section className="uc-cta" id="contact">
        <div className="uc-cta-content">
          <span className="uc-section-eyebrow">
            YOUR CHURCH. YOUR FAMILY.
          </span>

          <h2>
            Wherever you are,
            <br />
            <span>you belong here.</span>
          </h2>

          <p>
            Become part of the UoNSDA Connect community.
            Connect with your campus church and stay connected
            to the wider church family.
          </p>

          <Link href="/register" className="uc-cta-button">
            Join UoNSDA Connect →
          </Link>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="uc-footer">
        <div className="uc-footer-container">
          <div className="uc-footer-brand">
            <Link href="/" className="uc-brand">
              <span className="uc-brand-mark">9</span>

              <span className="uc-brand-text">
                <strong>UoNSDA Connect</strong>
                <small>Nine campuses. One church family.</small>
              </span>
            </Link>

            <p>Your Home far away from home</p>
          </div>

          <div className="uc-footer-links">
            <Link href="#about">About</Link>
            <Link href="#campuses">Campuses</Link>
            <Link href="#church-life">Church Life</Link>
            <Link href="#platform">Platform</Link>
            <Link href="/login">Sign In</Link>
            <Link href="/register">Register</Link>
          </div>

          <div className="uc-footer-bottom">
            <p>
              © {new Date().getFullYear()} UoNSDA Connect.
              All rights reserved.
            </p>

            <p>Anchored in Christ. Active in missions.</p>
          </div>
        </div>
      </footer>

      {/* FLOATING SCROLL-TO-TOP BUTTON */}
      <ScrollToTop />
    </main>
  );
}