import { ArrowUpRight, Instagram } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function Footer() {
  return <footer className="footer">
    <div className="footer-main">
      <div className="footer-brand"><Link className="wordmark footer-mark" to="/">stillform<span>®</span></Link><p>Everyday pieces, made to feel like yours.<br/>Thoughtful menswear, designed in India.</p><a className="social-link" href="https://instagram.com" target="_blank" rel="noreferrer">Instagram <Instagram size={15}/></a></div>
      <div className="footer-col"><p className="footer-label">EXPLORE</p><Link to="/collections/full-sleeve">Full sleeve</Link><Link to="/collections/half-sleeve">Half sleeve</Link><a href="/#new-arrivals">New arrivals</a><a href="/#best-sellers">Best sellers</a></div>
      <div className="footer-col"><p className="footer-label">HERE TO HELP</p><a href="mailto:hello@stillform.in">Contact us</a><Link to="/faq">FAQs</Link><Link to="/shipping">Shipping & returns</Link><Link to="/account">My account</Link></div>
      <div className="footer-news"><p className="footer-label">NOTES FROM US</p><h3>Good things,<br/>now and then.</h3><p>New collections and thoughtful things, only when we have something to say.</p><form onSubmit={e => {e.preventDefault(); alert('Thank you for signing up — newsletter signup is a frontend preview for now.')}}><input type="email" placeholder="Your email address" aria-label="Email address" required/><button aria-label="Subscribe"><ArrowUpRight size={18}/></button></form></div>
    </div>
    <div className="footer-bottom"><span>© 2026 STILLFORM STUDIO</span><span>MADE WITH INTENTION IN INDIA</span><div><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link></div></div>
  </footer>
}
