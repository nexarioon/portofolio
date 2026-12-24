import { useEffect, useRef, useState } from "react";
import { IconRestore } from "@tabler/icons-react";

const STORAGE_KEY = "portfolio-damage";
const TARGETS = ":is(h1, h2, h3, p, a, button, img, li)";
// Outermost match only, so a hole in a card cuts through everything on it.
const BREAKABLE = `${TARGETS}:not(${TARGETS} *)`;
const FLIGHT_MS = 420;
const SHARDS = 6;
const CRATER_RADIUS = 18;

// Overlapping circles [x, y, radius] in px that give a hole its ragged edge.
const CRATER = [
  [0, 0, 13],
  [9, -6, 8],
  [-8, 7, 8],
  [6, 9, 7],
  [-7, -8, 6],
];

const AIM_CSS = `
  :is(main, footer), :is(main, footer) * { cursor: crosshair !important; }
  :is(main, footer) ${BREAKABLE}:hover {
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

function holesCss([selector, holes]) {
  const circles = holes.flatMap(({ x, y }) =>
    CRATER.map(
      ([dx, dy, radius]) =>
        `radial-gradient(circle ${radius}px at calc(${x}% + ${dx}px) calc(${y}% + ${dy}px), transparent 95%, black)`
    )
  );
  return `${selector} { mask: ${circles.join(", ")}; mask-composite: intersect; }`;
}

function centerOf(element) {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}

function lob(layer, from, to) {
  const ball = document.createElement("span");
  ball.className = "absolute -left-1.5 -top-1.5 size-3 rounded-full bg-[var(--text-primary)]";
  layer.append(ball);

  const height = Math.min(140, Math.hypot(to.x - from.x, to.y - from.y) * 0.25);
  const path = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t - height * 4 * t * (1 - t);
    return { transform: `translate(${x}px, ${y}px)` };
  });
  const flight = ball.animate(path, FLIGHT_MS);
  flight.onfinish = () => ball.remove();
  return flight.finished;
}

function burst(layer, element, hole) {
  const { left, top, width, height } = element.getBoundingClientRect();
  const { color, font, textAlign, mask } = getComputedStyle(element);
  const x = (hole.x / 100) * width;
  const y = (hole.y / 100) * height;

  const ring = document.createElement("span");
  ring.className = "absolute size-10 rounded-full border-2 border-[var(--ibm-text-accent)]";
  ring.style.left = `${left + x - 20}px`;
  ring.style.top = `${top + y - 20}px`;
  layer.append(ring);
  ring.animate({ scale: [0.3, 1.3], opacity: [1, 0] }, { duration: 300, easing: "ease-out" })
    .onfinish = () => ring.remove();

  const rim = (turn) => {
    const angle = turn * 2 * Math.PI;
    return `${x + CRATER_RADIUS * Math.cos(angle)}px ${y + CRATER_RADIUS * Math.sin(angle)}px`;
  };

  for (let i = 0; i < SHARDS; i++) {
    const shard = element.cloneNode(true);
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
      mask,
      clipPath: `polygon(${x}px ${y}px, ${rim(i / SHARDS)}, ${rim((i + 1) / SHARDS)})`,
      transformOrigin: `${x}px ${y}px`,
    });
    layer.append(shard);

    const drift = Math.cos(((i + 0.5) / SHARDS) * 2 * Math.PI) * 36;
    const hop = 20 + Math.random() * 24;
    const spin = (Math.random() - 0.5) * 360;
    shard.animate(
      [
        { transform: "none", easing: "ease-out" },
        { transform: `translate(${drift}px, ${-hop}px) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.35, easing: "ease-in" },
        { transform: `translate(${drift * 2}px, 90px) rotate(${spin}deg)`, opacity: 0 },
      ],
      750
    ).onfinish = () => shard.remove();
  }

  element.animate({ rotate: ["0deg", "1.2deg", "-0.8deg", "0.4deg", "0deg"] }, 350);
}

export default function Cannon() {
  const [armed, setArmed] = useState(false);
  const [damage, setDamage] = useState(
    () => JSON.parse(sessionStorage.getItem(STORAGE_KEY)) ?? {}
  );
  const buttonRef = useRef(null);
  const barrelRef = useRef(null);
  const layerRef = useRef(null);

  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(damage));
  }, [damage]);

  useEffect(() => {
    if (!armed) return;

    const aim = ({ x, y }) => {
      const origin = centerOf(buttonRef.current);
      const angle = Math.atan2(y - origin.y, x - origin.x);
      barrelRef.current.style.transform = `rotate(${angle}rad)`;
    };

    const fire = async (target, impact) => {
      const selector = selectorFor(target);
      const { left, top, width, height } = target.getBoundingClientRect();
      const hole = {
        x: ((impact.x - left) / width) * 100,
        y: ((impact.y - top) / height) * 100,
      };
      aim(impact);

      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        buttonRef.current.animate({ scale: [1, 0.85, 1.08, 1] }, 260);
        await lob(layerRef.current, centerOf(buttonRef.current), impact);
        burst(layerRef.current, target, hole);
      }
      setDamage((current) => ({
        ...current,
        [selector]: [...(current[selector] ?? []), hole],
      }));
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
        {Object.entries(damage).map(holesCss).join("\n")}
        {armed && AIM_CSS}
      </style>

      <div
        ref={layerRef}
        inert
        className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
      />

      <div className="fixed bottom-16 right-4 z-30 flex border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-primary)]">
        {Object.keys(damage).length > 0 && (
          <button
            type="button"
            onClick={() => setDamage({})}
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
