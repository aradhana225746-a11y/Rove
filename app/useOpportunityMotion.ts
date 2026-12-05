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

    // The hero briefly stays in place while the feed scrolls beneath it.
    // Separating the letters opens the center without covering feed controls.
    if (view === "discover") {
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const stage = element.querySelector<HTMLElement>(".hero-stage");
        const hero = stage?.querySelector<HTMLElement>(".hero-wordmark");
        const heading = hero?.querySelector<HTMLElement>("h1");
        const nav = element.querySelector<HTMLElement>(".site-header");
        if (!stage || !hero || !heading) return;
        const letters = heading.querySelectorAll<HTMLElement>(".hero-letter");

        const fitWordmark = () => {
          heading.style.fontSize = "100px";
          const width = heading.offsetWidth;
          if (width) heading.style.fontSize = Math.min(
            100 * stage.clientWidth * 0.88 / width,
            stage.clientHeight * 0.52,
          ) + "px";
        };
        fitWordmark();

        const timeline = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: hero,
            start: () => "top " + (nav?.offsetHeight || 0) + "px",
            end: () => "+=" + window.innerHeight * (window.innerWidth < 640 ? 0.75 : 0.9),
            pin: true,
            pinSpacing: false,
            scrub: 0.25,
            invalidateOnRefresh: true,
            onRefreshInit: fitWordmark,
          },
        });
        timeline.fromTo(heading, { scale: 1, transformOrigin: "center center" }, {
          scale: 2.7, duration: 1,
        }, 0);
        letters.forEach((letter, index) => {
          const side = index < 2 ? -1 : 1;
          const distance = [0.45, 0.68, 0.62, 0.48, 0.45][index];
          timeline.to(letter, { x: () => side * distance * window.innerWidth, duration: 1 }, 0);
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
