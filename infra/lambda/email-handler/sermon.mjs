export function sermonId(address) {
  try {
    const url = new URL(address);
    if (url.protocol !== "https:") return "";
    const host = url.hostname.replace(/^(www|m)\./, "");
    const [, path, video] = url.pathname.split("/");
    let id;
    if (host === "youtu.be") id = path;
    if (host === "youtube.com") {
      if (path === "watch") id = url.searchParams.get("v");
      if (["embed", "shorts", "live"].includes(path)) id = video;
    }
    return /^[a-zA-Z0-9_-]{11}$/.test(id || "") ? id : "";
  } catch {
    return "";
  }
}
