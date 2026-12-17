import { ArrowUpRight, ArrowUp } from "lucide-react";
import { contactEmail, footerNavigationLinks, footerSocialLinks } from "../../config/siteConfig";
import { getExternalLinkProps } from "../../utils/links";
import { Brand } from "./Navbar";

export function Footer({ settings }) {
  return (
    <footer className="site-footer">
      <div className="container-custom">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1.5fr]" data-reveal-group>
          <div><Brand /></div>
          <div>
            <h2>Ministry</h2>
            {footerNavigationLinks.map(({ href, label }) => <a key={label} href={href}>{label}</a>)}
            <a href="#give">Give &amp; Partner</a>
          </div>
          <div>
            <h2>Follow us</h2>
            {footerSocialLinks.map(({ label }) => {
              const href = settings[label.toLowerCase()];
              return <a key={label} href={href} {...getExternalLinkProps(href)}>{label} <ArrowUpRight size={13} /></a>;
            })}
          </div>
          <div>
            <h2>Get in touch</h2>
            <a href={"mailto:" + contactEmail}>{contactEmail}</a>
            <a href={settings.zoom} {...getExternalLinkProps(settings.zoom)}>Prayer on Zoom <ArrowUpRight size={13} /></a>
          </div>
        </div>
        <div className="footer-base" data-reveal>
          <span>&copy; {new Date().getFullYear()} Chosen Warriors Ministry</span>
          <a href="#admin">Admin</a>
          <button aria-label="Back to top" title="Back to top" onClick={() => window.scrollTo({ top: 0 })}><ArrowUp size={18} /></button>
        </div>
      </div>
    </footer>
  );
}
