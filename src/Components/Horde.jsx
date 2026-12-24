import { useEffect, useRef } from "react";
import { BREAKABLE, holeAt, prefersReducedMotion } from "./damage";
import Goblin from "./Goblin";
import { CHEER_SECONDS, IMPACT_SECONDS, SWING_SECONDS, applyPose, poseFor } from "./goblinPose";

const SIZE = 100;
const PERSONAL_SPACE = 26;
// How far past the edge of the page or screen a goblin is fully out of sight.
const OUT_OF_SIGHT = 170;
// Where the club lands relative to the feet when facing right.
const REACH = { x: 27, y: -8 };

const between = (min, max) => min + Math.random() * (max - min);
const pick = (items) => items[Math.floor(Math.random() * items.length)];
const pageWidth = () => document.documentElement.clientWidth;
const isOffstage = ({ mode }) => mode === "wait" || mode === "gone";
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
  return Math.min(24, 8 + Math.floor((width * height) / 9000));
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
  const roominess = Math.min(1, Math.max(0.7, pageWidth() / 1000));
  return {
    variant: index,
    territory: (index + 0.5) / SIZE,
    mode: "wait",
    clock: 0,
    age: between(0, 10),
    delay: index * 0.035 + between(0, 0.3),
    x: fromLeft ? -OUT_OF_SIGHT : pageWidth() + OUT_OF_SIGHT,
    y: scrollY + innerHeight * between(0.25, 0.95),
    vx: 0,
    vy: 0,
    speed: 0,
    phase: between(0, 6),
    side: fromLeft ? 1 : -1,
    turn: fromLeft ? 1 : -1,
    tilt: 0,
    scale: between(1.7, 2.4) * roominess,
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
    let herald = null;
    let survey = null;
    let frame;
    let last;

    // Measured at most once per frame, however many goblins ask.
    const standing = () => {
      survey ??= [...document.querySelectorAll(BREAKABLE)]
        .filter(isStanding)
        .map((element) => ({ element, ...centerOnPage(element) }));
      return survey.filter(({ element }) => !fallen.has(element));
    };

    const centerStage = () => ({ x: pageWidth() / 2, y: scrollY + innerHeight * 0.7 });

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
        return home?.element;
      }
      const claimed = new Set(goblins.map(({ target }) => target));
      const free = all.filter(({ element }) => !claimed.has(element));
      const nearest = (free.length > 0 ? free : all)
        .sort((a, b) => distance(a, goblin) - distance(b, goblin))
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
      goblin.goal = { x: side === 1 ? pageWidth() + OUT_OF_SIGHT : -OUT_OF_SIGHT, y: goblin.y + between(-60, 60) };
      enter(goblin, "flee");
    };

    // Once nothing is left, the goblin nearest the middle of the screen stays behind.
    const retire = (goblin) => {
      herald ??= goblins.reduce((a, b) => (distance(a, centerStage()) < distance(b, centerStage()) ? a : b));
      if (goblin === herald) enter(goblin, "linger");
      else flee(goblin);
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
      const space = PERSONAL_SPACE * goblin.scale;
      let pushX = 0;
      let pushY = 0;
      if (away > 50) {
        for (const other of goblins) {
          const gap = distance(other, goblin);
          if (other === goblin || isOffstage(other) || gap === 0 || gap > space) continue;
          pushX += ((goblin.x - other.x) / gap) * (space - gap) * 5;
          pushY += ((goblin.y - other.y) / gap) * (space - gap) * 5;
        }
      }
      const grip = 1 - Math.exp(-(away < 60 ? 14 : 5) * dt);
      goblin.vx += (Math.cos(heading) * pace + pushX - goblin.vx) * grip;
      goblin.vy += (Math.sin(heading) * pace + pushY - goblin.vy) * grip;
      goblin.x += goblin.vx * dt;
      goblin.y += goblin.vy * dt;
      goblin.speed = Math.hypot(goblin.vx, goblin.vy);
      goblin.phase += (goblin.speed * dt) / ((7 + goblin.speed / 28) * Math.sqrt(goblin.scale));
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
        else retire(goblin);
      },
      linger(goblin, dt) {
        goblin.goal = centerStage();
        const isAlone = goblins.every((other) => other === goblin || other.mode === "gone");
        if (moveTowardGoal(goblin, dt) && isAlone) enter(goblin, "gone");
      },
      flee(goblin, dt) {
        if (moveTowardGoal(goblin, dt)) enter(goblin, "gone");
      },
      gone() {},
    };

    const draw = (goblin, { svg, parts }, dt, screenTop) => {
      const climb = goblin.speed > 40 ? Math.atan2(goblin.vy, Math.abs(goblin.vx)) * 35 : 0;
      goblin.tilt += (climb - goblin.tilt) * (1 - Math.exp(-8 * dt));
      goblin.turn += (goblin.side - goblin.turn) * (1 - Math.exp(-16 * dt));
      const { x, y, turn, scale } = goblin;
      const isInView = y > screenTop && y < screenTop + innerHeight + OUT_OF_SIGHT;
      const isHidden = !isInView || isOffstage(goblin);
      svg.style.display = isHidden ? "none" : "block";
      if (isHidden) return;
      svg.style.zIndex = Math.round(y);
      svg.style.transformOrigin = "40px 64px";
      svg.style.transform = `translate(${x - 40}px, ${y - 64}px) scale(${turn * scale}, ${scale})`;
      applyPose(parts, poseFor(calm ? { ...goblin, mode: "run" } : goblin), goblin);
    };

    const tick = (now) => {
      const dt = Math.min(0.05, (now - (last ?? now)) / 1000);
      last = now;
      survey = null;
      const screenTop = scrollY;
      for (const goblin of goblins) {
        goblin.clock += dt;
        goblin.age += dt;
        behaviours[goblin.mode](goblin, dt);
      }
      goblins.forEach((goblin, index) => draw(goblin, drawings[index], dt, screenTop));
      if (herald?.mode === "gone") onLeave({ variant: herald.variant, scale: herald.scale, y: herald.y - scrollY });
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
