import { ArrowRight, BookOpen, HeartHandshake, Users, Globe } from "lucide-react";
import { Button } from "../components/ui/Button";
import { socialLinks } from "../config/siteConfig";

const pathways = [
  [BookOpen, "The Word", "Watch sermons", socialLinks.youtube],
  [HeartHandshake, "Prayer", "Request prayer", "#prayer-requests"],
  [Users, "Community", "Join prayer", "#events"],
  [Globe, "Impact", "Chosen to Rescue", "#foundation"],
];

export function Hero({ siteImageCrops = {}, siteImages }) {
  const customPhoto = siteImages.hero !== "/founder-davina-bonsu.jpg" && siteImages.hero;
  const crop = siteImageCrops.hero || {};
  return (
    <section id="home" className="welcome">
      <div className="welcome-scene">
        <img src={customPhoto || "/ministry-worship.jpg"} alt="" className="welcome-photo" fetchpriority="high"
          style={customPhoto ? { objectPosition: `${crop.cropX ?? 50}% ${crop.cropY ?? 30}%` } : undefined} />
        <div className="container-custom welcome-copy">
          <p className="kicker">A generation set apart</p>
          <h1>Chosen <em>Warriors</em></h1>
          <p className="welcome-ministry">Ministry</p>
          <p className="welcome-intro">Growing together in prayer, standing firm in the Word, and living out our God-given calling.</p>
          <div className="welcome-actions">
            <Button href={socialLinks.whatsapp}>Join the family <ArrowRight size={16} /></Button>
            <Button href="#mission-vision" variant="secondary">Our vision</Button>
          </div>
        </div>
      </div>
      <nav className="container-custom pathways" aria-label="Explore the ministry">
        {pathways.map(([Icon, title, label, href]) => (
          <a key={title} href={href}><Icon size={30} strokeWidth={1.25} /><span><strong>{title}</strong><small>{label}</small></span></a>
        ))}
      </nav>
    </section>
  );
}
