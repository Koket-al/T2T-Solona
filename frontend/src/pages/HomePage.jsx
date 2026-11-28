import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { motion, useScroll, useTransform } from "framer-motion";
import {
  Leaf, ArrowRight, Factory, ShoppingBag, Trophy, Banknote,
  ScanLine, Gift, Award, Coins, Smartphone, CheckCircle2, ShieldCheck,
  TrendingUp, Users, Globe2, Recycle, Eye
} from "lucide-react";
import "./HomePage.css";

export default function HomePage() {
  const { isAuthenticated } = useAuthStore();
  const navigate = useNavigate();
  const { scrollYProgress } = useScroll();
  const heroOpacity = useTransform(scrollYProgress, [0, 0.2], [1, 0.4]);

  // Animated counters for social proof
  const [stats, setStats] = useState({ bottles: 0, users: 0, bins: 0 });
  const statsRef = useRef(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        const targets = { bottles: 42500, users: 5000, bins: 100 };
        const start = performance.now();
        const tick = (now) => {
          const p = Math.min((now - start) / 1500, 1);
          const eased = 1 - Math.pow(1 - p, 3);
          setStats({
            bottles: Math.round(targets.bottles * eased),
            users: Math.round(targets.users * eased),
            bins: Math.round(targets.bins * eased),
          });
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      { threshold: 0.4 }
    );
    if (statsRef.current) observer.observe(statsRef.current);
    return () => observer.disconnect();
  }, []);

  const fmt = (n) => n.toLocaleString("en-US");

  const fadeUp = {
    initial: { opacity: 0, y: 24 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: "-80px" },
    transition: { duration: 0.6, ease: "easeOut" },
  };

  const steps = [
    {
      icon: Factory, color: "red", tag: "STEP 01", title: "Factory Setup",
      body: "The factory creates a unique 8-digit code (cap and body) for every bottle, with the batch details printed on it. Setting up T2T is completely free.",
      quote: "Every bottle gets its own digital ID.",
    },
    {
      icon: Eye, color: "blue", tag: "STEP 02", title: "Check Before You Drink",
      body: "Type in the Cap Code to see the official safety info for that bottle — always free. This helps you avoid fake products.",
      quote: "Know what you drink. Trust the check.",
    },
    {
      icon: Gift, color: "gold", tag: "STEP 03", title: "Earn Points",
      body: "After you drink, type in the Cap Code again. Points are added to your wallet right away. It is fast, free, and rewards you every time.",
      quote: "Drink, scan, earn. It is that simple.",
    },
    {
      icon: ScanLine, color: "green", tag: "STEP 04", title: "Smart Bin",
      body: "The bin's camera uses AI vision to confirm it is a real plastic bottle — any brand works. Once confirmed, enter the Body Code and earn an extra reward.",
      quote: "The bin sees the bottle. The planet says thanks.",
    },
    {
      icon: ShoppingBag, color: "red", tag: "STEP 05", title: "Shop",
      body: "Use your T2T tokens to buy real Coca-Cola products, T-shirts, and movie tickets.",
      quote: "Your recycling buys real things.",
    },
    {
      icon: Award, color: "gold", tag: "STEP 06", title: "Big Lottery",
      body: "Buy tickets with T2T tokens for a chance to win a car, a house, or a motorbike. Every ticket helps the system grow.",
      quote: "Trash really can turn into treasure.",
    },
    {
      icon: Coins, color: "green", tag: "STEP 07", title: "Get T2T Tokens",
      body: "Turn your points into T2T (CODA) SPL tokens on Solana Devnet — directly in your Phantom wallet or T2T account.",
      quote: "Your points become real tokens. Any time.",
    },
  ];

  return (
    <div className="t2t-landing">
      {/* ── NAV ─────────────────────────────────────────── */}
      <nav className="t2t-nav">
        <div className="nav-container">
          <div className="t2t-brand-mark">
            <span className="mark">T2T</span>
            <span className="sub">TECHNOLOGIES</span>
          </div>
          <div className="nav-links">
            <a href="#about" className="nav-item-link">Our Goal</a>
            <a href="#lifecycle" className="nav-item-link">How It Works</a>
            {isAuthenticated ? (
              <Link to="/" className="btn-primary-green">DASHBOARD</Link>
            ) : (
              <Link to="/login" className="btn-primary-green">GET STARTED</Link>
            )}
          </div>
        </div>
      </nav>

      {/* ── HERO ────────────────────────────────────────── */}
      <motion.header className="hero-section" style={{ opacity: heroOpacity }}>
        <div className="hero-container">
          <motion.div
            className="hero-text"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: "easeOut" }}
          >
            <div className="badge-wrapper">
              <span className="badge badge-gold">
                <Coins size={13} /> EARN T2T TOKENS
              </span>
              <span className="badge badge-green">
                <Leaf size={13} /> MADE IN ETHIOPIA
              </span>
            </div>

            <h1 className="hero-title">
              Turn trash into{" "}
              <span className="text-accent">real tokens</span>
            </h1>

            <p className="hero-subtitle">
              Every plastic bottle you recycle earns you{" "}
              <strong>points</strong>. Turn them into T2T tokens and spend them
              in the shop and the lottery — no bank account needed.{" "}
              <span className="highlight">7 steps from bottle to token.</span>
            </p>

            <div className="hero-btns">
              <button onClick={() => navigate("/signup")} className="btn-primary-green">
                Get your free T2T-ID <ArrowRight size={17} />
              </button>
              <a href="#lifecycle" className="btn-outline-slate">See how it works</a>
            </div>

            <div className="hero-trust-row">
              <div className="trust-item"><ShieldCheck size={15} /> Checked by the government</div>
              <div className="trust-item"><Smartphone size={15} /> No crypto wallet needed</div>
              <div className="trust-item"><CheckCircle2 size={15} /> Free to start</div>
            </div>
          </motion.div>

          {/* Hero visual — clean ID card */}
          <motion.div
            className="hero-visual"
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.15, ease: "easeOut" }}
          >
            <motion.div
              className="id-card"
              animate={{ y: [0, -12, 0] }}
              transition={{ repeat: Infinity, duration: 6, ease: "easeInOut" }}
            >
              <div className="id-card-header">
                <span className="pill-soft-green"><span className="pulse-dot" /> T2T TOKEN LIVE</span>
              </div>
              <p className="id-label">YOUR DIGITAL ID</p>
              <h2 className="id-value">T2T-PROTOCOL</h2>

              <div className="id-stats">
                <div>
                  <p>BOTTLES RECYCLED</p>
                  <span>42.5K</span>
                </div>
                <div>
                  <p>T2T TOKENS EARNED</p>
                  <span className="gold">1.2M</span>
                </div>
              </div>

              <div className="id-footer">
                <Recycle size={16} />
                <span>Verifiable SPL tokens on Solana Devnet</span>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </motion.header>

      {/* ── SOCIAL PROOF STRIP ──────────────────────────── */}
      <section className="proof-strip" ref={statsRef}>
        <div className="proof-inner">
          <div className="proof-item">
            <TrendingUp size={26} className="proof-icon red" />
            <span className="proof-num">{fmt(stats.bottles)}+</span>
            <span className="proof-label">bottles scanned</span>
          </div>
          <div className="proof-item">
            <Users size={26} className="proof-icon gold" />
            <span className="proof-num">{fmt(stats.users)}+</span>
            <span className="proof-label">people recycling</span>
          </div>
          <div className="proof-item">
            <Globe2 size={26} className="proof-icon green" />
            <span className="proof-num">{fmt(stats.bins)}+</span>
            <span className="proof-label">smart bins placed</span>
          </div>
        </div>
      </section>

      {/* ── VISION ──────────────────────────────────────── */}
      <section id="about" className="vision-section">
        <motion.div {...fadeUp} className="section-header">
          <span className="badge badge-green"><Leaf size={13} /> OUR GOAL</span>
          <h2>Recycling is broken. <span className="text-accent">We fixed it.</span></h2>
          <p className="vision-text">
            In Ethiopia, millions of plastic bottles end up in landfills or rivers —
            worthless to the people who collect them. <strong>T2T Technologies</strong>{" "}
            gives every bottle a digital ID and every recycler real tokens. Suddenly, picking up
            trash becomes a real income you can spend in the shop and the lottery.
          </p>
        </motion.div>
      </section>

      {/* ── 7-STEP PROTOCOL ─────────────────────────────── */}
      <section id="lifecycle" className="features-section">
        <div className="section-header">
          <span className="badge badge-gold"><Recycle size={13} /> HOW T2T WORKS</span>
          <h2>From factory <span className="text-accent">to your pocket</span></h2>
          <p className="section-sub">Seven simple steps. One big change. Your money grows one bottle at a time.</p>
        </div>

        <div className="cards-container">
          {steps.map((s, i) => (
            <motion.div
              key={s.tag}
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: (i % 3) * 0.08 }}
              className={`feature-card ${i === 6 ? "full-width" : ""}`}
            >
              <div className={`feature-icon-wrap ${s.color}`}>
                <s.icon size={24} />
              </div>
              <div>
                <span className="step-tag">{s.tag}</span>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
                <p className="step-quote">"{s.quote}"</p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── TECH PILLARS ────────────────────────────────── */}
      <section className="tech-section">
        <div className="section-header">
          <h2>Built on strong foundations</h2>
        </div>
        <div className="tech-container">
          <motion.div {...fadeUp} className="tech-box">
            <Coins className="text-btc" size={34} />
            <h4>Real digital tokens</h4>
            <p>T2T (CODA) tokens are real SPL tokens on Solana Devnet. Your verified recycling always mints verifiable rewards.</p>
          </motion.div>
          <motion.div {...fadeUp} className="tech-box">
            <Smartphone className="text-blue" size={34} />
            <h4>Easy to use</h4>
            <p>No crypto wallets, no confusing setup. Just your T2T-ID. The blockchain works quietly in the background — you just recycle.</p>
          </motion.div>
          <motion.div {...fadeUp} className="tech-box">
            <CheckCircle2 className="text-green" size={34} />
            <h4>Government approved</h4>
            <p>Approved by the Conformity Assessment Enterprise. Every product ID is trusted by regulators and brands.</p>
          </motion.div>
        </div>
      </section>

      {/* ── FINAL CTA ───────────────────────────────────── */}
      <section className="cta-section">
        <motion.div {...fadeUp}>
          <h2 className="cta-title">Join us today</h2>
          <p className="cta-sub">
            Join thousands of Ethiopians turning plastic waste into real money.
            Get your free T2T-ID and start earning today.
          </p>
          <button onClick={() => navigate("/signup")} className="btn-primary-green btn-lg">
            Create your free T2T-ID <ArrowRight size={18} />
          </button>
        </motion.div>
      </section>

      {/* ── FOOTER ──────────────────────────────────────── */}
      <footer className="landing-footer">
        <div className="footer-content">
          <div className="t2t-brand-mark">
            <span className="mark">T2T</span>
            <span className="sub">TECHNOLOGIES</span>
          </div>
          <p className="footer-tag">Building recycling that pays. Ethiopia 2026.</p>
          <div className="pill-soft-green"><span className="pulse-dot" /> T2T TOKEN LIVE</div>
        </div>
      </footer>
    </div>
  );
}
