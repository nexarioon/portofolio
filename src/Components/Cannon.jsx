import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { IconRestore } from "@tabler/icons-react";

const STORAGE_KEY = "portfolio-broken";
const BREAKABLE = ":is(h1, h2, h3, p, a, button, img, li:not(:has(> a, > button)))";
const FLIGHT_MS = 320;
const SHARD_COLUMNS = 4;
const SHARD_ROWS = 2;

const AIM_CSS = `
  :is(main, footer), :is(main, footer) * { cursor: crosshair !important; }
  :is(main, footer) ${BREAKABLE}:hover:not(:has(${BREAKABLE}:hover)) {
    outline: 1px dashed var(--ibm-text-accent);
    outline-offset: -1px;
  }
`;

// Damage is kept as selectors rather than DOM changes so it survives React
// re-renders and reloads. Paths start at the nearest id.
function selectorFor(element) {
  if (element.id) return `#${element.id}`;
  const parent = element.parentElement;
  const position = [...parent.children].indexOf(element) + 1;
  return `${selectorFor(parent)} > :nth-child(${position})`;
}

function centerOf(element) {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}

function shatter(element, layer) {
  const { left, top, width, height } = element.getBoundingClientRect();
  const { color, font, textAlign } = getComputedStyle(element);

  // Damage selectors don't match inside the effects layer, so copy it onto the clone.
  const clone = element.cloneNode(true);
  const originals = element.querySelectorAll("*");
  clone.querySelectorAll("*").forEach((node, i) => {
    node.style.visibility = getComputedStyle(originals[i]).visibility;
  });

  const cellWidth = 100 / SHARD_COLUMNS;
  const cellHeight = 100 / SHARD_ROWS;
  for (let i = 0; i < SHARD_COLUMNS * SHARD_ROWS; i++) {
    const column = i % SHARD_COLUMNS;
    const row = Math.floor(i / SHARD_COLUMNS);
    const x = column * cellWidth;
    const y = row * cellHeight;

    const shard = clone.cloneNode(true);
    Object.assign(shard.style, {
      position: "absolute",
      inset: "auto",
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      height: `${height}px`,
      maxWidth: "none",
      margin: "0",
      color,
      font,
      textAlign,
      clipPath: `inset(${y}% ${100 - x - cellWidth}% ${100 - y - cellHeight}% ${x}%)`,
      transformOrigin: `${x + cellWidth / 2}% ${y + cellHeight / 2}%`,
    });
    layer.append(shard);

    const drift = (column - (SHARD_COLUMNS - 1) / 2) * 12;
    const fall = 40 + Math.random() * 40;
    const spin = (Math.random() - 0.5) * 24;
    shard.animate(
      { transform: `translate(${drift}px, ${fall}px) rotate(${spin}deg)`, opacity: 0 },
      { duration: 500, easing: "ease-in", fill: "forwards" }
    ).onfinish = () => shard.remove();
  }
}

export default function Cannon() {
  const [armed, setArmed] = useState(false);
  const [broken, setBroken] = useState(
    () => JSON.parse(sessionStorage.getItem(STORAGE_KEY)) ?? []
  );
  const buttonRef = useRef(null);
  const barrelRef = useRef(null);
  const layerRef = useRef(null);

  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(broken));
  }, [broken]);

  useEffect(() => {
    if (!armed) return;

    const aim = ({ x, y }) => {
      const origin = centerOf(buttonRef.current);
      const angle = Math.atan2(y - origin.y, x - origin.x);
      barrelRef.current.style.transform = `rotate(${angle}rad)`;
    };

    const fire = async (target, impact) => {
      const selector = selectorFor(target);
      const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
      aim(impact);

      if (!reducedMotion) {
        const origin = centerOf(buttonRef.current);
        const ball = document.createElement("span");
        ball.className = "absolute -left-1.5 -top-1.5 size-3 rounded-full bg-[var(--text-primary)]";
        layerRef.current.append(ball);
        await ball.animate(
          [origin, impact].map(({ x, y }) => ({ transform: `translate(${x}px, ${y}px)` })),
          FLIGHT_MS
        ).finished;
        ball.remove();
      }

      // An earlier shot may have already broken this element or its parent.
      if (getComputedStyle(target).visibility === "hidden") return;
      if (!reducedMotion) shatter(target, layerRef.current);
      // Two shots can land in the same frame, so the check above needs this applied now.
      flushSync(() => setBroken((selectors) => [...selectors, selector]));
    };

    const onPointerMove = (event) => aim({ x: event.clientX, y: event.clientY });

    const onClick = (event) => {
      if (!event.target.closest("main, footer")) return;
      event.preventDefault();
      event.stopPropagation();

      const target = event.target.closest(BREAKABLE);
      if (!target) return;
      const fromKeyboard = event.detail === 0;
      fire(target, fromKeyboard ? centerOf(target) : { x: event.clientX, y: event.clientY });
    };

    const onKeyDown = (event) => {
      if (event.key === "Escape") setArmed(false);
    };

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [armed]);

  return (
    <>
      <style>
        {broken.map((selector) => `${selector} { visibility: hidden !important; }`).join("\n")}
        {armed && AIM_CSS}
      </style>

      <div
        ref={layerRef}
        inert
        className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
      />

      <div className="fixed bottom-16 right-4 z-30 flex border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-primary)]">
        {broken.length > 0 && (
          <button
            type="button"
            onClick={() => setBroken([])}
            className="inline-flex h-12 items-center gap-2 border-r border-[var(--border-subtle)] px-4 text-sm hover:bg-[var(--surface-hover)]"
          >
            <IconRestore size={18} stroke={1.5} /> Repair
          </button>
        )}
        <button
          ref={buttonRef}
          type="button"
          aria-pressed={armed}
          aria-label="Cannon"
          title={armed ? "Put the cannon away" : "Fire a cannon at this page"}
          onClick={() => setArmed((value) => !value)}
          className={`inline-flex h-12 w-12 items-center justify-center ${armed ? "bg-[var(--ibm-primary)] text-white" : "hover:bg-[var(--surface-hover)]"}`}
        >
          <svg width="32" height="32" viewBox="-16 -16 32 32" fill="currentColor" aria-hidden="true">
            <path ref={barrelRef} d="M-6 -4 L12 -3 V3 L-6 4 A4 4 0 0 1 -6 -4 Z" style={{ transform: "rotate(-145deg)" }} />
            <circle cy="5" r="6" className={armed ? "fill-[var(--ibm-primary)]" : "fill-[var(--surface)]"} stroke="currentColor" strokeWidth="2" />
            <circle cy="5" r="1.5" />
          </svg>
        </button>
      </div>
    </>
  );
}
