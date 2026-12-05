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

    media.add("(prefers-reduced-motion: no-preference)", () => {
      const entrance = gsap.timeline({ defaults: { ease: "power2.out" } });
      entrance.from(element.querySelectorAll(".primary-nav button"), {
        opacity: 0, duration: 0.3, stagger: 0.04,
      });

      if (view === "discover") {
        entrance.from(element.querySelectorAll(".hero-line > span"), {
          yPercent: 105, opacity: 0, duration: 0.65, stagger: 0.12,
        }, 0.08);
      } else {
        entrance.from(element.querySelectorAll(".page-intro, .profile-form, .tracker-filters"), {
          y: 10, opacity: 0, duration: 0.4, stagger: 0.06,
        }, 0.05);
      }
    }, element);

    // The feed keeps its natural document position. It scrolls over the
    // briefly pinned opening while the wordmark shrinks in both directions.
    if (view === "discover") {
      media.add({
        desktop: "(min-width: 900px) and (min-height: 650px)",
        motion: "(prefers-reduced-motion: no-preference)",
      }, context => {
        if (!context.conditions?.motion) return;
        const desktop = Boolean(context.conditions.desktop);
        const hero = element.querySelector<HTMLElement>(".hero");
        const feed = element.querySelector<HTMLElement>(".opportunity-feed");
        if (!hero || !feed) return;
        const heading = hero.querySelector("h1");
        const navHeight = () => element.querySelector(".site-header")?.getBoundingClientRect().height || 0;
        if (!heading) return;
        gsap.to(heading, {
          scale: desktop ? 0.33 : 0.42,
          transformOrigin: "center center",
          // Front-load the shrink so the ticker never cuts through a huge wordmark.
          ease: "power3.out",
          scrollTrigger: {
            trigger: hero,
            start: () => "top " + navHeight() + "px",
            end: () => "+=" + window.innerHeight * (desktop ? 1.3 : 1.05),
            pin: true,
            pinSpacing: false,
            scrub: 0.35,
            invalidateOnRefresh: true,
          },
        });

        const sections = [
          element.querySelector(".opportunity-marquee"),
          feed.querySelector(".feed-title"),
          feed.querySelector(".feed-nav"),
          feed.querySelector(".toolbar"),
          feed.querySelector(".result-line"),
        ];
        sections.forEach(section => {
          if (!section) return;
          gsap.fromTo(section, { y: desktop ? 16 : 8, opacity: 0.6 }, {
            y: 0, opacity: 1, ease: "none", immediateRender: false,
            scrollTrigger: {
              trigger: section, start: "top 98%", end: "top 80%",
              scrub: 0.25, invalidateOnRefresh: true,
            },
          });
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
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const cards = element.querySelectorAll<HTMLElement>(".opportunity-card");
      const context = gsap.context(() => {}, element);
      ScrollTrigger.batch(cards, {
        start: "top 96%",
        once: true,
        interval: 0.1,
        batchMax: 3,
        onEnter: batch => {
          // Targets stay visible until their reveal actually starts. Batch
          // callbacks run later, so explicitly attach tweens to this context.
          context.add(() => {
            gsap.fromTo(batch, { y: 16, opacity: 0 }, {
              y: 0, opacity: 1, duration: 0.42, stagger: 0.06,
              ease: "power2.out", clearProps: "transform,opacity",
            });
          });
        },
      });
      return () => context.revert();
    }, element);
    ScrollTrigger.refresh();
    return () => media.revert();
  }, [root, view, ready, cardIds]);
}
