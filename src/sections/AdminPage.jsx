import { useState, useEffect } from "react";
import { CalendarDays, Inbox, Images, Users, MessagesSquare, Link, LogOut, ArrowLeft, RefreshCw, Save, Undo2, Video, Trash2, Plus } from "lucide-react";
import { Photo } from "../components/ui/Photo";
import { useScrollReveal } from "../utils/useScrollReveal";
import { Brand } from "../components/layout/Navbar";
import { socialLinks } from "../config/siteConfig";
import { loginAdmin, logoutAdmin, loadInbox, saveEditableContentToServer, uploadAdminImage } from "../services/editableContent";
import { sermonId } from "../../infra/lambda/email-handler/sermon.mjs";
import "./admin.css";

const panels = { Inbox, Events: CalendarDays, Pictures: Images, Sermons: Video, Leadership: Users, Testimonies: MessagesSquare, Links: Link };
const linkLabels = { youtube: "YouTube", instagram: "Instagram", whatsapp: "WhatsApp", tiktok: "TikTok", zoom: "Zoom" };
const folders = { prayerRequests: "Prayer", contactMessages: "Contact", subscribers: "Newsletter" };

function MinistryInbox({ records, refresh, busy }) {
  const [folder, setFolder] = useState("prayerRequests");
  const [query, setQuery] = useState("");
  const entries = records[folder].filter((item) =>
    [item.name, item.email, item.message].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );
  return <section className="min-w-0">
    <div className="flex items-center justify-between">
      <h2>Inbox</h2>
      <button className="icon-action" title="Refresh inbox" aria-label="Refresh inbox" disabled={busy} onClick={refresh}><RefreshCw size={18} /></button>
    </div>
    <div className="folders">
      {Object.entries(folders).map(([key, label]) =>
        <button key={key} aria-pressed={folder === key} onClick={() => { setQuery(""); setFolder(key); }}>{label} <span>{records[key].length}</span></button>
      )}
    </div>
    <input className="form-field" type="search" aria-label="Search inbox" placeholder="Search inbox" value={query} onChange={(event) => setQuery(event.target.value)} />
    <div className="message-list">
      {entries.length === 0 && <p className="py-12 text-center text-black/60">{query ? "No matching results." : "Nothing here yet."}</p>}
      {entries.map((entry) =>
        <details key={entry.id || entry.email}>
          <summary>
            <strong>{entry.name || entry.email}</strong>
            {entry.confidential && <span className="text-purplePrimary ml-3">Confidential</span>}
            <time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time>
          </summary>
          <p className="whitespace-pre-wrap my-3">{entry.message}</p>
          {entry.email && <a className="inline-link" href={"mailto:" + entry.email}>{entry.email}</a>}
        </details>
      )}
    </div>
  </section>;
}

export function AdminPage({ content }) {
  const [password, setPassword] = useState("");
  const [inbox, setInbox] = useState(null);
  const [panel, setPanel] = useState("Inbox");
  const [draftContent, setDraftContent] = useState(content);
  const [status, setStatus] = useState("");
  const [isSaving, setIsSaving] = useState(true);
  const [uploadingImageId, setUploadingImageId] = useState("");
  const dirty = JSON.stringify(draftContent) !== JSON.stringify(content);
  const busy = isSaving || Boolean(uploadingImageId);
  useScrollReveal(inbox ? panel : null, draftContent.ministryEvents.length + draftContent.testimonyStories.length);

  useEffect(() => {
    let active = true;
    loadInbox().then((data) => { if (active) setInbox(data); })
      .catch((error) => { if (active && error.status !== 401) setStatus(error.message); })
      .finally(() => { if (active) setIsSaving(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function refreshInbox(event) {
    event?.preventDefault();
    setIsSaving(true);
    setStatus("");
    try {
      if (!inbox) {
        await loginAdmin(password);
        setPassword("");
      }
      setInbox(await loadInbox());
    } catch (error) {
      if (error.status === 401) setInbox(null);
      setStatus(error.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function signOut() {
    if (dirty && !window.confirm("Discard unpublished changes and sign out?")) return;
    setIsSaving(true);
    try {
      await logoutAdmin();
      setDraftContent(content);
      setPanel("Inbox");
      setInbox(null);
      setStatus("");
    } catch {
      setStatus("Sign out failed. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  const handleImageChange = (field, value) => {
    setDraftContent((current) => ({
      ...current,
      siteImages: {
        ...current.siteImages,
        [field]: value,
      },
    }));
  };

  const handleSiteImageCropChange = (imageKey, field, value) => {
    setDraftContent((current) => ({
      ...current,
      siteImageCrops: {
        ...current.siteImageCrops,
        [imageKey]: {
          ...current.siteImageCrops[imageKey],
          [field]: value,
        },
      },
    }));
  };

  const handleEventChange = (eventIndex, field, value) => {
    setDraftContent((current) => ({
      ...current,
      ministryEvents: current.ministryEvents.map((event, index) => (index === eventIndex ? { ...event, [field]: value } : event)),
    }));
  };

  function focusNewItem() {
    requestAnimationFrame(() => {
      const field = document.querySelector(".workspace article:last-child .form-field");
      field?.focus();
      field?.select();
    });
  }

  const handleAddEvent = () => {
    focusNewItem();
    setStatus("");
    setDraftContent((current) => {
      const slug = `ministry-event-${Date.now()}`;
      const nextEvent = {
        capacity: "",
        cropX: 50,
        cropY: 50,
        date: "Upcoming",
        description: "",
        image: current.siteImages.hero,
        link: current.settings.zoom || socialLinks.zoom,
        location: "Online",
        password: "",
        slug,
        time: "TBD",
        title: "New Ministry Event",
      };

      return {
        ...current,
        ministryEvents: [...current.ministryEvents, nextEvent],
        settings: {
          ...current.settings,
          featuredEventSlug: current.settings.featuredEventSlug || slug,
        },
      };
    });
  };

  const handleDeleteEvent = (eventIndex) => {
    setStatus("");
    setDraftContent((current) => {
      const deletedEvent = current.ministryEvents[eventIndex];
      const ministryEvents = current.ministryEvents.filter((_, index) => index !== eventIndex);
      const featuredEventSlug = current.settings.featuredEventSlug === deletedEvent?.slug ? ministryEvents[0]?.slug || "" : current.settings.featuredEventSlug;

      return {
        ...current,
        ministryEvents,
        settings: {
          ...current.settings,
          featuredEventSlug,
        },
      };
    });
  };

  const handleLeadershipChange = (profileIndex, field, value) => {
    setDraftContent((current) => ({
      ...current,
      leadershipProfiles: current.leadershipProfiles.map((profile, index) => (index === profileIndex ? { ...profile, [field]: value } : profile)),
    }));
  };

  const handleTestimonyChange = (testimonyIndex, field, value) => {
    setDraftContent((current) => ({
      ...current,
      testimonyStories: current.testimonyStories.map((testimony, index) => (index === testimonyIndex ? { ...testimony, [field]: value } : testimony)),
    }));
  };

  const handleAddTestimony = () => {
    focusNewItem();
    setStatus("");
    setDraftContent((current) => ({
      ...current,
      testimonyStories: [
        ...current.testimonyStories,
        {
          cropX: 50,
          cropY: 50,
          date: new Date().getFullYear().toString(),
          headline: "New testimony",
          image: "",
          name: "Community Member",
          text: "Share how God has moved through this ministry.",
        },
      ],
    }));
  };

  const handleDeleteTestimony = (testimonyIndex) => {
    setStatus("");
    setDraftContent((current) => ({
      ...current,
      testimonyStories: current.testimonyStories.filter((_, index) => index !== testimonyIndex),
    }));
  };

  const handleSettingChange = (field, value) => {
    setDraftContent((current) => ({
      ...current,
      settings: {
        ...current.settings,
        [field]: value,
      },
    }));
  };

  const handleImageUpload = async (imageId, file, onUploaded) => {
    if (!file) {
      return;
    }

    setUploadingImageId(imageId);
    setStatus("");

    try {
      const imageUrl = await uploadAdminImage(file);
      onUploaded(imageUrl);
      setStatus("Image uploaded. Ready to publish.");
    } catch (error) {
      if (error.status === 401) setInbox(null);
      setStatus(error.message);
    } finally {
      setUploadingImageId("");
    }
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (busy || !dirty) return;
    setIsSaving(true);

    try {
      const saved = await saveEditableContentToServer(draftContent);
      setDraftContent(saved);
      setStatus("Updates saved. Public pages now use the new content.");
    } catch (error) {
      setStatus(error.message);
      if (error.status === 401) setInbox(null);
    } finally {
      setIsSaving(false);
    }
  };


  if (!inbox) {
    return <main className="admin-login">
      <Brand />
      <form className="form-card" aria-label="Admin login form" onSubmit={refreshInbox}>
        <h1>Ministry Admin</h1>
        <label className="grid gap-2 text-sm font-semibold">Admin password
          <input className="form-field" type="password" name="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </label>
        <button className="btn btn-primary" disabled={isSaving}>{isSaving ? "Checking access..." : "Sign in"}</button>
        {status && <p role="status">{status}</p>}
        <a href="#home" className="flex items-center gap-2 justify-center text-sm"><ArrowLeft size={16} /> Back to site</a>
      </form>
    </main>;
  }

  return (
    <div className="admin">
      <header>
        <a href="#home" className="flex items-center gap-2" onClick={(event) => {
          if (dirty && !window.confirm("Discard unpublished changes and return to the site?")) event.preventDefault();
        }}><ArrowLeft size={17} /> View site</a>
        <h1>Ministry Admin</h1>
        <button className="flex items-center gap-2" disabled={busy} onClick={signOut}><LogOut size={17} /> Sign out</button>
      </header>
      <div className="workspace">
        <nav aria-label="Admin sections">
          {Object.entries(panels).map(([name, Icon]) =>
            <button type="button" key={name} aria-pressed={name === panel} onClick={() => { setPanel(name); setStatus(""); window.scrollTo(0,0); }}>
              <Icon size={18} />{name}
            </button>
          )}
        </nav>
        <main>
          {panel === "Inbox" && <MinistryInbox records={inbox} busy={busy} refresh={refreshInbox} />}
          <form aria-label="Admin content editor" onSubmit={handleSave} onChange={() => setStatus("")}>
            <fieldset disabled={busy}>
          {panel === "Sermons" && (
            <section className="card grid gap-5">
              <h2>Featured sermon</h2>
              <AdminField label="YouTube video link" value={draftContent.settings.sermon} onChange={(value) => handleSettingChange("sermon", value)} />
              {sermonId(draftContent.settings.sermon)
                ? <a className="inline-link w-fit" target="_blank" rel="noreferrer" href={draftContent.settings.sermon}>Preview on YouTube</a>
                : <p role="alert">Enter a YouTube video URL.</p>}
              <AdminField label="YouTube channel" value={draftContent.settings.youtube} onChange={(value) => handleSettingChange("youtube", value)} />
            </section>
          )}
          {panel === "Pictures" && (
          <div className="card">
            <h2 className="text-[30px] font-bold leading-9">Pictures</h2>

            <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {Object.entries({ welcome: "Homepage", hero: "About", foundationHero: "Foundation" }).map(([key, label]) => (
                <AdminImageUpload
                  key={key}
                  {...draftContent.siteImageCrops[key]}
                  id={"site-" + key + "-image"}
                  imageUrl={draftContent.siteImages[key]}
                  isUploading={uploadingImageId === key}
                  label={label}
                  onCropChange={(field, value) => handleSiteImageCropChange(key, field, value)}
                  onUpload={(file) => handleImageUpload(key, file, (url) => handleImageChange(key, url))}
                />
              ))}
            </div>
          </div>
          )}
          {panel === "Leadership" && (
          <div className="grid gap-6">
            <h2 className="text-[30px] font-bold leading-9">Leadership</h2>
            {draftContent.leadershipProfiles.map((profile, index) => (
              <article key={index} className="card">
                <h3 className="text-[24px] font-bold leading-8">{profile.name}</h3>
                <div className="mt-5 grid gap-5 md:grid-cols-[0.8fr_1.2fr]">
                  <AdminImageUpload
                    cropX={profile.cropX}
                    cropY={profile.cropY}
                    id={`leadership-image-${index}`}
                    imageUrl={profile.image}
                    isUploading={uploadingImageId === `leadership-image-${index}`}
                    label={`${profile.name} image`}
                    onCropChange={(field, value) => handleLeadershipChange(index, field, value)}
                    onUpload={(file) => handleImageUpload(`leadership-image-${index}`, file, (imageUrl) => handleLeadershipChange(index, "image", imageUrl))}
                  />
                  <div className="grid gap-4">
                    <AdminField label="Name" value={profile.name} onChange={(value) => handleLeadershipChange(index, "name", value)} />
                    <AdminField label="Role" value={profile.role} onChange={(value) => handleLeadershipChange(index, "role", value)} />
                    <label className="grid gap-2 text-[14px] font-semibold">
                      Intro quote
                      <textarea className="form-field h-[100px] resize-none py-4" value={profile.intro} onChange={(event) => handleLeadershipChange(index, "intro", event.target.value)} />
                    </label>
                    <label className="grid gap-2 text-[14px] font-semibold">
                      Bio
                      <textarea className="form-field h-[140px] resize-none py-4" value={profile.bio} onChange={(event) => handleLeadershipChange(index, "bio", event.target.value)} />
                    </label>
                  </div>
                </div>
              </article>
            ))}
          </div>
          )}
          {panel === "Testimonies" && (
          <div className="grid gap-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[30px] font-bold leading-9">Testimonies</h2>

              </div>
              <button className="btn btn-outline" type="button" onClick={handleAddTestimony}><Plus size={16}/>Add Testimony</button>
            </div>
            {draftContent.testimonyStories.length === 0 && (
              <div className="card">
                <p className="text-[16px] leading-7 text-black/65">No testimonies are currently published. Add one when you are ready to share a member story.</p>
              </div>
            )}
            {draftContent.testimonyStories.map((testimony, index) => (
              <article key={index} className="card">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="text-[24px] font-bold leading-8">{testimony.headline || "Member testimony"}</h3>
                    <p className="mt-1 text-[14px] font-semibold text-purplePrimary">{testimony.name}</p>
                  </div>
                  <button className="btn btn-outline" type="button" onClick={() => handleDeleteTestimony(index)} aria-label="Delete" title="Delete"><Trash2 size={16} /></button>
                </div>
                <div className="mt-5 grid gap-5 md:grid-cols-[0.8fr_1.2fr]">
                  <AdminImageUpload
                    cropX={testimony.cropX}
                    cropY={testimony.cropY}
                    id={`testimony-image-${index}`}
                    imageUrl={testimony.image}
                    isUploading={uploadingImageId === `testimony-image-${index}`}
                    label={`${testimony.name || "Member"} image`}
                    onCropChange={(field, value) => handleTestimonyChange(index, field, value)}
                    onUpload={(file) => handleImageUpload(`testimony-image-${index}`, file, (imageUrl) => handleTestimonyChange(index, "image", imageUrl))}
                  />
                  <div className="grid gap-4">
                    <AdminField label="Member name" value={testimony.name} onChange={(value) => handleTestimonyChange(index, "name", value)} />
                    <AdminField label="Headline" value={testimony.headline} onChange={(value) => handleTestimonyChange(index, "headline", value)} />
                    <AdminField label="Date" value={testimony.date} onChange={(value) => handleTestimonyChange(index, "date", value)} />
                    <label className="grid gap-2 text-[14px] font-semibold">
                      Testimony
                      <textarea className="form-field h-[150px] resize-none py-4" value={testimony.text} onChange={(event) => handleTestimonyChange(index, "text", event.target.value)} />
                    </label>
                  </div>
                </div>
              </article>
            ))}
          </div>
          )}
          {panel === "Events" && (
          <div className="grid gap-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[30px] font-bold leading-9">Events</h2>

              </div>
              <button className="btn btn-outline" type="button" onClick={handleAddEvent}><Plus size={16}/>Add Event</button>
            </div>
            {draftContent.ministryEvents.length === 0 ? (
              <div className="card">
                <p className="text-[16px] leading-7 text-black/65">No events are currently published. Add one when you are ready to invite people to a gathering.</p>
              </div>
            ) : (
              <label className="card grid gap-2 text-[14px] font-semibold">
                Home page event highlight
                <select className="form-field" value={draftContent.settings.featuredEventSlug} onChange={(event) => handleSettingChange("featuredEventSlug", event.target.value)}>
                  {draftContent.ministryEvents.map((event) => (
                    <option key={event.slug} value={event.slug}>{event.title}</option>
                  ))}
                </select>
              </label>
            )}
            {draftContent.ministryEvents.map((event, index) => (
              <article key={event.slug} className="card">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="text-[24px] font-bold leading-8">{event.title}</h3>
                    <p className="mt-1 text-[14px] font-semibold text-purplePrimary">{event.date} at {event.time}</p>
                  </div>
                  <button className="btn btn-outline" type="button" onClick={() => handleDeleteEvent(index)} aria-label="Delete" title="Delete"><Trash2 size={16} /></button>
                </div>
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <AdminField label="Title" value={event.title} onChange={(value) => handleEventChange(index, "title", value)} />
                  <AdminField label="Date" value={event.date} onChange={(value) => handleEventChange(index, "date", value)} />
                  <AdminField label="Time" value={event.time} onChange={(value) => handleEventChange(index, "time", value)} />
                  <AdminField label="Location" value={event.location} onChange={(value) => handleEventChange(index, "location", value)} />
                  <AdminImageUpload
                    cropX={event.cropX}
                    cropY={event.cropY}
                    id={`event-image-${event.slug}`}
                    imageUrl={event.image}
                    isUploading={uploadingImageId === `event-image-${event.slug}`}
                    label="Event image"
                    onCropChange={(field, value) => handleEventChange(index, field, value)}
                    onUpload={(file) => handleImageUpload(`event-image-${event.slug}`, file, (imageUrl) => handleEventChange(index, "image", imageUrl))}
                  />
                  <div className="grid gap-4">
                    <AdminField label="Registration link" value={event.link || ""} onChange={(value) => handleEventChange(index, "link", value)} />
                    <AdminField label="Meeting passcode (public)" value={event.password || ""} onChange={(value) => handleEventChange(index, "password", value)} />
                    <AdminField label="Capacity" value={String(event.capacity || "")} onChange={(value) => handleEventChange(index, "capacity", Number(value) || "")} />
                    <label className="grid gap-2 text-[14px] font-semibold">
                      Description
                      <textarea className="form-field h-[120px] resize-none py-4" value={event.description} onChange={(inputEvent) => handleEventChange(index, "description", inputEvent.target.value)} />
                    </label>
                  </div>
                </div>
              </article>
            ))}
          </div>
          )}
          {panel === "Links" && (
          <div className="card">
            <h2 className="text-[30px] font-bold leading-9">Community links</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {Object.entries(draftContent.settings).filter(([field]) => !["featuredEventSlug", "sermon", "youtube"].includes(field)).map(([field, value]) => (
                <AdminField key={field} label={linkLabels[field]} value={value} onChange={(nextValue) => handleSettingChange(field, nextValue)} />
              ))}
            </div>
          </div>
          )}
            </fieldset>
            {(panel !== "Inbox" || dirty || status) && <div className="publish-bar">
              <p role="status">{uploadingImageId ? "Uploading image..." : !sermonId(draftContent.settings.sermon) ? "Check the featured sermon link." : status || (dirty ? "Unpublished changes" : "Up to date")}</p>
              {dirty && <button type="button" className="icon-action" title="Discard all edits" aria-label="Discard all edits" disabled={busy}
                onClick={() => { if (window.confirm("Discard all unpublished changes?")) { setDraftContent(content); setStatus(""); } }}><Undo2 size={18} /></button>}
              {(panel !== "Inbox" || dirty) && <button className="btn btn-primary" type="submit" disabled={busy || !dirty || !sermonId(draftContent.settings.sermon)}>
                <Save size={17} />{isSaving ? "Saving..." : "Publish changes"}
              </button>}
            </div>}
          </form>
        </main>
      </div>
    </div>
  );
}

function AdminField({ label, onChange, value }) {
  return (
    <label className="grid gap-2 text-[14px] font-semibold">
      {label}
      <input className="form-field" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function AdminImageUpload({ cropX = 50, cropY = 50, id, imageUrl, isUploading, label, onCropChange, onUpload }) {
  const [axis, setAxis] = useState("");
  const horizontal = axis === "cropX";
  const position = horizontal ? cropX : cropY;

  return (
    <div className="photo-editor grid gap-3 text-[14px] font-semibold">
      <div className="flex items-center justify-between gap-2">
        <span>{label}</span><span className="text-xs text-black/60">3:4</span>
      </div>
      <Photo item={{ image: imageUrl, cropX, cropY }} label={label} onAxisChange={setAxis} />
      <label className="inline-flex min-h-[52px] cursor-pointer items-center justify-center rounded-lg border-2 border-purplePrimary bg-white px-4 text-center text-purplePrimary transition hover:bg-purplePrimary hover:text-white">
        {isUploading ? "Uploading..." : "Choose Picture"}
        <input
          id={id}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={isUploading}
          onChange={(event) => {
            onUpload(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </label>
      {imageUrl && axis && (
        <label className="grid gap-2 rounded-lg bg-softBg p-4 text-[13px] font-semibold">
          {horizontal ? "Horizontal" : "Vertical"} position: {position}%
          <input type="range" min="0" max="100" value={position} onChange={(event) => onCropChange(axis, Number(event.target.value))} />
        </label>
      )}
      <p className="text-[12px] font-medium leading-5 text-black/55">JPG, PNG, or WebP under 5 MB.</p>
    </div>
  );
}
