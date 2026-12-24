const TARGETS = ":is(h1, h2, h3, p, a, button, img, li)";
// Outermost match only, so a hole in a card cuts through everything on it.
// The project modal is fixed and shared by every project, so it is left alone.
export const BREAKABLE = `:is(main, footer) ${TARGETS}:not(${TARGETS} *, .fixed *)`;
const SHARDS = 6;
const BURST_RADIUS = 18;

// Stored in place of the holes once an element has collapsed.
export const FALLEN = "fallen";

// Overlapping circles [x, y, radius] in px that make up one hole.
export const MARKS = {
  cannon: [[0, 0, 13], [9, -6, 8], [-8, 7, 8], [6, 9, 7], [-7, -8, 6]],
  shotgun: [[0, 1, 4], [-13, -7, 3.5], [11, -10, 3], [15, 7, 3.5], [-8, 13, 3], [4, 16, 2.5], [-2, -16, 3]],
  laser: [[0, 0, 5]],
  hammer: [
    [0, 0, 8],
    ...[0.3, 1.5, 2.6, 3.9, 5.2].flatMap((angle) =>
      [[10, 4], [16, 2.5]].map(([reach, radius]) => [
        Math.cos(angle) * reach,
        Math.sin(angle) * reach,
        radius,
      ])
    ),
  ],
  boomerang: [[-14, 9, 3], [-10, 3, 5], [-4, -2, 6.5], [4, -3, 6.5], [11, 1, 5], [15, 7, 3]],
  goblin: [[0, 0, 11], [9, 5, 7], [-8, 6, 6], [3, -9, 6]],
};

// Damage is kept as selectors rather than DOM changes so it survives React
// re-renders and reloads. Paths start at the nearest id.
export function selectorFor(element) {
  if (element.id) return `#${element.id}`;
  const parent = element.parentElement;
  const position = [...parent.children].indexOf(element) + 1;
  return `${selectorFor(parent)} > :nth-child(${position})`;
}

// Each circle is its own small tile, which keeps long laser burns cheap to paint.
export function damageCss([selector, holes]) {
  if (holes === FALLEN) return `${selector} { visibility: hidden !important; }`;
  const circles = holes.flatMap(({ weapon, x, y }) =>
    MARKS[weapon].map(([dx, dy, radius]) => {
      const size = radius * 2;
      // Percentages in mask-position exclude the tile's own size, so add it back.
      const left = dx - radius + (x / 100) * size;
      const top = dy - radius + (y / 100) * size;
      return `radial-gradient(closest-side, black 90%, transparent) calc(${x}% + ${left}px) calc(${y}% + ${top}px) / ${size}px ${size}px no-repeat`;
    })
  );
  return `${selector} { mask: linear-gradient(black, black) subtract, ${circles.join(", ")}; }`;
}

// Snapping to a grid lets repeated burns on one spot collapse into a single hole.
export function holeAt(weapon, element, point, grid = 1) {
  const { left, top, width, height } = element.getBoundingClientRect();
  const percent = (offset, size) =>
    Number((((Math.round(offset / grid) * grid) / size) * 100).toFixed(2));
  return { weapon, x: percent(point.x - left, width), y: percent(point.y - top, height) };
}

export function centerOf(element) {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}

export const prefersReducedMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

const isOnScreen = ({ left, right, top, bottom }) =>
  right > 0 && left < innerWidth && bottom > 0 && top < innerHeight;

// A clone of the element, clipped to one piece and laid exactly over the original.
function addShard(layer, element, clipPath, transformOrigin) {
  const { left, top, width, height } = element.getBoundingClientRect();
  const { color, font, textAlign, mask } = getComputedStyle(element);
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
    clipPath,
    transformOrigin,
  });
  layer.append(shard);
  return shard;
}

export function burst(layer, element, hole) {
  const box = element.getBoundingClientRect();
  if (!isOnScreen(box)) return;
  const x = (hole.x / 100) * box.width;
  const y = (hole.y / 100) * box.height;

  const ring = document.createElement("span");
  ring.className = "absolute size-10 rounded-full border-2 border-[var(--ibm-text-accent)]";
  ring.style.left = `${box.left + x - 20}px`;
  ring.style.top = `${box.top + y - 20}px`;
  layer.append(ring);
  ring.animate({ scale: [0.3, 1.3], opacity: [1, 0] }, { duration: 300, easing: "ease-out" })
    .onfinish = () => ring.remove();

  const rim = (turn) => {
    const angle = turn * 2 * Math.PI;
    return `${x + BURST_RADIUS * Math.cos(angle)}px ${y + BURST_RADIUS * Math.sin(angle)}px`;
  };

  for (let i = 0; i < SHARDS; i++) {
    const shard = addShard(
      layer,
      element,
      `polygon(${x}px ${y}px, ${rim(i / SHARDS)}, ${rim((i + 1) / SHARDS)})`,
      `${x}px ${y}px`
    );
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

export function crumble(layer, element) {
  if (!isOnScreen(element.getBoundingClientRect())) return;
  const columns = 4;
  const rows = 2;
  for (let i = 0; i < columns * rows; i++) {
    const left = ((i % columns) / columns) * 100;
    const top = (Math.floor(i / columns) / rows) * 100;
    const right = 100 - left - 100 / columns;
    const bottom = 100 - top - 100 / rows;
    const shard = addShard(
      layer,
      element,
      `inset(${top}% ${right}% ${bottom}% ${left}%)`,
      `${left + 50 / columns}% ${top + 50 / rows}%`
    );
    const drift = (Math.random() - 0.5) * 50;
    const spin = (Math.random() - 0.5) * 70;
    // The lower row gives way first and the upper one follows.
    const delay = (rows - 1 - Math.floor(i / columns)) * 90 + Math.random() * 60;
    shard.animate(
      { transform: ["none", `translate(${drift}px, 170px) rotate(${spin}deg)`], opacity: [1, 0] },
      { duration: 800, delay, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)", fill: "forwards" }
    ).onfinish = () => shard.remove();
  }
}
