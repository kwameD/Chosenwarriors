import { useState, useRef } from "react";
import { ArrowLeft, ArrowRight, Play, X } from "lucide-react";
import { Button } from "../components/ui/Button";
import { sermonId } from "../../infra/lambda/email-handler/sermon.mjs";

export function SermonPlayer({ address, autoplay = false }) {
  const id = sermonId(address);
  return (
    <div className="sermon-player">
      <iframe title="Chosen Warriors featured sermon" src={"https://www.youtube-nocookie.com/embed/" + id + (autoplay ? "?autoplay=1" : "")}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
      <a href={"https://youtu.be/" + id} target="_blank" rel="noreferrer">Watch on YouTube <ArrowRight size={16} /></a>
    </div>
  );
}

export function Hero({ content }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const player = useRef(null);
  const { siteImages, siteImageCrops, settings } = content;
  const slides = [
    {
      title: "Chosen", accent: "Warriors", eyebrow: "A generation set apart",
      text: "Raising revivalists through prayer, the\u00a0Word, and fasting.",
      image: siteImages.welcome, crop: siteImageCrops.welcome,
      action: "Join the Family", href: settings.whatsapp,
    },
    {
      title: "Pray", accent: "Together", eyebrow: "Gather in faith",
      text: "Start your day in prayer with our community, wherever you are.",
      image: "/ministry-gathering.jpg", action: "Our Gatherings", href: "#events",
    },
    {
      title: "Chosen", accent: "to Rescue", eyebrow: "Our foundation",
      text: "Walk alongside children and families through mentorship, prayer, and practical care.",
      image: siteImages.foundationHero, crop: siteImageCrops.foundationHero,
      action: "Our Outreach", href: "#foundation",
    },
  ];
  const slide = slides[index];
  const change = (step) => setIndex((index + step + slides.length) % slides.length);
  return (
    <section id="home" className={"home-hero slide-" + index} aria-label="Ministry highlights">
      <img key={slide.image} src={slide.image} alt="" fetchPriority="high" className="hero-art"
        style={slide.crop && { "--x": slide.crop.cropX + "%", "--y": slide.crop.cropY + "%" }} />
      <div className="hero-shade" />
      <div className="container-custom relative">
        <div className="hero-copy" aria-live="polite" aria-atomic="true">
          <p className="eyebrow">{slide.eyebrow}</p>
          <h1>{slide.title} <em>{slide.accent}</em></h1>
          <p className="hero-message">{slide.text}</p>
        </div>
        <div className="hero-actions">
          <Button variant="gold" href={slide.href}>{slide.action}<ArrowRight size={18} /></Button>
          <button className="btn btn-secondary" onClick={() => { setPlaying(true); player.current.showModal(); }}>
            <Play size={16} strokeWidth={1.5} /> Watch Sermon
          </button>
        </div>
      </div>
      <div className="slide-controls">
        <button aria-label="Previous highlight" title="Previous highlight" onClick={() => change(-1)}><ArrowLeft /></button>
        <span>0{index + 1}</span>
        <div className="progress"><div style={{ width: (100 * (index + 1)) / slides.length + "%" }} /></div>
        <span className="opacity-60">0{slides.length}</span>
        <button aria-label="Next highlight" title="Next highlight" onClick={() => change(1)}><ArrowRight /></button>
      </div>
      <dialog ref={player} aria-label="Featured sermon" onClose={() => setPlaying(false)}
        onClick={(event) => { if (event.target === player.current) player.current.close(); }}>
        <button className="close-player" aria-label="Close sermon" onClick={() => player.current.close()}><X /></button>
        {playing && <SermonPlayer address={settings.sermon} autoplay />}
      </dialog>
    </section>
  );
}
