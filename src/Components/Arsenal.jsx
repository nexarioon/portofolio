import { useCallback, useEffect, useRef, useState } from "react";
import { IconRestore } from "@tabler/icons-react";
import {
  BREAKABLE,
  FALLEN,
  burst,
  centerOf,
  crumble,
  damageCss,
  holeAt,
  prefersReducedMotion,
  selectorFor,
} from "./damage";
import Raid from "./Raid";
import { WEAPONS, createBeam, dropEmber } from "./weapons";

const STORAGE_KEY = "portfolio-weapon-damage";
// A hundred goblins would otherwise bury the page in shards.
const MAX_DEBRIS = 72;
const BURN_STEP = 6;
const BURN_GRID = 3;
const BURN_INTERVAL_MS = 80;

const aimCss = (weapon) => `
  :is(main, footer) {
    user-select: none;
    -webkit-touch-callout: none;
    ${WEAPONS[weapon].holdable ? "touch-action: none;" : ""}
  }
  :is(main, footer), :is(main, footer) * { cursor: crosshair !important; }
  ${BREAKABLE}:hover {
    outline: 1px dashed var(--ibm-text-accent);
    outline-offset: -1px;
  }
`;

const pointOf = ({ clientX, clientY }) => ({ x: clientX, y: clientY });

function addHoles(damage, hits) {
  const next = { ...damage };
  for (const { selector, hole } of hits) {
    const holes = next[selector] ?? [];
    if (holes === FALLEN) continue;
    const isRepeat = holes.some(({ weapon, x, y }) => weapon === hole.weapon && x === hole.x && y === hole.y);
    if (!isRepeat) next[selector] = [...holes, hole];
  }
  return next;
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

function GoblinFace() {
  return (
    <svg width="32" height="32" viewBox="-16 -16 32 32" aria-hidden="true">
      <path d="M-9 -3 L-15 -7 L-9 5 Z M9 -3 L15 -7 L9 5 Z" fill="#24a148" />
      <ellipse rx="10" ry="9" fill="#42be65" />
      <circle cx="-4" cy="-2" r="1.5" fill="#161616" />
      <circle cx="4" cy="-2" r="1.5" fill="#161616" />
      <path d="M-4 3 Q0 6 4 3" fill="none" stroke="#161616" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export default function Arsenal() {
  const [armed, setArmed] = useState(false);
  const [weapon, setWeapon] = useState("cannon");
  const [raided, setRaided] = useState(false);
  const [damage, setDamage] = useState(
    () => JSON.parse(sessionStorage.getItem(STORAGE_KEY)) ?? {}
  );
  const buttonRef = useRef(null);
  const aimRef = useRef(null);
  const layerRef = useRef(null);

  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(damage));
  }, [damage]);

  const goblinHit = useCallback((target, hole) => {
    if (!prefersReducedMotion() && layerRef.current.childElementCount < MAX_DEBRIS) {
      burst(layerRef.current, target, hole);
    }
    setDamage((current) => addHoles(current, [{ selector: selectorFor(target), hole }]));
  }, []);

  const goblinCollapse = useCallback((target) => {
    if (!prefersReducedMotion()) crumble(layerRef.current, target);
    setDamage((current) => ({ ...current, [selectorFor(target)]: FALLEN }));
  }, []);

  const endRaid = useCallback(() => setRaided(false), []);

  const repair = () => {
    setDamage({});
    setRaided(false);
  };

  useEffect(() => {
    if (!armed) return;
    const { attack, holdable } = WEAPONS[weapon];

    const aim = ({ x, y }) => {
      const origin = centerOf(buttonRef.current);
      const angle = Math.atan2(y - origin.y, x - origin.x);
      const flip = x < origin.x ? -1 : 1;
      aimRef.current.style.transform = `rotate(${angle}rad) scaleY(${flip})`;
    };

    const fire = async (target, impact) => {
      const selector = selectorFor(target);
      const hole = holeAt(weapon, target, impact);
      aim(impact);

      if (!prefersReducedMotion()) {
        buttonRef.current.animate({ scale: [1, 0.85, 1.08, 1] }, 260);
        const icon = aimRef.current.ownerSVGElement.cloneNode(true);
        icon.firstElementChild.removeAttribute("style");
        await attack({
          layer: layerRef.current,
          from: centerOf(buttonRef.current),
          to: impact,
          icon,
        });
        burst(layerRef.current, target, hole);
      }
      setDamage((current) => addHoles(current, [{ selector, hole }]));
    };

    // The laser burn in progress: { beam, at, timer }.
    let burn = null;

    const scorch = (points) => {
      const hits = points.flatMap((point) => {
        const target = document.elementFromPoint(point.x, point.y)?.closest(BREAKABLE);
        return target
          ? [{ selector: selectorFor(target), hole: holeAt(weapon, target, point, BURN_GRID) }]
          : [];
      });
      if (hits.length > 0) setDamage((current) => addHoles(current, hits));
    };

    const flicker = () => {
      const angle = Math.random() * 2 * Math.PI;
      const reach = Math.random() * 12;
      scorch([{ x: burn.at.x + Math.cos(angle) * reach, y: burn.at.y + Math.sin(angle) * reach }]);
      if (!prefersReducedMotion()) dropEmber(layerRef.current, burn.at);
    };

    const startBurn = (event) => {
      if (event.button !== 0 || !event.target.closest("main, footer")) return;
      stopBurn();
      const at = pointOf(event);
      aim(at);
      burn = { beam: createBeam(layerRef.current), at, timer: setInterval(flicker, BURN_INTERVAL_MS) };
      burn.beam.point(centerOf(buttonRef.current), at);
      scorch([at]);
    };

    const moveBurn = (to) => {
      const { at, beam } = burn;
      const steps = Math.ceil(Math.hypot(to.x - at.x, to.y - at.y) / BURN_STEP);
      scorch(
        Array.from({ length: steps }, (_, i) => ({
          x: at.x + ((to.x - at.x) * (i + 1)) / steps,
          y: at.y + ((to.y - at.y) * (i + 1)) / steps,
        }))
      );
      beam.point(centerOf(buttonRef.current), to);
      burn.at = to;
    };

    const stopBurn = () => {
      if (!burn) return;
      clearInterval(burn.timer);
      burn.beam.fade();
      burn = null;
    };

    const onPointerMove = (event) => {
      const point = pointOf(event);
      aim(point);
      if (burn) moveBurn(point);
    };

    const onClick = (event) => {
      if (!event.target.closest("main, footer")) return;
      event.preventDefault();
      event.stopPropagation();

      const fromKeyboard = event.detail === 0;
      if (holdable && !fromKeyboard) return;
      const target = event.target.closest(BREAKABLE);
      if (target) fire(target, fromKeyboard ? centerOf(target) : pointOf(event));
    };

    const onKeyDown = (event) => {
      if (event.key === "Escape") setArmed(false);
    };

    // Dragging an image or opening the long-press menu would cut the burn short.
    const keepBurning = (event) => {
      if (burn) event.preventDefault();
    };

    const listeners = new AbortController();
    const { signal } = listeners;
    document.addEventListener("pointermove", onPointerMove, { signal });
    document.addEventListener("click", onClick, { capture: true, signal });
    document.addEventListener("keydown", onKeyDown, { signal });
    if (holdable) {
      document.addEventListener("pointerdown", startBurn, { signal });
      document.addEventListener("pointerup", stopBurn, { signal });
      document.addEventListener("pointercancel", stopBurn, { signal });
      window.addEventListener("blur", stopBurn, { signal });
      document.addEventListener("dragstart", keepBurning, { signal });
      document.addEventListener("contextmenu", keepBurning, { signal });
    }
    return () => {
      listeners.abort();
      stopBurn();
    };
  }, [armed, weapon]);

  return (
    <>
      <style>
        {Object.entries(damage).map(damageCss).join("\n")}
        {armed && aimCss(weapon)}
      </style>

      <div
        ref={layerRef}
        inert
        className="pointer-events-none fixed inset-0 z-30 overflow-hidden text-[var(--text-primary)]"
      />

      {raided && <Raid onHit={goblinHit} onCollapse={goblinCollapse} onLeave={endRaid} />}

      <div className="fixed bottom-16 right-4 z-30 flex flex-col items-end gap-2 text-[var(--text-primary)]">
        {armed && (
          <div
            role="group"
            aria-label="Weapons and goblins"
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
            <button
              type="button"
              aria-label="Release the goblin horde"
              title="Release the goblin horde"
              disabled={raided}
              onClick={() => setRaided(true)}
              className="inline-flex h-12 w-12 items-center justify-center border-l border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] disabled:opacity-40"
            >
              <GoblinFace />
            </button>
          </div>
        )}
        <div className="flex border border-[var(--border-subtle)] bg-[var(--surface)]">
          {Object.keys(damage).length > 0 && (
            <button
              type="button"
              onClick={repair}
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
