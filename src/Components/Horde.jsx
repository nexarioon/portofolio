import { useEffect, useRef } from "react";
import { BREAKABLE, holeAt, prefersReducedMotion } from "./damage";
import Goblin from "./Goblin";
import { CHEER_SECONDS, IMPACT_SECONDS, SWING_SECONDS, applyPose, poseFor } from "./goblinPose";

const SIZE = 10;
const PERSONAL_SPACE = 34;
// Where the club lands relative to the feet when facing right.
const REACH = { x: 27, y: -8 };

const between = (min, max) => min + Math.random() * (max - min);
const pick = (items) => items[Math.floor(Math.random() * items.length)];
const pageWidth = () => document.documentElement.clientWidth;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function centerOnPage(element) {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + scrollX + width / 2, y: top + scrollY + height / 2 };
}

const hasBox = ({ width, height }) => width > 0 && height > 0;

function isStanding(element) {
  return (
    element.isConnected &&
    hasBox(element.getBoundingClientRect()) &&
    getComputedStyle(element).visibility === "visible"
  );
}

function toughness(element) {
  const { width, height } = element.getBoundingClientRect();
  return Math.min(8, 2 + Math.floor((width * height) / 25000));
}

// Aims at the text itself rather than the empty space beside it.
function pointOn(element) {
  const content = document.createRange();
  content.selectNodeContents(element);
  const box = pick([...content.getClientRects()].filter(hasBox)) ?? element.getBoundingClientRect();
  return { x: between(box.left, box.right) + scrollX, y: between(box.top, box.bottom) + scrollY };
}

function createGoblin(index) {
  const fromLeft = index % 2 === 0;
  return {
    territory: (index + 0.5) / SIZE,
    mode: "wait",
    clock: 0,
    age: between(0, 10),
    delay: index * 0.12 + between(0, 0.25),
    x: fromLeft ? between(-90, -40) : pageWidth() + between(40, 90),
    y: scrollY + innerHeight * between(0.25, 0.95),
    vx: 0,
    vy: 0,
    speed: 0,
    phase: between(0, 6),
    side: fromLeft ? 1 : -1,
    turn: fromLeft ? 1 : -1,
    tilt: 0,
    scale: between(0.85, 1.2),
    pace: between(0.85, 1.2),
    leaps: false,
    target: null,
    goal: null,
  };
}

export default function Horde({ onHit, onCollapse, onLeave }) {
  const campRef = useRef(null);

  useEffect(() => {
    const calm = prefersReducedMotion();
    const drawings = [...campRef.current.children].map((svg) => ({
      svg,
      parts: Object.fromEntries([...svg.querySelectorAll("[data-part]")].map((part) => [part.dataset.part, part])),
    }));
    const goblins = drawings.map((_, index) => createGoblin(index));
    const wounds = new Map();
    const fallen = new Set();
    let frame;
    let last;

    const standing = () =>
      [...document.querySelectorAll(BREAKABLE)].filter((element) => !fallen.has(element) && isStanding(element));

    const enter = (goblin, mode) => {
      goblin.mode = mode;
      goblin.clock = 0;
    };

    // Each goblin starts in its own stretch of the page, then works outward from there.
    const chooseTarget = (goblin) => {
      const all = standing();
      if (goblin.territory !== null) {
        const home = all[Math.floor(goblin.territory * all.length)];
        goblin.territory = null;
        return home;
      }
      const claimed = new Set(goblins.map(({ target }) => target));
      const free = all.filter((element) => !claimed.has(element));
      const nearest = (free.length > 0 ? free : all)
        .map((element) => ({ element, away: distance(centerOnPage(element), goblin) }))
        .sort((a, b) => a.away - b.away)
        .slice(0, 3);
      return pick(nearest)?.element;
    };

    const hunt = (goblin) => {
      if (!goblin.target || fallen.has(goblin.target) || !isStanding(goblin.target)) {
        goblin.target = chooseTarget(goblin);
      }
      if (!goblin.target) return enter(goblin, "cheer");

      const point = pointOn(goblin.target);
      goblin.side = point.x > goblin.x ? 1 : -1;
      goblin.goal = {
        point,
        x: point.x - goblin.side * REACH.x * goblin.scale,
        y: point.y - REACH.y * goblin.scale,
      };
      enter(goblin, "run");
    };

    const flee = (goblin) => {
      const side = goblin.x > pageWidth() / 2 ? 1 : -1;
      goblin.goal = { x: side === 1 ? pageWidth() + 60 : -60, y: goblin.y + between(-60, 60) };
      enter(goblin, "flee");
    };

    // Returns true on arrival.
    const moveTowardGoal = (goblin, dt) => {
      const { goal } = goblin;
      const away = distance(goal, goblin);
      if (calm || away < 4) {
        Object.assign(goblin, { x: goal.x, y: goal.y, vx: 0, vy: 0, speed: 0 });
        return true;
      }

      // Sprint across long gaps, brake over the last few steps.
      const pace = Math.min(away * 5 + 25, (170 + Math.min(630, away * 0.6)) * goblin.pace);
      const sway = away > 80 ? Math.sin(goblin.age * 2.3) * 0.25 : 0;
      const heading = Math.atan2(goal.y - goblin.y, goal.x - goblin.x) + sway;
      let pushX = 0;
      let pushY = 0;
      if (away > 50) {
        for (const other of goblins) {
          const gap = distance(other, goblin);
          if (other === goblin || gap === 0 || gap > PERSONAL_SPACE) continue;
          pushX += ((goblin.x - other.x) / gap) * (PERSONAL_SPACE - gap) * 5;
          pushY += ((goblin.y - other.y) / gap) * (PERSONAL_SPACE - gap) * 5;
        }
      }
      const grip = 1 - Math.exp(-(away < 60 ? 14 : 5) * dt);
      goblin.vx += (Math.cos(heading) * pace + pushX - goblin.vx) * grip;
      goblin.vy += (Math.sin(heading) * pace + pushY - goblin.vy) * grip;
      goblin.x += goblin.vx * dt;
      goblin.y += goblin.vy * dt;
      goblin.speed = Math.hypot(goblin.vx, goblin.vy);
      goblin.phase += (goblin.speed * dt) / (7 + goblin.speed / 28);
      if (Math.abs(goblin.vx) > 30 && away > 40) goblin.side = Math.sign(goblin.vx);
      return false;
    };

    const strike = (goblin) => {
      const { target, goal } = goblin;
      if (fallen.has(target) || !isStanding(target)) return;
      const hits = (wounds.get(target) ?? 0) + 1;
      wounds.set(target, hits);
      if (hits < toughness(target)) {
        onHit(target, holeAt("goblin", target, { x: goal.point.x - scrollX, y: goal.point.y - scrollY }));
        return;
      }
      fallen.add(target);
      onCollapse(target);
    };

    const behaviours = {
      wait(goblin) {
        if (goblin.clock > goblin.delay) hunt(goblin);
      },
      run(goblin, dt) {
        if (!moveTowardGoal(goblin, dt)) return;
        goblin.side = goblin.goal.point.x > goblin.x ? 1 : -1;
        goblin.leaps = Math.random() < 0.35;
        enter(goblin, "swing");
      },
      swing(goblin, dt) {
        const before = goblin.clock - dt;
        if (before < IMPACT_SECONDS && goblin.clock >= IMPACT_SECONDS) strike(goblin);
        if (goblin.clock < SWING_SECONDS) return;
        if (fallen.has(goblin.target) && Math.random() < 0.4) enter(goblin, "cheer");
        else hunt(goblin);
      },
      cheer(goblin) {
        if (goblin.clock < CHEER_SECONDS) return;
        if (standing().length > 0) hunt(goblin);
        else flee(goblin);
      },
      flee(goblin, dt) {
        if (moveTowardGoal(goblin, dt)) enter(goblin, "gone");
      },
      gone() {},
    };

    const draw = (goblin, { svg, parts }, dt) => {
      const climb = goblin.speed > 40 ? Math.atan2(goblin.vy, Math.abs(goblin.vx)) * 35 : 0;
      goblin.tilt += (climb - goblin.tilt) * (1 - Math.exp(-8 * dt));
      goblin.turn += (goblin.side - goblin.turn) * (1 - Math.exp(-16 * dt));
      const { x, y, turn, scale } = goblin;
      svg.style.display = goblin.mode === "wait" || goblin.mode === "gone" ? "none" : "block";
      svg.style.transformOrigin = "40px 64px";
      svg.style.transform = `translate(${x - 40}px, ${y - 64}px) scale(${turn * scale}, ${scale})`;
      applyPose(parts, poseFor(calm ? { ...goblin, mode: "run" } : goblin), goblin);
    };

    const tick = (now) => {
      const dt = Math.min(0.05, (now - (last ?? now)) / 1000);
      last = now;
      goblins.forEach((goblin, index) => {
        goblin.clock += dt;
        goblin.age += dt;
        behaviours[goblin.mode](goblin, dt);
        draw(goblin, drawings[index], dt);
      });
      if (goblins.every(({ mode }) => mode === "gone")) onLeave();
      else frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [onHit, onCollapse, onLeave]);

  return (
    <div ref={campRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      {Array.from({ length: SIZE }, (_, index) => (
        <Goblin key={index} variant={index} />
      ))}
    </div>
  );
}
