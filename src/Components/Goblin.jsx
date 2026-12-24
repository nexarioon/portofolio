import { useEffect, useRef } from "react";
import { BREAKABLE, holeAt, prefersReducedMotion } from "./damage";

const HITS = 8;
const SPEED = 0.28; // px per ms
const NAVBAR_HEIGHT = 60;
// Where the club lands inside the 40x44 drawing when facing right.
const CLUB = { x: 39, y: 34 };

const between = (min, max) => min + Math.random() * (max - min);
const pick = (items) => items[Math.floor(Math.random() * items.length)];

const isOnScreen = ({ left, right, top, bottom, width, height }) =>
  width > 0 && height > 0 && right > 0 && left < innerWidth && bottom > NAVBAR_HEIGHT && top < innerHeight;

function findPrey() {
  const target = pick(
    [...document.querySelectorAll(BREAKABLE)].filter((element) => isOnScreen(element.getBoundingClientRect()))
  );
  if (!target) return null;

  // Aim at the text itself rather than the empty space beside it.
  const content = document.createRange();
  content.selectNodeContents(target);
  const box = pick([...content.getClientRects()].filter(isOnScreen)) ?? target.getBoundingClientRect();
  const point = {
    x: between(Math.max(box.left, 0), Math.min(box.right, innerWidth)),
    y: between(Math.max(box.top, NAVBAR_HEIGHT), Math.min(box.bottom, innerHeight)),
  };
  return { target, point, hole: holeAt("goblin", target, point) };
}

export default function Goblin({ id, onHit, onLeave }) {
  const bodyRef = useRef(null);
  const drawingRef = useRef(null);
  const clubRef = useRef(null);

  useEffect(() => {
    const calm = prefersReducedMotion();
    let gone = false;
    let at = { x: pick([-50, innerWidth + 10]), y: scrollY + innerHeight - 110 };

    const walkTo = async (to, facing) => {
      const translate = [at, to].map(({ x, y }) => `${x}px ${y}px`);
      const duration = calm ? 0 : Math.hypot(to.x - at.x, to.y - at.y) / SPEED;
      drawingRef.current.style.scale = `${facing} 1`;
      bodyRef.current.style.translate = translate[1];
      const waddle = drawingRef.current.animate(
        { rotate: ["-7deg", "7deg"] },
        { duration: 130, direction: "alternate", iterations: Infinity }
      );
      await bodyRef.current.animate({ translate }, duration).finished;
      waddle.cancel();
      at = to;
    };

    const raid = async () => {
      for (let hit = 0; hit < HITS; hit++) {
        const prey = findPrey();
        if (!prey) break;

        const { target, point, hole } = prey;
        const facing = point.x + scrollX > at.x + 20 ? 1 : -1;
        const reach = facing === 1 ? CLUB.x : 40 - CLUB.x;
        await walkTo({ x: point.x + scrollX - reach, y: point.y + scrollY - CLUB.y }, facing);
        if (gone) return;

        await clubRef.current.animate({ rotate: ["0deg", "-60deg", "60deg"] }, { duration: 320, easing: "ease-in" }).finished;
        if (gone) return;
        if (target.isConnected) onHit(target, hole);

        await clubRef.current.animate({ rotate: ["60deg", "0deg"] }, 260).finished;
        if (gone) return;
      }

      const exit = pick([-1, 1]);
      await walkTo({ x: exit === 1 ? innerWidth + 10 : -50, y: at.y }, exit);
      if (!gone) onLeave(id);
    };

    raid();
    return () => {
      gone = true;
    };
  }, [id, onHit, onLeave]);

  return (
    <div ref={bodyRef} className="absolute left-0 top-0" style={{ translate: "-50px 0px" }}>
      <svg ref={drawingRef} width="40" height="44" viewBox="0 0 40 44" overflow="visible">
        <path d="M13 35 h4 v8 h-5 Z M21 35 h4 v8 h-5 Z" fill="#198038" />
        <path d="M11 24 H27 L28 37 H10 Z" fill="#8a3800" />
        <path d="M10 12 L-1 7 L10 20 Z M28 12 L39 7 L28 20 Z" fill="#24a148" />
        <ellipse cx="19" cy="15" rx="11" ry="10" fill="#42be65" />
        <circle cx="17" cy="13" r="2.5" fill="#ffffff" />
        <circle cx="25" cy="13" r="2.5" fill="#ffffff" />
        <circle cx="18" cy="13" r="1.2" fill="#161616" />
        <circle cx="26" cy="13" r="1.2" fill="#161616" />
        <path d="M15 19 Q21 23 26 18" fill="none" stroke="#161616" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M22 20.5 l1 -3 l1.5 2.6 Z" fill="#ffffff" />
        <g ref={clubRef} style={{ transformOrigin: "25px 27px" }} strokeLinecap="round">
          <path d="M28 25 L37 19" stroke="#ba4e00" strokeWidth="6" />
          <path d="M22 28 L28 25" stroke="#42be65" strokeWidth="4" />
        </g>
      </svg>
    </div>
  );
}
