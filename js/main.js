/* Meetly — page micro-interactions: hero 3D orbit, entrance reveals, the
   how-it-works rail, role cards, footer watermark, deployment paths and the
   FAQ accordion. */
(() => {
  "use strict";

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SVG_NS = "http://www.w3.org/2000/svg";
  document.documentElement.classList.add("js");

  /* ScrollTrigger: batch callbacks into one rAF tick and ignore the iOS URL
     bar collapsing, so it doesn't re-measure every trigger mid-scroll. */

  if (window.gsap && window.ScrollTrigger) {
    ScrollTrigger.config({ limitCallbacks: true, ignoreMobileResize: true });
  }

  // GSAP speaks seconds; read the CSS motion tokens so the drawn figures stay
  // on the same scale as the rest of the page. Fallback is used if unreadable.
  const dur = (token, fallback) => {
    const raw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(token));
    return Number.isFinite(raw) ? raw / 1000 : fallback;
  };

  /* ---------------- Hero: orbital system diagram ----------------
     Meetly sits at the centre like a sun. Platform features travel on the
     inner orbit, trust guarantees on the outer one, turning in opposite
     directions at a slow, steady pace. One capability at a time is
     highlighted: a line of light connects it to the centre and the caption
     explains it. Hovering a planet stops the system and focuses it; the
     dots jump to any capability. Reduced motion shows the system still. */

  const orbit = document.getElementById("orbit");

  if (orbit) {
    const svgEl = orbit.querySelector(".orbit__svg");
    const nodeEls = Array.from(orbit.querySelectorAll(".orbit__node"));
    const hubEl = orbit.querySelector(".orbit__hub");
    const dotsEl = orbit.querySelector(".orbit__dots");
    const captionBody = orbit.querySelector(".orbit__caption-body");
    const capKicker = orbit.querySelector(".orbit__caption-kicker");
    const capTitle = orbit.querySelector(".orbit__caption-title");
    const capText = orbit.querySelector(".orbit__caption-text");

    const DWELL_MS = 3400;
    const TAU = Math.PI * 2;
    const SPEED = { inner: 0.09, outer: -0.05 }; // radians per second

    const make = (tag, attrs) => {
      const el = document.createElementNS(SVG_NS, tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      return el;
    };

    const ringDeco = make("circle", { class: "orbit__ring orbit__ring--deco" });
    const ringOuter = make("circle", { class: "orbit__ring orbit__ring--outer" });
    const ringInner = make("circle", { class: "orbit__ring orbit__ring--inner" });
    const beam = make("line", { class: "orbit__beam" });
    const pulse = make("circle", { class: "orbit__pulse", r: 3 });
    svgEl.append(ringDeco, ringOuter, ringInner, beam, pulse);

    const byRing = { inner: [], outer: [] };
    nodeEls.forEach((el) => byRing[el.dataset.ring === "inner" ? "inner" : "outer"].push(el));

    const nodes = nodeEls.map((el, i) => {
      const ring = el.dataset.ring === "inner" ? "inner" : "outer";
      const list = byRing[ring];
      return {
        el,
        i,
        ring,
        // Spread each ring evenly; offset the outer one so planets don't line up.
        base: (list.indexOf(el) / list.length) * TAU + (ring === "outer" ? Math.PI / list.length : -Math.PI / 2),
        label: el.querySelector(".orbit__label").textContent,
        desc: el.dataset.desc || "",
        x: 0,
        y: 0,
      };
    });

    const dots = nodes.map((n) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "orbit__dot";
      b.setAttribute("role", "tab");
      b.setAttribute("aria-label", n.label);
      b.addEventListener("click", () => focusOn(n.i, true));
      dotsEl.appendChild(b);
      return b;
    });

    let W = 0, H = 0, cx = 0, cy = 0, rOuter = 0, rInner = 0;
    const compactQuery = window.matchMedia("(max-width: 640px)");
    const rot = { inner: 0, outer: 0 };
    let expand = reducedMotion ? 1 : 0;
    let clock = 0;
    let active = -1;
    let paused = false;
    let lastSwitch = 0;
    let holdUntil = 0;
    let mx = 0, my = 0, tmx = 0, tmy = 0;
    // Scroll entrance: the panel starts slightly reclined and settles flat
    // as it reaches the middle of the screen.
    let scrollST = null;
    let scrollP = 1;
    if (!reducedMotion && window.ScrollTrigger) {
      scrollST = ScrollTrigger.create({ trigger: orbit, start: "top bottom", end: "top 30%" });
      scrollP = 0;
    }

    const easeOut = (t) => 1 - Math.pow(1 - t, 3);

    const measure = () => {
      W = orbit.clientWidth;
      H = orbit.clientHeight;
      const compact = compactQuery.matches;
      orbit.classList.toggle("is-compact", compact);
      cx = W / 2;
      cy = H * (compact ? 0.4 : 0.47);
      // 0.34H keeps the decorative ring (1.3 × rOuter) inside the frame.
      rOuter = compact ? Math.min(W * 0.4, H * 0.32) : Math.min(H * 0.34, W * 0.3);
      rInner = rOuter * 0.56;
      svgEl.setAttribute("viewBox", `0 0 ${W} ${H}`);
      hubEl.style.top = `${cy}px`;
      [ringDeco, ringOuter, ringInner].forEach((c) => { c.setAttribute("cx", cx); c.setAttribute("cy", cy); });
    };

    const render = () => {
      const e = easeOut(Math.min(1, expand));
      ringInner.setAttribute("r", (rInner * e).toFixed(1));
      ringOuter.setAttribute("r", (rOuter * e).toFixed(1));
      ringDeco.setAttribute("r", (rOuter * 1.3 * e).toFixed(1));

      nodes.forEach((n, idx) => {
        // Planets arrive on their orbits one after another.
        const local = reducedMotion ? 1 : easeOut(Math.min(1, Math.max(0, expand * 1.6 - idx * 0.05)));
        const a = n.base + rot[n.ring];
        const r = (n.ring === "inner" ? rInner : rOuter) * local;
        n.x = cx + Math.cos(a) * r;
        n.y = cy + Math.sin(a) * r;
        n.el.style.transform = `translate3d(${n.x.toFixed(1)}px, ${n.y.toFixed(1)}px, 0)`;
        n.el.style.opacity = local.toFixed(3);
        n.el.style.zIndex = idx === active ? "150" : "110";
      });

      // A line of light from the centre to the highlighted planet.
      const an = nodes[active];
      if (an) {
        beam.setAttribute("x1", cx.toFixed(1)); beam.setAttribute("y1", cy.toFixed(1));
        beam.setAttribute("x2", an.x.toFixed(1)); beam.setAttribute("y2", an.y.toFixed(1));
        beam.style.opacity = (0.55 * e).toFixed(3);
        if (reducedMotion) {
          pulse.style.opacity = "0";
        } else {
          const p = (clock * 0.6) % 1;
          pulse.setAttribute("cx", (cx + (an.x - cx) * p).toFixed(1));
          pulse.setAttribute("cy", (cy + (an.y - cy) * p).toFixed(1));
          pulse.style.opacity = (Math.sin(Math.PI * p) * e).toFixed(3);
        }
      }
    };

    let captionTimer = 0;
    const setCaption = (n) => {
      const apply = () => {
        capKicker.textContent = n.ring === "inner" ? "Platform" : "Trust & infrastructure";
        capTitle.textContent = n.label;
        capText.textContent = n.desc;
        captionBody.classList.remove("is-out");
      };
      clearTimeout(captionTimer);
      if (reducedMotion) { apply(); return; }
      captionBody.classList.add("is-out");
      captionTimer = setTimeout(apply, 220);
    };

    const focusOn = (i, byUser) => {
      if (i === active) return;
      active = i;
      nodes.forEach((m) => m.el.classList.toggle("is-active", m.i === i));
      dots.forEach((d, k) => {
        d.classList.toggle("is-active", k === i);
        d.setAttribute("aria-selected", k === i ? "true" : "false");
      });
      const d = dots[i];
      d.classList.remove("is-active");
      void d.offsetWidth;
      d.classList.add("is-active");
      setCaption(nodes[i]);
      lastSwitch = performance.now();
      if (byUser) holdUntil = performance.now() + DWELL_MS * 1.6;
      if (reducedMotion) render();
    };

    if (reducedMotion) orbit.classList.add("is-live");
    measure();
    focusOn(0, false);
    render();

    // Hovering a planet stops the system and focuses it.
    nodeEls.forEach((el, i) => {
      el.addEventListener("pointerenter", () => { paused = true; orbit.classList.add("is-paused"); focusOn(i, true); });
      el.addEventListener("pointerleave", () => { paused = false; orbit.classList.remove("is-paused"); holdUntil = performance.now() + 900; });
      el.addEventListener("click", () => focusOn(i, true));
    });
    hubEl.addEventListener("pointerenter", () => { paused = true; orbit.classList.add("is-paused"); });
    hubEl.addEventListener("pointerleave", () => { paused = false; orbit.classList.remove("is-paused"); });

    if (!reducedMotion) {
      let raf = 0, last = 0, started = 0, running = false;

      const tick = (now) => {
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
        last = now;
        if (!started) started = now;
        expand = Math.min(1, (now - started) / 1600);

        if (!paused && expand >= 1 && now - lastSwitch > DWELL_MS && now > holdUntil) {
          focusOn((active + 1) % nodes.length, false);
        }

        if (!paused) {
          rot.inner += dt * SPEED.inner;
          rot.outer += dt * SPEED.outer;
        }
        clock += dt;

        // The panel leans slightly toward the pointer.
        const k = 1 - Math.exp(-dt * 5);
        mx += (tmx - mx) * k;
        my += (tmy - my) * k;
        if (scrollST) scrollP += (scrollST.progress - scrollP) * (1 - Math.exp(-dt * 7));
        const sp = easeOut(Math.min(1, Math.max(0, scrollP)));
        orbit.style.transform =
          `perspective(1800px) rotateX(${((1 - sp) * 14 - my * 4).toFixed(2)}deg) ` +
          `rotateY(${(mx * 5).toFixed(2)}deg) scale(${(0.95 + 0.05 * sp).toFixed(4)})`;

        render();
        raf = requestAnimationFrame(tick);
      };

      const start = () => {
        if (running || document.hidden) return;
        running = true;
        orbit.classList.add("is-live");
        last = 0;
        raf = requestAnimationFrame(tick);
      };
      const stop = () => {
        running = false;
        cancelAnimationFrame(raf);
      };

      let onScreen = false;
      if ("IntersectionObserver" in window) {
        new IntersectionObserver((entries) => {
          onScreen = entries[0].isIntersecting;
          if (onScreen) start(); else stop();
        }, { threshold: 0.05 }).observe(orbit);
      } else {
        onScreen = true;
        start();
      }
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) stop(); else if (onScreen) start();
      });

      if (window.matchMedia("(hover: hover)").matches) {
        orbit.addEventListener("pointermove", (e) => {
          const box = orbit.getBoundingClientRect();
          tmx = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) - 0.5;
          tmy = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height)) - 0.5;
        });
        orbit.addEventListener("pointerleave", () => { tmx = tmy = 0; });
      }
    }

    let resizeFrame = 0;
    window.addEventListener("resize", () => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => { measure(); render(); });
    });
  }

  /* ---------------- Subtle entrance reveal ---------------- */

  const reveals = document.querySelectorAll(".reveal");

  if (reducedMotion) {
    reveals.forEach((el) => el.classList.add("is-in"));
  } else {
    // Above-the-fold elements get a timed, staggered cascade.
    let delay = 0;
    reveals.forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.92) {
        setTimeout(() => el.classList.add("is-in"), 40 + delay);
        delay += 60;
      }
    });

    // Anything below the fold reveals on scroll. threshold 0 rather than a
    // fraction so a tall .reveal (the FAQ list) still triggers; the bottom
    // rootMargin holds it back until the element is properly in view.
    if ("IntersectionObserver" in window && document.querySelectorAll(".reveal:not(.is-in)").length) {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            // Jumping to an anchor leaves earlier elements already past, so
            // settle those too rather than leaving them transparent.
            if (entry.isIntersecting || entry.boundingClientRect.bottom < 0) {
              entry.target.classList.add("is-in");
              io.unobserve(entry.target);
            }
          });
        },
        { threshold: 0, rootMargin: "0px 0px -8% 0px" }
      );
      document.querySelectorAll(".reveal:not(.is-in)").forEach((el) => io.observe(el));
    }
  }

  /* ---------------- Footer watermark ----------------
     The wordmark waits out of focus and transparent until the footer is on
     screen, then CSS resolves it. Watch the panel rather than the mark: the
     mark sits at the panel's bottom edge, so watching the mark itself would
     start the animation too late to play. */

  const watermark = document.querySelector(".footer__watermark");
  const watermarkScope = watermark ? watermark.closest(".footer__panel") : null;

  if (watermark) {
    if (reducedMotion || !("IntersectionObserver" in window) || !watermarkScope) {
      watermark.classList.add("is-in");
    } else {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            watermark.classList.add("is-in");
            io.disconnect();
          });
        },
        { threshold: 0 }
      );
      io.observe(watermarkScope);
    }
  }

  /* ---------------- Role cards ----------------
     Two separate states: `pinned` (click/Enter, sticks until Escape or a
     second click) and `hovered` (transient, from pointer/focus). hovered only
     shows when nothing is pinned, so a brush of the mouse can't steal it.

     Exactly one item carries data-selected; the list carries
     data-has-selection so CSS can mute the siblings. */

  const rolesList = document.getElementById("roles-list");

  if (rolesList) {
    const items = Array.from(rolesList.querySelectorAll(".roles__item"));
    const canHover = window.matchMedia("(hover: hover)").matches;
    let pinned = null;
    let hovered = null;

    const apply = () => {
      const active = pinned ?? hovered;
      items.forEach((item, i) => {
        const on = i === active;
        item.toggleAttribute("data-selected", on);
        const btn = item.querySelector(".role-card");
        if (btn) btn.setAttribute("aria-expanded", String(on));
      });
      rolesList.toggleAttribute("data-has-selection", active !== null);
    };

    const clear = () => {
      pinned = null;
      hovered = null;
      apply();
    };

    items.forEach((item, i) => {
      const btn = item.querySelector(".role-card");
      if (!btn) return;

      btn.addEventListener("click", () => {
        // Clicking the open card closes it again.
        pinned = pinned === i ? null : i;
        apply();
      });

      if (canHover) {
        item.addEventListener("pointerenter", () => {
          if (pinned === null) {
            hovered = i;
            apply();
          }
        });
        item.addEventListener("pointerleave", () => {
          if (pinned === null && hovered === i) {
            hovered = null;
            apply();
          }
        });
      }

      // Keyboard parity: focusing a card previews it, so tabbing through
      // reveals each role's permissions without needing Enter.
      btn.addEventListener("focus", () => {
        if (pinned === null) {
          hovered = i;
          apply();
        }
      });
      btn.addEventListener("blur", () => {
        if (pinned === null && hovered === i) {
          hovered = null;
          apply();
        }
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && (pinned !== null || hovered !== null)) {
        clear();
        // Return focus to the trigger so keyboard users keep their place.
        const active = pinned ?? hovered;
        if (active !== null) items[active]?.querySelector(".role-card")?.focus();
      }
    });

    apply();
  }

  /* ---------------- Guarantee word-by-word reveal ----------------
     The words become aria-hidden spans and the paragraph keeps its own text
     (pinned to aria-label first), so a screen reader still reads the whole
     sentence. With no JS or reduced motion, the plain text is already visible,
     so the claim is never withheld. */

  const guaranteeText = document.querySelector(".guarantee__text[data-split], .guarantee__text[data-split-plain]");

  if (guaranteeText) {
    if (reducedMotion) {
      // Nothing to animate: mark it revealed so no spans are left invisible.
      guaranteeText.classList.add("is-revealed");
    } else {
      const full = guaranteeText.textContent.trim();
      const words = full.split(/\s+/);
      // Pin the whole claim to aria-label before replacing it with spans.
      guaranteeText.setAttribute("aria-label", full);
      guaranteeText.textContent = "";
      const frag = document.createDocumentFragment();

      words.forEach((word, i) => {
        const span = document.createElement("span");
        span.className = "word";
        span.style.setProperty("--w", i);
        span.setAttribute("aria-hidden", "true");
        span.textContent = word;
        frag.appendChild(span);
        // A real space between inline-blocks, so wrapping still works.
        frag.appendChild(document.createTextNode(" "));
      });

      guaranteeText.appendChild(frag);

      const guarantee = guaranteeText.closest(".guarantee");
      if (guarantee && "IntersectionObserver" in window) {
        const revealWords = new IntersectionObserver(
          (entries, obs) => {
            entries.forEach((entry) => {
              if (!entry.isIntersecting) return;
              entry.target.classList.add("is-revealed");
              obs.unobserve(entry.target);
            });
          },
          // Low threshold + bottom-biased rootMargin: the statement sits low
          // in a tall block, so a higher bar could mean it never fires on a
          // short viewport — and it must never be left stuck at opacity 0.
          { threshold: 0.1, rootMargin: "0px 0px -12% 0px" }
        );
        revealWords.observe(guarantee);

        // Safety net in case the observer never fires.
        window.setTimeout(() => guaranteeText.classList.add("is-revealed"), 4000);
      } else {
        guaranteeText.classList.add("is-revealed");
      }
    }
  }

  /* ---------------- Deployment paths ----------------
     The Y figure draws in three beats as the section enters: the trunk first,
     then each branch. Sequenced so "one platform, two ways" reads as a split
     rather than a decoration.

     Each path is dash-normalised to its own length once, then GSAP scrubs the
     offset — rewind-safe, so a refresh can't strand a half-drawn branch. */

  const pathsSection = document.getElementById("deploy");

  if (pathsSection) {
    const diagram = pathsSection.querySelector(".paths__diagram");
    const trunk = pathsSection.querySelector(".paths__trunk");
    const branches = pathsSection.querySelectorAll(".paths__branch");
    const cards = pathsSection.querySelectorAll(".path-card");

    // The Y is measured, not hard-coded: the viewBox is set to the element's
    // real pixel box and the branch ends are solved from each card's measured
    // centre — the same approach the flow rail uses to stay on its markers.
    const buildPaths = () => {
      if (!diagram || !trunk || !branches.length || !cards.length) return;
      const w = diagram.clientWidth;
      const h = diagram.clientHeight;
      if (w < 10 || h < 10) return;

      diagram.querySelector(".paths__lines").setAttribute("viewBox", `0 0 ${w} ${h}`);

      const box = diagram.getBoundingClientRect();
      const centreOf = (el) => {
        const r = el.getBoundingClientRect();
        return r.left + r.width / 2 - box.left;
      };
      const node = diagram.querySelector(".paths__node");
      const top = node ? node.getBoundingClientRect().height + 6 : 8;
      const split = Math.round(h * 0.5);
      const mid = w / 2;
      const knee = split + 12;
      const r = 12;
      // Branches stop just short of the panels; a full-height tail reads as a
      // box side.
      const land = h - 10;

      trunk.setAttribute("d", `M ${mid} ${top} V ${split}`);

      branches.forEach((b, i) => {
        const target = centreOf(cards[i]);
        const dir = target < mid ? -1 : 1;
        b.setAttribute(
          "d",
          `M ${mid} ${split} V ${knee - r} Q ${mid} ${knee} ${mid + dir * r} ${knee} ` +
          `H ${target - dir * r} Q ${target} ${knee} ${target} ${knee + r} V ${land}`
        );
      });
    };

    if (trunk && branches.length) {
      if (reducedMotion || !window.gsap) {
        // Calm mode: show the finished figure rather than an empty box.
        [trunk, ...branches].forEach((el) => {
          el.style.strokeDashoffset = "0";
        });
      } else {
        const lines = [trunk, ...branches];
        buildPaths();

        // A current runs down the Y once it's drawn: a dashed copy of each
        // line, animated by CSS, faded in at the end of the timeline.
        const flows = lines.map((l) => {
          const c = l.cloneNode(false);
          c.setAttribute("class", "paths__flow");
          l.parentNode.appendChild(c);
          return c;
        });
        const syncFlows = () => flows.forEach((c, i) => c.setAttribute("d", lines[i].getAttribute("d")));
        syncFlows();

        // Re-arm each line's dashes at full length; the timeline drives the
        // offset, so this only runs when geometry changes.
        const prepare = () => {
          lines.forEach((el) => {
            const len = el.getTotalLength();
            el.style.strokeDasharray = `${len}`;
            el.style.strokeDashoffset = `${len}`;
          });
        };
        prepare();

        // One timeline for the page's life — deliberately not rebuilt on resize.
        // Recreating it (and calling ScrollTrigger.refresh() from the resize
        // handler) makes refresh fire another resize, re-enters the handler and
        // spins the main thread. A rebuild only re-solves geometry and dashes,
        // leaving this timeline untouched.
        const tl = gsap.timeline({
          scrollTrigger: {
            id: "deploy-paths",
            trigger: pathsSection,
            start: "top 72%",
            end: "bottom 62%",
            toggleActions: "play none none reverse",
          },
        });
        // Beat 1: the trunk falls from the node.
        tl.to(trunk, { strokeDashoffset: 0, duration: dur("--dur-4", 0.48), ease: "power2.out" }, 0)
          // Beat 2: the branches run out to each panel, overlapping slightly
          // so the pair reads as one split rather than two separate events.
          .to(branches, { strokeDashoffset: 0, duration: dur("--dur-5", 0.72), ease: "power2.out", stagger: 0.12 }, 0.33)
          .call(() => pathsSection.classList.toggle("is-flowing", !tl.reversed()));

        let frame = 0;
        const schedule = () => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => {
            // Remember how far the figure had drawn, re-solve, re-measure,
            // then put the timeline back where it was.
            const at = tl.progress();
            buildPaths();
            syncFlows();
            prepare();
            tl.progress(at, true).pause();
          });
        };
        window.addEventListener("resize", schedule);
        window.addEventListener("load", schedule);
        if (document.fonts && document.fonts.ready) {
          document.fonts.ready.then(schedule).catch(() => {});
        }
      }
    }
  }

  /* ---------------- FAQ accordion ----------------
     One answer open at a time. Height animates via CSS grid-template-rows
     0fr -> 1fr, so JS only flips the class and ARIA state — no measuring.

     Keyboard follows the WAI-ARIA accordion pattern: Enter/Space toggle,
     arrows/Home/End move focus, Escape closes and keeps focus. Arrows move
     focus only — they don't open anything. */

  const faqList = document.getElementById("faq-list");

  if (faqList) {
    const items = Array.from(faqList.querySelectorAll(".faq__item"));
    const triggers = items.map((item) => item.querySelector(".faq__q")).filter(Boolean);

    const setOpen = (item, open) => {
      const btn = item.querySelector(".faq__q");
      item.classList.toggle("is-open", open);
      if (btn) btn.setAttribute("aria-expanded", String(open));
    };

    const closeAll = (except) => {
      items.forEach((item) => {
        if (item !== except) setOpen(item, false);
      });
    };

    triggers.forEach((btn, i) => {
      const item = items[i];

      btn.addEventListener("click", () => {
        const willOpen = btn.getAttribute("aria-expanded") !== "true";
        // Opening one closes the rest, so exactly one panel is ever open.
        closeAll(willOpen ? item : null);
        setOpen(item, willOpen);
      });

      btn.addEventListener("keydown", (e) => {
        const last = triggers.length - 1;
        let next = null;

        switch (e.key) {
          case "ArrowDown": next = i === last ? 0 : i + 1; break;
          case "ArrowUp":   next = i === 0 ? last : i - 1; break;
          case "Home":      next = 0; break;
          case "End":       next = last; break;
          case "Escape": {
            if (btn.getAttribute("aria-expanded") === "true") {
              setOpen(item, false);
              e.preventDefault();
            }
            return;
          }
          default: return;
        }

        e.preventDefault();
        triggers[next].focus();
      });
    });

    // Nothing is open on load: a list of eight open panels would be a wall.
    items.forEach((item) => setOpen(item, false));
  }

  /* ---------------- Final CTA ----------------
     The closing figure is drawn, not faded: each stroke is dash-normalised to
     its own length, then the offset scrubs to zero in sequence — page edge,
     leading sheet, back sheet, seal. It sits behind the words and finishes
     first, so the copy stays readable.

     One timeline, never rebuilt; no geometry to re-solve, so no resize handler.
     Under reduced motion the figure is simply shown, fully drawn. */

  const finale = document.getElementById("demo");

  if (finale) {
    const figure = finale.querySelector(".finale__figure");

    if (figure) {
      const beats = [
        figure.querySelector(".finale__sheet"),
        figure.querySelector(".finale__sheet--back"),
        figure.querySelector(".finale__seal"),
      ].filter(Boolean);

      const strokes = [];
      beats.forEach((g) => {
        g.querySelectorAll("path, rect, circle").forEach((el) => {
          const len = el.getTotalLength ? el.getTotalLength() : 0;
          if (!len || !isFinite(len)) return;
          el.style.strokeDasharray = `${len}`;
          strokes.push({ el, len });
        });
      });

      if (reducedMotion || !window.gsap) {
        // Calm mode: the finished figure, not an empty box.
        strokes.forEach((s) => {
          s.el.style.strokeDashoffset = "0";
        });
      } else if (strokes.length) {
        strokes.forEach((s) => {
          s.el.style.strokeDasharray = `${s.len}`;
          s.el.style.strokeDashoffset = `${s.len}`;
        });

        const tl = gsap.timeline({
          scrollTrigger: {
            id: "finale-figure",
            trigger: finale,
            start: "top 78%",
            end: "bottom bottom",
            toggleActions: "play none none reverse",
          },
        });

        // Draw each beat in turn; the whole figure finishes in about a second.
        let at = 0;
        beats.forEach((g) => {
          // Animate the elements, not the { el, len } wrappers — GSAP would
          // tween properties on the wrapper object and leave the stroke alone.
          const els = strokes.filter((s) => g.contains(s.el)).map((s) => s.el);
          if (!els.length) return;
          tl.to(els, { strokeDashoffset: 0, duration: dur("--dur-4", 0.48), ease: "power2.out", stagger: 0.08 }, at);
          at += 0.34;
        });
      }
    }
  }
})();

/* Meetly — a few gentle pointer touches: the header gains a shadow on
   scroll, and cards tilt slightly toward the cursor. Pointer effects are skipped on touch screens and under
   reduced motion. */
(() => {
  "use strict";

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pointerFx = window.matchMedia("(hover: hover) and (pointer: fine)").matches && !reducedMotion;

  /* ---------------- Header: shadow once scrolled ---------------- */

  const header = document.querySelector(".site-header");
  if (header) {
    const update = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
    window.addEventListener("scroll", update, { passive: true });
    update();
  }

  /* ---------------- Cards: a slight 3D tilt toward the cursor ---------------- */

  const tilt = (el, max = 4) => {
    el.classList.add("tilt");
    let rx = 0, ry = 0, trx = 0, try_ = 0, raf = 0, hovering = false;

    const step = () => {
      rx += (trx - rx) * 0.12;
      ry += (try_ - ry) * 0.12;
      if (!hovering && Math.abs(rx) < 0.02 && Math.abs(ry) < 0.02) {
        el.style.transform = "";
        el.classList.remove("is-tilting");
        raf = 0;
        return;
      }
      el.style.transform = `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-3px)`;
      raf = requestAnimationFrame(step);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(step); };

    el.addEventListener("pointerenter", () => {
      if (el.classList.contains("reveal") && !el.classList.contains("is-in")) return;
      hovering = true;
      el.classList.add("is-tilting");
      kick();
    });
    el.addEventListener("pointermove", (e) => {
      if (!hovering) return;
      const r = el.getBoundingClientRect();
      try_ = ((e.clientX - r.left) / r.width - 0.5) * max * 2;
      trx = -((e.clientY - r.top) / r.height - 0.5) * max * 2;
      kick();
    });
    el.addEventListener("pointerleave", () => {
      hovering = false;
      trx = try_ = 0;
      kick();
    });
  };

  if (pointerFx) {
    // Industry cards are left out: their 3D scroll story owns their transform.
    document.querySelectorAll(".solution-card, .path-card, .deploy__card").forEach((el) => tilt(el));
  }
})();

/* Meetly — scroll stories. Each section gets the motion that explains it:
     Solution      scattered pieces of a meeting assemble into four steps (pinned)
     How it works  the eight steps travel sideways on one track (pinned)
     Architecture  one platform, then isolated organizations, then their
                   boundaries, while the camera settles from an angle (pinned)
     Security      protection layers settle onto a document as you scroll
     Who it is for the industry cards are dealt from a deck into a row (pinned)
   Desktop and small screens get separate versions through gsap.matchMedia,
   which also reverts every tween, inline style and ScrollTrigger when the
   breakpoint changes. Reduced motion gets the finished state, no pins. */
(() => {
  "use strict";
  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);

  const mm = gsap.matchMedia();
  // A section only pins where its pinned layout fits the screen; anywhere
  // else it plays its unpinned version, so nothing is ever cut off.
  const REDUCE = "(prefers-reduced-motion: reduce)";
  const MEDIA = { desktop: "(min-width: 900px)", reduce: REDUCE };
  const PIN = {
    solution: "(min-width: 1081px) and (min-height: 660px)",
    how: "(min-width: 900px) and (min-height: 620px)",
    arch: "(min-width: 900px) and (min-height: 700px)",
    industries: "(min-width: 1081px) and (min-height: 720px)",
  };

  /* ---------------- Solution: from scattered to organized ---------------- */

  const solution = document.getElementById("solution");
  if (solution) {
    mm.add({ desktop: PIN.solution, reduce: REDUCE }, (ctx) => {
      const { desktop, reduce } = ctx.conditions;
      if (reduce) return;
      const grid = solution.querySelector(".solution__cards");
      const cards = gsap.utils.toArray(".solution-card", solution);
      if (!cards.length) return;

      if (!desktop) {
        gsap.from(cards, {
          autoAlpha: 0, y: 36, rotationX: 16, transformPerspective: 900, transformOrigin: "50% 100%",
          duration: 0.8, stagger: 0.1, ease: "power3.out",
          scrollTrigger: { trigger: grid, start: "top 82%" },
        });
        return;
      }

      solution.classList.add("is-armed", "is-pinned");
      const chips = cards.map((c) => c.querySelector(".solution-card__loose"));
      const insides = cards.flatMap((c) => Array.from(c.querySelectorAll(".solution-card__top, .solution-card__body")));
      // Where each piece starts: thrown across the row, crossing its neighbours.
      const scatter = [[150, -70, -9], [300, 64, 7], [-280, -84, -5], [-170, 58, 10]];

      gsap.set(chips, {
        xPercent: -50, yPercent: -50,
        x: (i) => scatter[i][0], y: (i) => scatter[i][1], rotation: (i) => scatter[i][2],
      });
      gsap.set(cards, { backgroundColor: "rgba(255,255,255,0)", borderColor: "rgba(226,232,240,0)" });
      gsap.set(insides, { autoAlpha: 0, y: 14 });
      // Until a card has faded in, it takes no hover outline or tilt.
      const ghost = () => cards.forEach((c, i) => c.classList.toggle("is-ghost", tl.time() < 1.6 + i * 0.12));

      const tl = gsap.timeline({
        defaults: { ease: "power2.inOut" },
        onUpdate: ghost,
        scrollTrigger: {
          trigger: solution,
          start: "top top",
          end: () => `+=${Math.round(window.innerHeight * 1.1)}`,
          pin: true,
          scrub: 0.6,
          refreshPriority: 3,
          invalidateOnRefresh: true,
        },
      });
      ghost();
      tl
        .to(chips, { x: 0, y: 0, rotation: 0, duration: 1.2, stagger: 0.12 }, 0.2)
        .to(chips, { scale: 0.86, autoAlpha: 0, duration: 0.4, stagger: 0.12, ease: "power1.in" }, 1.3)
        .to(cards, { backgroundColor: "#FFFFFF", borderColor: "#E2E8F0", duration: 0.5, stagger: 0.12, ease: "none" }, 1.35)
        .to(insides, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.06, ease: "power2.out" }, 1.45)
        .to({}, { duration: 0.4 });

      return () => {
        solution.classList.remove("is-armed", "is-pinned");
        cards.forEach((c) => c.classList.remove("is-ghost"));
      };
    });
  }

  /* ---------------- How it works: steps on one track ---------------- */

  const how = document.getElementById("how");
  const steps = how && how.querySelector(".steps");
  if (steps) {
    const viewport = steps.querySelector(".steps__viewport");
    const lane = steps.querySelector(".steps__lane");
    const rail = steps.querySelector(".steps__rail");
    const fill = steps.querySelector(".steps__fill");
    const items = Array.from(steps.querySelectorAll(".step"));
    const markers = items.map((s) => s.querySelector(".step__marker"));
    const cards = items.map((s) => s.querySelector(".step__card"));
    const nowEl = steps.querySelector(".steps__now");
    const barFill = steps.querySelector(".steps__bar-fill");
    const n = items.length;

    // Seat the rail exactly between the first and last markers.
    const layoutRail = (vertical) => {
      const lb = lane.getBoundingClientRect();
      const a = markers[0].getBoundingClientRect();
      const b = markers[n - 1].getBoundingClientRect();
      if (vertical) {
        Object.assign(rail.style, {
          left: `${a.left - lb.left + a.width / 2 - 1}px`, top: `${a.top - lb.top + a.height / 2}px`,
          height: `${b.top - a.top}px`, width: "",
        });
      } else {
        Object.assign(rail.style, {
          left: `${a.left - lb.left + a.width / 2}px`, top: `${a.top - lb.top + a.height / 2 - 1}px`,
          width: `${b.left - a.left}px`, height: "",
        });
      }
    };

    const setState = (cur, p) => {
      items.forEach((s, i) => {
        s.classList.toggle("is-done", i < cur);
        s.classList.toggle("is-current", i === cur);
      });
      fill.style.setProperty("--p", p.toFixed(4));
      if (nowEl) nowEl.textContent = String(cur + 1).padStart(2, "0");
      if (barFill) barFill.style.transform = `scaleX(${p.toFixed(4)})`;
    };

    mm.add({ desktop: PIN.how, reduce: REDUCE }, (ctx) => {
      const { desktop, reduce } = ctx.conditions;
      if (reduce) return;
      steps.classList.add("is-armed", desktop ? "is-track" : "is-vertical");

      if (desktop) {
        how.classList.add("is-pinned");
        // The lane carries side padding equal to the edge fades, so the first
        // and last cards finish clear of them.
        const distance = () => Math.max(0, lane.scrollWidth - viewport.clientWidth);

        // Cards turn slightly to face the centre of the track: depth without
        // ever changing a card's size.
        const turn = () => {
          const vb = viewport.getBoundingClientRect();
          const mid = vb.left + vb.width / 2;
          cards.forEach((c, i) => {
            const r = c.getBoundingClientRect();
            const d = Math.max(-1, Math.min(1, (r.left + r.width / 2 - mid) / (vb.width / 2)));
            const lift = items[i].classList.contains("is-current") ? -6 : 0;
            c.style.transform = `perspective(1000px) rotateY(${(-d * 10).toFixed(2)}deg) translateY(${lift}px)`;
          });
        };

        layoutRail(false);
        setState(0, 0);
        gsap.to(lane, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: {
            trigger: how,
            start: "top top",
            end: () => `+=${Math.round(Math.max(window.innerHeight * 1.8, distance() * 1.8))}`,
            pin: true,
            scrub: 0.6,
            refreshPriority: 2,
            invalidateOnRefresh: true,
            onRefresh: () => layoutRail(false),
          },
          onUpdate() {
            const p = this.progress();
            setState(Math.round(p * (n - 1)), p);
            turn();
          },
        });
        turn();
      } else {
        layoutRail(true);
        setState(0, 0);
        ScrollTrigger.create({
          trigger: steps.querySelector(".steps__track"),
          start: "top 65%",
          end: "bottom 65%",
          onRefresh: () => layoutRail(true),
          onUpdate(self) {
            const line = window.innerHeight * 0.65;
            let cur = 0;
            markers.forEach((m, i) => { if (m.getBoundingClientRect().top < line) cur = i; });
            setState(cur, self.progress);
          },
        });
      }

      return () => {
        steps.classList.remove("is-armed", "is-track", "is-vertical");
        how.classList.remove("is-pinned");
        cards.forEach((c) => { c.style.transform = ""; });
        rail.removeAttribute("style");
        items.forEach((s) => s.classList.remove("is-done", "is-current"));
      };
    });
  }

  /* ---------------- Architecture: one platform, isolated organizations ---------------- */

  const arch = document.getElementById("architecture");
  if (arch) {
    const plane = arch.querySelector(".arch__plane");
    const core = arch.querySelector(".arch__core");
    const tenants = Array.from(arch.querySelectorAll(".arch__tenant"));
    const links = Array.from(arch.querySelectorAll(".arch__link"));
    const fences = tenants.map((t) => t.querySelector(".arch__fence"));
    const locks = tenants.map((t) => t.querySelector(".arch__lock"));
    const stepLis = Array.from(arch.querySelectorAll(".arch__step"));

    const setStep = (k) => stepLis.forEach((li, i) => {
      li.classList.toggle("is-current", i === k);
      li.classList.toggle("is-past", i < k);
    });

    // Curves from the platform's sides to each organization's boundary.
    // Offsets are layout coordinates, so the plane's 3D turn doesn't skew them.
    const buildLinks = () => {
      const left = core.offsetLeft;
      const right = left + core.offsetWidth;
      const cy = core.offsetTop + core.offsetHeight / 2;
      tenants.forEach((t, i) => {
        const isLeft = t.offsetLeft + t.offsetWidth / 2 < left;
        const ex = isLeft ? t.offsetLeft + t.offsetWidth + 9 : t.offsetLeft - 9;
        const ey = t.offsetTop + t.offsetHeight / 2;
        const sx = isLeft ? left : right;
        const sy = cy + (ey < cy ? -18 : 18);
        const mx = (sx + ex) / 2;
        links[i].setAttribute("d", `M${sx} ${sy} C${mx} ${sy} ${mx} ${ey} ${ex} ${ey}`);
      });
    };
    buildLinks();
    window.addEventListener("load", buildLinks);

    const closed = "inset(0% 100% 100% 0% round 17px)";
    const open = "inset(0% 0% 0% 0% round 17px)";

    mm.add({ desktop: PIN.arch, reduce: REDUCE }, (ctx) => {
      const { desktop, reduce } = ctx.conditions;
      if (reduce) return;

      if (!desktop) {
        buildLinks();
        gsap.timeline({ scrollTrigger: { trigger: plane, start: "top 78%" } })
          .from(core, { autoAlpha: 0, y: 20, duration: 0.6, ease: "power2.out" })
          .from(tenants, { autoAlpha: 0, y: 30, rotationX: 20, transformPerspective: 800, stagger: 0.12, duration: 0.7, ease: "power3.out" }, "-=0.2")
          .from(links, { strokeDashoffset: 1, duration: 0.7, stagger: 0.1, ease: "power1.inOut" }, "-=0.3")
          .from(fences, { clipPath: closed, duration: 0.7, stagger: 0.1, ease: "power1.inOut" }, "-=0.4")
          .from(locks, { scale: 0, autoAlpha: 0, stagger: 0.1, duration: 0.35, ease: "back.out(2)" }, "-=0.3");
        return;
      }

      arch.classList.add("is-armed", "is-pinned");
      buildLinks();
      setStep(0);

      gsap.set(plane, { rotationX: 54, rotationZ: -10, scale: 0.84, y: 30 });
      gsap.set(core, { scale: 0.8 });
      gsap.set(tenants, { autoAlpha: 0, z: -140, y: 50 });
      gsap.set(links, { strokeDashoffset: 1 });
      gsap.set(fences, { clipPath: closed });
      gsap.set(locks, { scale: 0, autoAlpha: 0 });

      // Timeline positions where each caption step begins.
      const marks = [0, 1, 3.2, 4.8, 6.4];
      gsap.timeline({
        defaults: { ease: "power2.out" },
        scrollTrigger: {
          trigger: arch,
          start: "top top",
          end: () => `+=${Math.round(window.innerHeight * 2.4)}`,
          pin: true,
          scrub: 0.7,
          refreshPriority: 1,
          invalidateOnRefresh: true,
          onRefresh: buildLinks,
        },
        onUpdate() {
          const t = this.time();
          let k = 0;
          marks.forEach((m, i) => { if (t >= m - 0.05) k = i; });
          setStep(k);
        },
      })
        // 1. The platform appears.
        .to(core, { scale: 1, duration: 1 }, 0)
        // 2. Organizations rise into place one by one.
        .to(tenants, { autoAlpha: 1, z: 0, y: 0, duration: 1.2, stagger: 0.3 }, 1)
        // 3. Connections draw out from the platform.
        .to(links, { strokeDashoffset: 0, duration: 1, stagger: 0.18, ease: "power1.inOut" }, 3.2)
        // 4. Each organization's boundary closes around it.
        .to(fences, { clipPath: open, duration: 1, stagger: 0.15, ease: "power1.inOut" }, 4.8)
        .to(locks, { scale: 1, autoAlpha: 1, duration: 0.4, stagger: 0.15, ease: "back.out(2)" }, 5.4)
        // 5. The camera settles to face the finished diagram.
        .to(plane, { rotationX: 0, rotationZ: 0, scale: 1, y: 0, duration: 2, ease: "power2.inOut" }, 6.4)
        .to({}, { duration: 0.6 });

      return () => {
        arch.classList.remove("is-armed", "is-pinned");
        stepLis.forEach((li, i) => { li.classList.toggle("is-current", i === 0); li.classList.remove("is-past"); });
      };
    });
  }

  /* ---------------- Security: layers settle onto the document ---------------- */

  const shield = document.querySelector(".shield");
  if (shield) {
    const layers = Array.from(shield.querySelectorAll(".shield__layer"));
    const items = Array.from(shield.querySelectorAll(".controls__item"));
    const seal = shield.querySelector(".shield__seal");
    const GAP = 0.7;   // timeline time between layers
    const LAND = 0.8;  // when a layer counts as landed

    mm.add(MEDIA, (ctx) => {
      if (ctx.conditions.reduce) return;
      shield.classList.add("is-armed");

      const restZ = (i) => 20 + i * 16;
      gsap.set(layers, { z: (i) => restZ(i) + 200, autoAlpha: 0 });
      gsap.set(seal, { z: 260, autoAlpha: 0, scale: 0.6 });

      const tl = gsap.timeline({
        scrollTrigger: { trigger: shield, start: "top 72%", end: "bottom 62%", scrub: 0.6 },
        onUpdate() {
          const t = this.time();
          let last = -1;
          items.forEach((it, i) => {
            const on = t >= i * GAP + LAND;
            it.classList.toggle("is-on", on);
            if (on) last = i;
          });
          layers.forEach((l, i) => l.classList.toggle("is-last", i === last && last < layers.length - 1));
        },
      });
      layers.forEach((l, i) => tl.to(l, { z: restZ(i), autoAlpha: 1, duration: 1, ease: "power2.out" }, i * GAP));
      tl.to(seal, { z: 132, autoAlpha: 1, scale: 1, duration: 0.8, ease: "back.out(1.6)" }, layers.length * GAP + 0.2);

      return () => {
        shield.classList.remove("is-armed");
        items.forEach((it) => it.classList.remove("is-on"));
        layers.forEach((l) => l.classList.remove("is-last"));
      };
    });
  }

  /* ---------------- Who it is for: cards dealt from a deck ---------------- */

  const industries = document.getElementById("industries");
  if (industries) {
    mm.add({ desktop: PIN.industries, reduce: REDUCE }, (ctx) => {
      const { desktop, reduce } = ctx.conditions;
      // Smaller screens keep the CSS reveal (cards tip up as they arrive).
      if (reduce || !desktop) return;
      const cards = gsap.utils.toArray(".industry", industries);
      if (!cards.length) return;
      const icons = cards.map((c) => c.querySelector(".industry__icon"));

      industries.classList.add("is-armed", "is-pinned");
      const n = cards.length;
      const mid = (n - 1) / 2;
      // The heading joins the scrubbed timeline instead of waiting on the
      // reveal observer, which can miss it once the section is pinned.
      const head = gsap.utils.toArray(".industries__head .reveal", industries);
      head.forEach((el) => el.classList.add("is-in"));

      // How far each card sits from the middle of the row: the deck forms
      // there. Layout offsets, so transforms already applied don't skew it.
      const centre = (c) => c.offsetLeft + c.offsetWidth / 2;
      const toMiddle = (i) => (centre(cards[0]) + centre(cards[n - 1])) / 2 - centre(cards[i]);

      // The first card dealt sits on top of the deck.
      gsap.set(cards, { zIndex: (i) => n - i, transformOrigin: "50% 100%" });
      gsap.set(icons, { scale: 0.4, autoAlpha: 0 });

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: industries,
          start: "top top",
          end: () => `+=${Math.round(window.innerHeight * 2)}`,
          pin: true,
          scrub: 0.7,
          invalidateOnRefresh: true,
        },
      });

      // 1. Heading rises; the deck lifts out of the table, lying back and
      //    slightly splayed.
      tl.from(head, { autoAlpha: 0, y: 24, duration: 0.4, stagger: 0.08, ease: "power2.out" }, 0)
        .fromTo(cards,
          { autoAlpha: 0, x: toMiddle, y: 90, z: (i) => -60 - i * 26, rotationX: 62, rotationY: 0, rotationZ: (i) => (i - mid) * 4, scale: 0.9 },
          { autoAlpha: 1, y: 20, z: (i) => -i * 26, rotationX: 48, duration: 0.6, stagger: 0.04, ease: "power2.out" }, 0.15);

      // 2. Each card is dealt: it lifts toward you, swings round on its way
      //    out, then drops flat into its slot while its icon pops in.
      cards.forEach((card, i) => {
        const t = 0.9 + i * 0.32;
        tl.to(card, {
          x: () => toMiddle(i) * 0.4, y: -18, z: 90,
          rotationX: 14, rotationY: (i - mid) * -16, rotationZ: 0, scale: 1,
          duration: 0.45, ease: "power2.out",
        }, t)
          .to(card, { x: 0, y: 0, z: 0, rotationX: 0, rotationY: 0, scale: 1, duration: 0.55, ease: "power3.inOut" }, t + 0.45)
          .to(icons[i], { scale: 1, autoAlpha: 1, duration: 0.35, ease: "back.out(2.4)" }, t + 0.8);
      });

      // 3. A ripple across the finished row, so it settles rather than stops.
      tl.to(cards, { y: -12, duration: 0.25, stagger: 0.07, ease: "sine.out" }, ">")
        .to(cards, { y: 0, duration: 0.25, stagger: 0.07, ease: "sine.in" }, "<0.25")
        .to({}, { duration: 0.5 });

      return () => industries.classList.remove("is-armed", "is-pinned");
    });
  }

  // Pins first, top to bottom, then everything else measures against them.
  ScrollTrigger.sort();
  window.addEventListener("load", () => ScrollTrigger.refresh());
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ScrollTrigger.refresh()).catch(() => {});
})();
