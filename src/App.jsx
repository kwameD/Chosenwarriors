import { useEffect, useLayoutEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, BookOpen, CalendarDays, Clock, Globe, HeartHandshake, Mail, MapPin, UsersRound } from "lucide-react";
import { Footer } from "./components/layout/Footer";
import { Navbar } from "./components/layout/Navbar";
import { Button } from "./components/ui/Button";
import { Photo } from "./components/ui/Photo";
import { contactEmail, socialLinks } from "./config/siteConfig";
import { coreValues } from "./content/siteContent";
import { getExternalLinkProps } from "./utils/links";
import { useScrollReveal } from "./utils/useScrollReveal";
import { Hero, SermonPlayer } from "./sections/Hero";
import { Newsletter } from "./sections/Newsletter";
import { Prayer } from "./sections/Prayer";
import { AdminPage } from "./sections/AdminPage";
import { loadEditableContent, readEditableContent, subscribeToEditableContent } from "./services/editableContent";
import { sendContactEmail } from "./services/ministryEmailApi";

const titles = {
  home: "Chosen Warriors", about: "About Us", events: "Our Gatherings",
  contact: "Connect With Us", "mission-vision": "Mission & Vision",
  leadership: "Our Leadership", testimonials: "Testimonies",
  "prayer-requests": "Request Prayer", foundation: "Chosen to Rescue",
  admin: "Ministry Admin", sermons: "Sermons", give: "Give & Partner",
};

export default function App() {
  const [hash, setHash] = useState(window.location.hash);
  const [content, setContent] = useState(readEditableContent);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const path = hash.slice(1);
  const route = Object.hasOwn(titles, path) || path.startsWith("event-") ? path : "home";
  const event = content.ministryEvents.find((item) => "event-" + item.slug === route);
  const title = titles[route] || event?.title || (loading ? "Loading gathering" : "Gathering unavailable");

  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onChange);
    const unsubscribe = subscribeToEditableContent(setContent);
    loadEditableContent().catch(() => setOffline(true)).finally(() => setLoading(false));
    // Retire the old browser-side replica of ministry submissions.
    try {
      const key = "chosen-warriors-platform";
      const legacy = JSON.parse(window.localStorage.getItem(key));
      if (legacy) {
        for (const field of ["contactMessages", "prayerRequests", "subscribers", "notifications"]) delete legacy[field];
        window.localStorage.setItem(key, JSON.stringify(legacy));
      }
    } catch {
      // Public pages must still load if the browser blocks local storage.
    }
    return () => {
      unsubscribe();
      window.removeEventListener("hashchange", onChange);
    };
  }, []);

  useEffect(() => {
    document.title = title === titles.home ? "Chosen Warriors Ministry" : title + " | Chosen Warriors";
  }, [title]);
  useLayoutEffect(() => {
    if (hash === "#partner") document.getElementById("partner")?.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: "instant" });
  }, [hash]);
  useScrollReveal(route === "admin" ? null : route, content);

  if (route === "admin") {
    if (loading) return <p role="status" className="p-10">Opening ministry admin...</p>;
    if (offline) return <div className="p-10">Published content is unavailable. <button className="underline" onClick={() => window.location.reload()}>Try again</button></div>;
    return <AdminPage content={content} />;
  }

  return (
    <>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main").focus(); }}>Skip to content</a>
      <Navbar route={route} />
      <main id="main" tabIndex={-1}>
        {route === "home" ? <HomePage content={content} /> : <>
          <div className="page-hero">
            <div className="container-custom">
              <p className="eyebrow">Chosen Warriors Ministry</p>
              <h1>{title}</h1>
            </div>
          </div>
          <InteriorPage route={route} content={content} event={event} />
        </>}
      </main>
      <Footer settings={content.settings} />
    </>
  );
}

function HomePage({ content }) {
  const { settings, ministryEvents, testimonyStories } = content;
  const featured = ministryEvents.find((event) => event.slug === settings.featuredEventSlug) || ministryEvents[0];
  const links = [
    [BookOpen, "The Word", "Explore sermons", "#sermons"],
    [HeartHandshake, "Prayer", "Request prayer", "#prayer-requests"],
    [UsersRound, "Community", "Join a gathering", "#events"],
    [Globe, "Outreach", "Chosen to Rescue", "#foundation"],
  ];
  return (
    <>
      <Hero content={content} />
      <section id="ministry-overview" className="pathways">
        <div className="container-custom" data-reveal-group>
          {links.map(([Icon, title, text, href]) => (
            <a key={title} href={href}>
              <Icon className="path-icon" strokeWidth={1.2} />
              <div><h2>{title}</h2><span>{text}</span></div>
              <ArrowUpRight className="path-arrow" strokeWidth={1.4} size={18} />
            </a>
          ))}
        </div>
      </section>
      {featured && <section id="events" className="section">
        <div className="container-custom split">
          <Photo item={featured} />
          <div data-reveal-group>
            <p className="eyebrow">Featured gathering</p>
            <h2>{featured.title}</h2>
            <EventMeta event={featured} />
            <p>{featured.description}</p>
            <Button href={"#event-" + featured.slug}>View details <ArrowRight size={18} /></Button>
            <a className="inline-link ml-6" href="#events">All events</a>
          </div>
        </div>
      </section>}
      {testimonyStories.length > 0 && <section id="testimonials" className="section bg-softBg text-center">
        <figure className="container-custom" data-reveal-group>
          <h2 className="eyebrow justify-center">Testimonies</h2>
          <blockquote>&ldquo;{testimonyStories[0].text}&rdquo;</blockquote>
          <figcaption>{testimonyStories[0].name}</figcaption>
          <a className="inline-link mt-8" href="#testimonials">More testimonies <ArrowRight size={17} /></a>
        </figure>
      </section>}
      <section id="partner" className="section dark-band">
        <div className="container-custom split">
          <div data-reveal-group>
            <p className="eyebrow">Partner with us</p>
            <h2>Chosen to <em>Rescue</em></h2>
            <p>Help children and families find support through mentorship, outreach, and the love of Christ.</p>
            <Button variant="gold" href="#give">Give &amp; Partner <ArrowRight size={17} /></Button>
            <a className="inline-link ml-6" href="#foundation">Our foundation</a>
          </div>
          <Photo item={{ image: content.siteImages.foundationHero, ...content.siteImageCrops.foundationHero }} />
        </div>
      </section>
      <Newsletter />
    </>
  );
}

function EventMeta({ event }) {
  return <div className="event-meta">
    <span><CalendarDays /> {event.date}</span>
    <span><Clock /> {event.time}</span>
    <span><MapPin /> {event.location}</span>
  </div>;
}

function EventActions({ event }) {
  return <div className="flex flex-wrap gap-4 items-center" data-reveal>
    {event.link && <Button href={event.link}>Join <ArrowUpRight size={17} /></Button>}
    {event.password && <span>Passcode: {event.password}</span>}
  </div>;
}

function InteriorPage({ route, content, event }) {
  const { siteImages, siteImageCrops, settings, leadershipProfiles, ministryEvents, testimonyStories } = content;
  if (route === "contact") return <ContactPage settings={settings} />;
  if (route === "prayer-requests") return <Prayer />;

  let body;
  switch (route) {
    case "events":
      body = ministryEvents.length ? <div className="event-list">
        {ministryEvents.map((item) => (
          <article key={item.slug}>
            <a href={"#event-" + item.slug} aria-label={item.title}><Photo item={item} /></a>
            <div data-reveal-group>
              <h2><a href={"#event-" + item.slug}>{item.title}</a></h2>
              <EventMeta event={item} />
              <a className="inline-link" href={"#event-" + item.slug}>View details <ArrowRight size={16} /></a>
            </div>
            <EventActions event={item} />
          </article>
        ))}
      </div> : <p>New gatherings will be announced in our <a className="inline-link" href={settings.whatsapp}>WhatsApp community</a>.</p>;
      break;
    case "testimonials":
      body = <>
        {testimonyStories.map((story, index) => (
          <article className="story" key={index} data-reveal-group>
            {story.image && story.image !== "/founder-davina-bonsu.jpg" && <Photo item={story} />}
            <h2>{story.headline}</h2>
            <blockquote>&ldquo;{story.text}&rdquo;</blockquote>
            <p>{story.name} &middot; {story.date}</p>
          </article>
        ))}
        <Button href="#contact" data-reveal>Share your story <ArrowRight size={16} /></Button>
      </>;
      break;
    case "sermons":
      body = <div className="max-w-[960px] mx-auto" data-reveal-group>
        <SermonPlayer address={settings.sermon} />
        <Button className="mt-8" href={settings.youtube}>More on YouTube <ArrowUpRight size={16} /></Button>
      </div>;
      break;
    case "leadership":
      body = leadershipProfiles.map((profile, index) => (
        <article key={index} className="split profile">
          <Photo item={profile} />
          <div data-reveal-group>
            <p className="eyebrow">{profile.role}</p>
            <h2>{profile.name}</h2>
            <blockquote>{profile.intro}</blockquote>
            <p>{profile.bio}</p>
            <Button href="#contact">Get in touch</Button>
          </div>
        </article>
      ));
      break;
    case "mission-vision":
      body = <>
        <h2 className="section-title max-w-[900px]" data-reveal>Raising revivalists through prayer, the Word, and fasting.</h2>
        <div className="grid md:grid-cols-2 gap-10 my-12" data-reveal-group>
          {coreValues.map(({ title, text }) => <article key={title} className="border-t pt-5">
            <h3 className="text-3xl mb-3">{title}</h3><p>{text}</p>
          </article>)}
        </div>
        <Button href="#events" data-reveal>Join a gathering</Button>
      </>;
      break;
    case "about":
      body = <div className="split">
        <Photo item={{ image: siteImages.hero, ...siteImageCrops.hero }} />
        <div data-reveal-group>
          <p className="eyebrow">Our story</p>
          <h2>A community built on prayer</h2>
          <p>Chosen Warriors began with a simple commitment to pray together. Today we gather online to study Scripture, fast, and encourage one another in faith.</p>
          <p>Through Chosen to Rescue, that same commitment reaches children and families in our communities.</p>
          <Button href="#mission-vision">Mission &amp; Vision</Button>
          <a className="inline-link ml-6" href="#leadership">Our leadership</a>
        </div>
      </div>;
      break;
    case "foundation":
    case "give":
      body = <div className="split">
        <Photo item={{ image: siteImages.foundationHero, ...siteImageCrops.foundationHero }} />
        <div data-reveal-group>
          <p className="eyebrow">{route === "give" ? "Partnership" : "Our foundation"}</p>
          <h2>{route === "give" ? "Support the ministry" : "Love in action"}</h2>
          <p>Chosen to Rescue connects children with mentors, supports families through community outreach, and shares the hope of Jesus.</p>
          {route === "give" ? <>
            <p>Contact our team for current giving details or to discuss how you can volunteer.</p>
            <Button href={"mailto:" + contactEmail + "?subject=Giving%20and%20partnership"}>Ask about giving <Mail size={16} /></Button>
          </> : <Button href="#give">Partner with us <ArrowRight size={16} /></Button>}
          <a className="inline-link ml-6" href="#contact">Contact us</a>
        </div>
      </div>;
      break;
    default:
      body = event ? <div className="split">
        <Photo item={event} />
        <div data-reveal-group>
          <a href="#events" className="inline-link">All gatherings</a>
          <EventMeta event={event} />
          <p>{event.description}</p>
          {event.capacity && <p>Capacity: {event.capacity}</p>}
          <EventActions event={event} />
        </div>
      </div> : <Button href="#events">View gatherings</Button>;
  }

  return <section className="section" id={route}><div className="container-custom">{body}</div></section>;
}

function ContactPage({ settings = socialLinks }) {
  const [status, setStatus] = useState("");
  const [isSending, setIsSending] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const form = event.currentTarget;
    const message = {
      name: formData.get("name"),
      email: formData.get("email"),
      message: formData.get("message"),
    };

    setStatus("");
    setIsSending(true);

    try {
      await sendContactEmail(message);
      setStatus("Thanks for reaching out. Your message has been received.");
      form.reset();
    } catch (error) {
      setStatus(error.message);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <section id="contact" className="section bg-white fade-section">
      <div className="container-custom grid gap-8 lg:grid-cols-2">
        <div className="pt-6" data-reveal-group>
          <Mail className="h-10 w-10 text-purplePrimary" />
          <h2 className="mt-5 section-title">We would love to hear from you.</h2>
          <p className="mt-4 text-[18px] leading-8 text-black/65">
            Join the community, send a message, or submit a prayer request. The ministry team is ready to connect.
          </p>
          <div className="mt-8 grid gap-3 text-[15px] font-semibold">
            <a href={`mailto:${contactEmail}`} className="text-purplePrimary">{contactEmail}</a>
            <a href={settings.whatsapp} {...getExternalLinkProps(settings.whatsapp)} className="text-purplePrimary">Join our WhatsApp community</a>
          </div>
        </div>
        <form className="form-card" aria-label="Contact form" onSubmit={handleSubmit} data-reveal>
          <input className="form-field" name="name" placeholder="Name" aria-label="Name" autoComplete="name" />
          <input className="form-field" name="email" placeholder="Email" aria-label="Email" autoComplete="email" type="email" />
          <textarea className="form-field h-[160px] resize-none py-4" name="message" placeholder="Message" aria-label="Message" required />
          <button className="btn btn-primary" type="submit" disabled={isSending}>{isSending ? "Sending..." : "Send Message"}</button>
          <Button href="#prayer-requests" variant="outline">Submit Prayer Request</Button>
          {status && (
            <p className="rounded-lg bg-softBg p-4 text-[15px] font-semibold text-purplePrimary" role="status">{status}</p>
          )}
        </form>
      </div>
    </section>
  );
}
