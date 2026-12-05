"use client";

import { useEffect, type RefObject } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// Each effect owns its timelines and triggers, so filtering and view changes
// can revert only the animations they created.
export function useOpportunityMotion(
  root: RefObject<HTMLElement | null>,
  view: "discover" | "saved" | "profile",
  ready: boolean,
  cardIds: string,
) {
  useEffect(() => {
    const element = root.current;
    if (!ready || !element) return;
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();

    // Native scrolling moves the category strip and feed into view. The wordmark
    // stays in its own stage and shrinks continuously, without pinning or fading.
    if (view === "discover") {
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const stage = element.querySelector<HTMLElement>(".hero-stage");
        const heading = stage?.querySelector<HTMLElement>("h1");
        const nav = element.querySelector<HTMLElement>(".site-header");
        if (!stage || !heading) return;
        const fitWordmark = () => {
          // Measure the untransformed text so the real font fills the stage,
          // including on narrow phones and after web fonts load.
          heading.style.fontSize = "100px";
          const width = heading.offsetWidth;
          if (width) heading.style.fontSize = Math.min(
            100 * stage.clientWidth * 0.97 / width,
            stage.clientHeight * 0.60,
          ) + "px";
        };
        fitWordmark();
        gsap.fromTo(heading, { scale: 1, y: 0 }, {
          scale: 0.32,
          y: () => stage.clientHeight * 0.34,
          transformOrigin: "center center",
          ease: "none",
          scrollTrigger: {
            trigger: stage,
            start: () => "top " + (nav?.offsetHeight || 0) + "px",
            end: () => "+=" + stage.clientHeight * 0.68,
            scrub: true,
            invalidateOnRefresh: true,
            onRefreshInit: fitWordmark,
          },
        });
        return () => { heading.style.removeProperty("font-size"); };
      }, element);
    } else {
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(element.querySelectorAll(".page-intro, .profile-form, .tracker-filters"), {
          y: 10, opacity: 0, duration: 0.4, stagger: 0.06, ease: "power2.out",
        });
      }, element);
    }

    let disposed = false;
    document.fonts.ready.then(() => { if (!disposed) ScrollTrigger.refresh(); });
    return () => {
      disposed = true;
      media.revert();
    };
  }, [root, view, ready]);

  useEffect(() => {
    const element = root.current;
    if (!ready || !element || !cardIds) return;
    ScrollTrigger.refresh();
  }, [root, view, ready, cardIds]);
}
