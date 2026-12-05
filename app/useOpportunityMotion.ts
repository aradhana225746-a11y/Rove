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

    // Scrub a grow-then-settle sequence against native document scroll.
    // The feed follows the hero in normal flow, so it enters below the
    // expanding wordmark without pinning, intercepting touch, or fading text.
    if (view === "discover") {
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const stage = element.querySelector<HTMLElement>(".hero-stage");
        const heading = stage?.querySelector<HTMLElement>("h1");
        const nav = element.querySelector<HTMLElement>(".site-header");
        if (!stage || !heading) return;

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
            trigger: stage,
            start: () => "top " + (nav?.offsetHeight || 0) + "px",
            end: () => "+=" + stage.clientHeight * 0.88,
            scrub: true,
            invalidateOnRefresh: true,
            onRefreshInit: fitWordmark,
          },
        });
        timeline.fromTo(heading, {
          scale: 1, y: 0, transformOrigin: "center center",
        }, {
          scale: 1.48,
          y: () => stage.clientHeight * 0.24,
          duration: 0.62,
          ease: "sine.inOut",
        }).to(heading, {
          scale: 0.34,
          y: () => stage.clientHeight * 0.43,
          duration: 0.38,
          ease: "sine.inOut",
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
