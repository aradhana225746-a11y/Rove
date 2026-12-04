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
        entrance.from(element.querySelector(".hero-copy p"), {
          opacity: 0, duration: 0.5,
        }, 0.4);
        entrance.from(element.querySelector(".hero-starburst"), {
          rotation: "-=14", opacity: 0, duration: 0.8,
        }, 0.15);
      } else {
        entrance.from(element.querySelectorAll(".page-intro, .profile-form, .tracker-filters"), {
          y: 10, opacity: 0, duration: 0.4, stagger: 0.06,
        }, 0.05);
      }
    }, element);

    // Pin only the hero and only when there is enough screen space to keep
    // the next section visible. Natural document scrolling always continues.
    if (view === "discover") {
      media.add("(min-width: 900px) and (min-height: 650px) and (prefers-reduced-motion: no-preference)", () => {
        const hero = element.querySelector<HTMLElement>(".hero");
        const feed = element.querySelector<HTMLElement>(".opportunity-feed");
        if (!hero || !feed) return;
        const scroll = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: hero,
            start: "top 24px",
            end: () => "+=" + Math.min(window.innerHeight * 0.18, 160),
            pin: true,
            scrub: 0.35,
            invalidateOnRefresh: true,
          },
        });
        scroll.to(element.querySelector(".hero-copy"), { y: -18, scale: 0.965, transformOrigin: "left center" }, 0);
        scroll.to(element.querySelector(".hero-starburst"), { rotation: "+=18", scale: 0.96 }, 0);
        scroll.fromTo(feed.querySelector(".feed-title"), { y: 16, opacity: 0.65 }, { y: 0, opacity: 1 }, 0);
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
