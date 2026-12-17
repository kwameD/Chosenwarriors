import { useState } from "react";
import { OptimizedImage } from "./OptimizedImage";

// The same portrait canvas is used for published images and editor previews.
export function Photo({ item, label = "", eager = false, onAxisChange }) {
  const { image, cropX = 50, cropY = 50 } = item;
  const [loaded, setLoaded] = useState(null);
  const ready = loaded?.src === image;

  function prepareFrame({ currentTarget }) {
    const ratio = currentTarget.naturalWidth / currentTarget.naturalHeight;
    // Wide backdrops stay centered even if they have a legacy crop at one edge.
    const centered = ratio >= 1.5 || ratio === 0.75;
    setLoaded({ src: image, centered });
    onAxisChange?.(centered ? null : ratio > 0.75 ? "cropY" : "cropX");
  }

  // Wait for the lazy-loaded image before using it to fill the frame margins.
  const artwork = ready ? { "--artwork": "url(" + JSON.stringify(image) + ")" } : undefined;
  return (
    <div className="photo" data-reveal={!eager || undefined} style={artwork}>
      {image ? (
        <OptimizedImage
          src={image}
          alt={label}
          width="600"
          height="800"
          loading={eager ? "eager" : "lazy"}
          style={{ objectPosition: ready && loaded.centered ? "center" : cropX + "% " + cropY + "%" }}
          onLoad={prepareFrame}
        />
      ) : <span>No picture</span>}
    </div>
  );
}
