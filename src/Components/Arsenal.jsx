import { useEffect, useRef, useState } from "react";
import { IconRestore } from "@tabler/icons-react";
import { WEAPONS } from "./weapons";

const STORAGE_KEY = "portfolio-weapon-damage";
const TARGETS = ":is(h1, h2, h3, p, a, button, img, li)";
// Outermost match only, so a hole in a card cuts through everything on it.
const BREAKABLE = `${TARGETS}:not(${TARGETS} *)`;
const SHARDS = 6;
const BURST_RADIUS = 18;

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
  const circles = holes.flatMap(({ weapon, x, y }) =>
    WEAPONS[weapon].mark.map(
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
    return `${x + BURST_RADIUS * Math.cos(angle)}px ${y + BURST_RADIUS * Math.sin(angle)}px`;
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

function WeaponIcon({ weapon, aimRef }) {
  const { icon, base } = WEAPONS[weapon];
  return (
    <svg width="32" height="32" viewBox="-16 -16 32 32" fill="currentColor" aria-hidden="true">
      <g ref={aimRef}>{icon}</g>
      {base}
    </svg>
  );
}

export default function Arsenal() {
  const [armed, setArmed] = useState(false);
  const [weapon, setWeapon] = useState("cannon");
  const [damage, setDamage] = useState(
    () => JSON.parse(sessionStorage.getItem(STORAGE_KEY)) ?? {}
  );
  const buttonRef = useRef(null);
  const aimRef = useRef(null);
  const layerRef = useRef(null);

  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(damage));
  }, [damage]);

  useEffect(() => {
    if (!armed) return;

    const aim = ({ x, y }) => {
      const origin = centerOf(buttonRef.current);
      const angle = Math.atan2(y - origin.y, x - origin.x);
      const flip = x < origin.x ? -1 : 1;
      aimRef.current.style.transform = `rotate(${angle}rad) scaleY(${flip})`;
    };

    const fire = async (target, impact) => {
      const selector = selectorFor(target);
      const { left, top, width, height } = target.getBoundingClientRect();
      const hole = {
        weapon,
        x: ((impact.x - left) / width) * 100,
        y: ((impact.y - top) / height) * 100,
      };
      aim(impact);

      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        buttonRef.current.animate({ scale: [1, 0.85, 1.08, 1] }, 260);
        const icon = aimRef.current.ownerSVGElement.cloneNode(true);
        icon.firstElementChild.removeAttribute("style");
        await WEAPONS[weapon].attack({
          layer: layerRef.current,
          from: centerOf(buttonRef.current),
          to: impact,
          icon,
        });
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
  }, [armed, weapon]);

  return (
    <>
      <style>
        {Object.entries(damage).map(holesCss).join("\n")}
        {armed && AIM_CSS}
      </style>

      <div
        ref={layerRef}
        inert
        className="pointer-events-none fixed inset-0 z-30 overflow-hidden text-[var(--text-primary)]"
      />

      <div className="fixed bottom-16 right-4 z-30 flex flex-col items-end gap-2 text-[var(--text-primary)]">
        {armed && (
          <div
            role="group"
            aria-label="Choose a weapon"
            className="flex border border-[var(--border-subtle)] bg-[var(--surface)]"
          >
            {Object.entries(WEAPONS).map(([id, { label }]) => (
              <button
                key={id}
                type="button"
                aria-label={label}
                aria-pressed={weapon === id}
                title={label}
                onClick={() => setWeapon(id)}
                className={`inline-flex h-12 w-12 items-center justify-center border-b-2 [--icon-bg:var(--surface)] hover:bg-[var(--surface-hover)] ${weapon === id ? "border-[var(--ibm-text-accent)] text-[var(--ibm-text-accent)]" : "border-transparent"}`}
              >
                <WeaponIcon weapon={id} />
              </button>
            ))}
          </div>
        )}
        <div className="flex border border-[var(--border-subtle)] bg-[var(--surface)]">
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
            aria-label="Weapons"
            title={armed ? "Put the weapons away" : "Break this page"}
            onClick={() => setArmed((value) => !value)}
            className={`inline-flex h-12 w-12 items-center justify-center ${armed ? "bg-[var(--ibm-primary)] text-white [--icon-bg:var(--ibm-primary)]" : "[--icon-bg:var(--surface)] hover:bg-[var(--surface-hover)]"}`}
          >
            <WeaponIcon weapon={weapon} aimRef={aimRef} />
          </button>
        </div>
      </div>
    </>
  );
}
