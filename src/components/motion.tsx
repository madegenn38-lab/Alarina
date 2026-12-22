"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type ReactNode,
} from "react";

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Fades, lifts and un-blurs its children the first time they scroll into view.
 * Content stays visible when JavaScript is off (see `@media (scripting: enabled)` in globals.css).
 */
export function Reveal({
  children,
  as: Tag = "div",
  delay = 0,
  className = "",
  style,
}: {
  children: ReactNode;
  as?: ElementType;
  delay?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    // Reduced-motion users never see the hidden state: CSS overrides it.
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.08 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      className={`reveal ${className}`}
      data-shown={shown ? "true" : "false"}
      style={{ ...style, "--reveal-delay": `${delay}ms` } as CSSProperties}
    >
      {children}
    </Tag>
  );
}

/** Toggles `data-scrolled` on the sticky header once the page leaves the top. */
export function ScrollHeader({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={className} data-scrolled={scrolled ? "true" : undefined}>
      {children}
    </header>
  );
}

const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789₦%#";

/** Cycles through phrases, scrambling letters into place between them. */
export function ScrambleText({
  phrases,
  interval = 3200,
}: {
  phrases: string[];
  interval?: number;
}) {
  const [text, setText] = useState(phrases[0]);
  const [scrambling, setScrambling] = useState(false);
  const longest = phrases.reduce((a, b) => (b.length > a.length ? b : a), "");

  useEffect(() => {
    if (prefersReducedMotion() || phrases.length < 2) return;
    let index = 0;
    let frame = 0;
    let raf = 0;

    const scrambleTo = (target: string) => {
      const from = phrases[index];
      const total = 22;
      frame = 0;
      setScrambling(true);
      const tick = () => {
        frame += 1;
        const progress = frame / total;
        const len = Math.round(from.length + (target.length - from.length) * progress);
        let out = "";
        for (let i = 0; i < len; i += 1) {
          const settled = i / Math.max(len, 1) < progress;
          if (settled) out += target[i] ?? "";
          else if (target[i] === " ") out += " ";
          else out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        }
        setText(out);
        if (frame < total) raf = requestAnimationFrame(tick);
        else {
          setText(target);
          setScrambling(false);
        }
      };
      raf = requestAnimationFrame(tick);
    };

    const timer = window.setInterval(() => {
      const next = (index + 1) % phrases.length;
      scrambleTo(phrases[next]);
      index = next;
    }, interval);

    return () => {
      window.clearInterval(timer);
      cancelAnimationFrame(raf);
    };
  }, [phrases, interval]);

  return (
    <span className="scramble">
      <span className="scramble-sizer" aria-hidden="true">
        {longest}
      </span>
      <span className="scramble-live" aria-hidden="true" data-scrambling={scrambling}>
        {text}
      </span>
      <span className="sr-only">{phrases.join(", ")}</span>
    </span>
  );
}

/**
 * Hero side list: one item is "active" (dark title + description revealed).
 * It advances on its own and follows the pointer / keyboard focus.
 */
export function HeroSteps({
  items,
  interval = 4200,
}: {
  items: { title: string; text: string }[];
  interval?: number;
}) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || prefersReducedMotion()) return;
    const t = window.setInterval(
      () => setActive((a) => (a + 1) % items.length),
      interval,
    );
    return () => window.clearInterval(t);
  }, [paused, items.length, interval]);

  return (
    <ol
      className="hero-steps"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {items.map((item, i) => (
        <li
          key={item.title}
          className="hero-step"
          data-active={i === active}
          tabIndex={0}
          onMouseEnter={() => setActive(i)}
          onFocus={() => {
            setPaused(true);
            setActive(i);
          }}
          onBlur={() => setPaused(false)}
        >
          <span className="hero-step-title">{item.title}</span>{" "}
          <span className="hero-step-text">{item.text}</span>
          <span className="hero-step-bar" aria-hidden="true" />
        </li>
      ))}
    </ol>
  );
}

/** Adds `data-pulse` for one run of its CSS animations each time it is hovered or focused. */
export function PulseOnHover({
  children,
  className = "",
  duration = 1600,
}: {
  children: ReactNode;
  className?: string;
  duration?: number;
}) {
  const [pulse, setPulse] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const trigger = () => {
    // Let a running pulse finish rather than restarting it mid-way.
    if (pulse || prefersReducedMotion()) return;
    setPulse(true);
    timer.current = window.setTimeout(() => setPulse(false), duration);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <div
      className={className}
      data-pulse={pulse ? "" : undefined}
      onMouseEnter={trigger}
      onFocus={trigger}
    >
      {children}
    </div>
  );
}
