import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, Menu, X } from "lucide-react";
import { navigationItems } from "../../config/siteConfig";

export function Brand() {
  return (
    <a className="brand" href="#home" aria-label="Chosen Warriors Ministry home">
      <span className="monogram" aria-hidden="true">C<span>W</span></span>
      <span className="wordmark">Chosen Warriors<small>M I N I S T R Y</small></span>
    </a>
  );
}

export function Navbar({ route = "home" }) {
  const [mobile, setMobile] = useState(false);
  const [dropdown, setDropdown] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const toggle = useRef(null);
  const header = useRef(null);

  function closeMenus() {
    setMobile(false);
    setDropdown("");
  }

  useEffect(() => {
    const scroll = () => setScrolled(window.scrollY > 30);
    const outside = (event) => {
      if (!header.current?.contains(event.target)) closeMenus();
    };
    scroll();
    window.addEventListener("scroll", scroll, { passive: true });
    document.addEventListener("pointerdown", outside);
    window.addEventListener("hashchange", closeMenus);
    return () => {
      window.removeEventListener("scroll", scroll);
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("hashchange", closeMenus);
    };
  }, []);

  return (
    <header ref={header} className={"masthead" + (mobile || scrolled ? " solid" : "")}
      onClick={(event) => { if (event.target.closest("a")) closeMenus(); }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          if (mobile) toggle.current.focus();
          else header.current.querySelector('[aria-expanded="true"]')?.focus();
          closeMenus();
        }
      }}>
      <div className="nav-inner">
        <Brand />
        <nav className="desktop-links" aria-label="Primary navigation">
          {navigationItems.map(({ label, href, children }) => {
            const current = "#" + route === href || children?.some((child) => child.href === "#" + route);
            return (
              <div className="nav-item" key={href}
                onMouseEnter={() => { if (children) setDropdown(label); }} onMouseLeave={() => setDropdown("")}
                onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDropdown(""); }}>
                <a className={current ? "active" : ""} aria-current={current ? "page" : undefined} href={href}>{label}</a>
                {children && <>
                  <button type="button" aria-label={label + " menu"} aria-expanded={dropdown === label}
                    onClick={(event) => setDropdown(dropdown === label && !event.detail ? "" : label)}>
                    <ChevronDown size={14} />
                  </button>
                  <div className={"submenu" + (dropdown === label ? " open" : "")}>
                    {children.map((item) => <a key={item.href} href={item.href}>{item.label}</a>)}
                  </div>
                </>}
              </div>
            );
          })}
        </nav>
        <a href="#contact" className="nav-action">Join Us <ArrowUpRight size={17} /></a>
        <button className="menu-toggle" ref={toggle} aria-label="Toggle menu" aria-expanded={mobile} onClick={() => setMobile(!mobile)}>
          {mobile ? <X /> : <Menu />}
        </button>
      </div>
      {mobile && <nav aria-label="Mobile navigation" className="mobile-links">
        {navigationItems.map(({ href, label, children }) => (
          <div key={href}>
            <a href={href}>{label}</a>
            {children?.map((item) => <a className="child" key={item.href} href={item.href}>{item.label}</a>)}
          </div>
        ))}
        <a href="#give">Give &amp; Partner</a>
      </nav>}
    </header>
  );
}
