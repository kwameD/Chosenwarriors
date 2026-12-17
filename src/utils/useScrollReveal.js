import { useLayoutEffect } from "react";

// Rebuild the observation list for new routes and asynchronously loaded content.
export function useScrollReveal(view, content) {
  useLayoutEffect(() => {
    if (!view || !window.IntersectionObserver ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const observer = new IntersectionObserver((entries) => {
      let order = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const element = entry.target;
        observer.unobserve(element);
        element.style.setProperty("--reveal-delay", Math.min(order++, 3) * 65 + "ms");
        element.dataset.revealState = "entering";
      }
    }, { rootMargin: "0px 0px -16px 0px" });

    // Leave the first screen immediately readable and never hide focused controls.
    const targets = [...document.querySelectorAll("[data-reveal], [data-reveal-group] > *")]
      .filter((element) => element.getBoundingClientRect().top >= window.innerHeight - 16);
    for (const element of targets) {
      element.dataset.revealState = "waiting";
      observer.observe(element);
    }
    return () => {
      observer.disconnect();
      for (const element of targets) {
        delete element.dataset.revealState;
        element.style.removeProperty("--reveal-delay");
      }
    };
  }, [view, content]);
}
