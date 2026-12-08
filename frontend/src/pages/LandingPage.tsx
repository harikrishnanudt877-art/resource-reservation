import { motion } from 'framer-motion'
import {
  ArrowRight, ArrowUpRight, Building2, CalendarCheck2, Command,
  GraduationCap, Headphones, MapPin, ShieldCheck, Sparkles, Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'

const categories = [
  { title: 'Study spaces', detail: 'Quiet corners & collaborative zones', icon: GraduationCap, tone: 'lavender' },
  { title: 'Meeting rooms', detail: 'Spaces to bring ideas together', icon: Users, tone: 'mint' },
  { title: 'Auditoriums', detail: 'Make room for a bigger audience', icon: Building2, tone: 'peach' },
  { title: 'Labs & equipment', detail: 'Tools for work that moves you', icon: Headphones, tone: 'blue' },
]

export function LandingPage() {
  return (
    <div className="landing-page">
      <header className="landing-nav">
        <Link to="/" className="brand"><span className="brand-mark"><Command size={17} strokeWidth={2.5} /></span><span>campus<span className="brand-light">sphere</span></span></Link>
        <nav className="landing-links"><a href="#how-it-works">How it works</a><a href="#spaces">Explore spaces</a><a href="#about">About</a></nav>
        <div className="landing-actions"><Link className="nav-login" to="/login">Log in</Link><Link className="button button-primary button-small" to="/register">Get started <ArrowRight size={15} /></Link></div>
      </header>

      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <motion.div className="hero-kicker" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}><Sparkles size={14} /> YOUR CAMPUS, IN SYNC</motion.div>
            <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }}>Make space for<br /><span>what’s next.</span></motion.h1>
            <p className="hero-description">The campus resource platform that brings your spaces, people and plans together — so great work can happen anywhere.</p>
            <div className="hero-buttons"><Link to="/register" className="button button-primary">Find your space <ArrowRight size={17} /></Link><a className="button button-secondary" href="#how-it-works">See how it works <ArrowUpRight size={16} /></a></div>
            <div className="hero-proof"><span className="proof-symbol"><Users size={18} /></span><p><b>Built for campus life</b><br />One simple place to make it happen</p></div>
          </div>
          <motion.div className="hero-visual" initial={{ opacity: 0, scale: .97 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: .12, duration: .45 }}>
            <div className="hero-photo" role="img" aria-label="Modern university collaboration space" />
            <div className="visual-shade" />
            <div className="hero-floating-card booking-card">
              <span className="mini-icon mint"><CalendarCheck2 size={17} /></span><div><b>Find your next space</b><small>Rooms, labs and gathering spaces</small></div>
            </div>
            <div className="hero-floating-card availability-card">
              <span className="availability-dot" /><div><b>Spaces for every purpose</b><small>Explore resources across your campus</small></div>
            </div>
            <div className="photo-caption"><MapPin size={14} /> YOUR CAMPUS</div>
          </motion.div>
        </section>

        <section className="trust-strip" id="about"><span>MADE FOR THE WAY CAMPUS WORKS</span><div><b>Learning</b><b>Research</b><b>Community</b><b>Campus life</b></div></section>

        <section className="feature-section" id="how-it-works">
          <div className="section-intro"><p className="eyebrow">LESS FRICTION. MORE FLOW.</p><h2>Campus logistics,<br /><span>beautifully simplified.</span></h2><p>From the first search to the final check-in, your campus resources are right where you need them.</p></div>
          <div className="feature-grid">
            <article className="feature-card"><span className="feature-icon lavender"><MapPin size={19} /></span><h3>Find your fit</h3><p>Discover the right room, lab or gathering space with thoughtful filters and real-time availability.</p><span className="feature-number">01</span></article>
            <article className="feature-card"><span className="feature-icon mint"><CalendarCheck2 size={19} /></span><h3>Book in a moment</h3><p>See open time slots, reserve what you need and keep every upcoming booking in one place.</p><span className="feature-number">02</span></article>
            <article className="feature-card"><span className="feature-icon peach"><ShieldCheck size={19} /></span><h3>Make it work for all</h3><p>Clear policies, role-aware access and helpful notifications keep your campus moving smoothly.</p><span className="feature-number">03</span></article>
          </div>
        </section>

        <section className="category-section" id="spaces">
          <div className="section-heading-row"><div><p className="eyebrow">ROOM FOR EVERY IDEA</p><h2>Explore campus spaces</h2></div><Link to="/login" className="text-link">Browse all resources <ArrowRight size={16} /></Link></div>
          <div className="category-grid">{categories.map(({ title, detail, icon: Icon, tone }) => <Link to="/login" key={title} className="category-card"><span className={`category-icon ${tone}`}><Icon size={20} /></span><div><h3>{title}</h3><p>{detail}</p></div><ArrowUpRight size={17} className="category-arrow" /></Link>)}</div>
        </section>

        <section className="landing-cta"><div className="cta-pattern" /><div><p className="eyebrow">YOUR NEXT GREAT SESSION STARTS HERE</p><h2>Find the space.<br /><span>Make it yours.</span></h2><p>Bring your campus plans into focus with one easy-to-use home base.</p><Link to="/register" className="button button-light">Get started <ArrowRight size={16} /></Link></div><div className="cta-orbit"><div className="orbit-ring ring-one" /><div className="orbit-ring ring-two" /><span><Command size={32} /></span></div></section>
      </main>

      <footer className="landing-footer"><Link to="/" className="brand"><span className="brand-mark"><Command size={16} /></span><span>campus<span className="brand-light">sphere</span></span></Link><p>Thoughtful spaces. Better campus days.</p><div><a href="#about">About</a><span>© {new Date().getFullYear()} CampusSphere</span></div></footer>
    </div>
  )
}
