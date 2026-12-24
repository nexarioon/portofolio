function spawn(layer, node, className, style) {
  node.setAttribute("class", `absolute ${className}`);
  Object.assign(node.style, style);
  layer.append(node);
  return node;
}

const spawnBall = (layer, size) =>
  spawn(layer, document.createElement("span"), "rounded-full bg-[var(--text-primary)]", {
    width: `${size}px`,
    height: `${size}px`,
    left: `${-size / 2}px`,
    top: `${-size / 2}px`,
  });

// Moves a node along a parabola that bulges by `bend` ({ x, y } in px) at its midpoint.
function fly(node, from, to, { bend = { x: 0, y: 0 }, spin = 0, duration }) {
  const path = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const bulge = 4 * t * (1 - t);
    const x = from.x + (to.x - from.x) * t + bend.x * bulge;
    const y = from.y + (to.y - from.y) * t + bend.y * bulge;
    return { transform: `translate(${x}px, ${y}px) rotate(${spin * t}deg)` };
  });
  const flight = node.animate(path, duration);
  flight.onfinish = () => node.remove();
  return flight.finished;
}

function lobBall({ layer, from, to }) {
  const height = Math.min(140, Math.hypot(to.x - from.x, to.y - from.y) * 0.25);
  return fly(spawnBall(layer, 12), from, to, { bend: { x: 0, y: -height }, duration: 420 });
}

function scatterPellets({ layer, from, to }) {
  return Promise.all(
    PELLETS.map(([dx, dy]) =>
      fly(spawnBall(layer, 5), from, { x: to.x + dx, y: to.y + dy }, { duration: 220 })
    )
  );
}

function shineBeam({ layer, from, to }) {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const beam = spawn(layer, document.createElement("span"), "h-[3px] origin-left bg-[var(--ibm-text-accent)]", {
    left: `${from.x}px`,
    top: `${from.y - 1.5}px`,
    width: `${Math.hypot(to.x - from.x, to.y - from.y)}px`,
  });
  const rotate = `rotate(${angle}rad)`;
  const extend = beam.animate(
    { transform: [`${rotate} scaleX(0)`, `${rotate} scaleX(1)`] },
    { duration: 120, fill: "forwards" }
  );
  extend.onfinish = () => {
    beam.animate({ opacity: [1, 0] }, 220).onfinish = () => beam.remove();
  };
  return extend.finished;
}

// The offsets put the bottom of the hammer head on the target, pivoting at the handle's end.
function swingHammer({ layer, to, icon }) {
  const hammer = spawn(layer, icon, "size-16", {
    left: `${to.x - 48}px`,
    top: `${to.y - 50}px`,
    transformOrigin: "8px 32px",
  });
  const swing = hammer.animate(
    [
      { transform: "rotate(-30deg)", opacity: 0, easing: "ease-out" },
      { transform: "rotate(-80deg)", opacity: 1, offset: 0.5, easing: "ease-in" },
      { transform: "rotate(0deg)", opacity: 1 },
    ],
    { duration: 340, fill: "forwards" }
  );
  swing.onfinish = () => {
    hammer.animate(
      { transform: ["rotate(0deg)", "rotate(-25deg)"], opacity: [1, 0] },
      { duration: 260, easing: "ease-out" }
    ).onfinish = () => hammer.remove();
  };
  return swing.finished;
}

async function throwBoomerang({ layer, from, to, icon }) {
  const curve = (start, end) => ({
    bend: { x: (end.y - start.y) * 0.2, y: (start.x - end.x) * 0.2 },
    spin: 900,
    duration: 450,
  });
  const boomerang = () => spawn(layer, icon.cloneNode(true), "-left-4 -top-4 size-8", {});
  await fly(boomerang(), from, to, curve(from, to));
  fly(boomerang(), to, from, curve(to, from));
}

const PELLETS = [
  [0, 1, 4],
  [-13, -7, 3.5],
  [11, -10, 3],
  [15, 7, 3.5],
  [-8, 13, 3],
  [4, 16, 2.5],
  [-2, -16, 3],
];

const SPOKES = [0.3, 1.5, 2.6, 3.9, 5.2];

// `mark` lists the overlapping circles [x, y, radius] in px that make up one hole.
// Icons point right. Only `icon` turns to follow the pointer; `base` stays put.
// `attack` resolves at the moment of impact.
export const WEAPONS = {
  cannon: {
    label: "Cannon",
    icon: <path d="M-6 -4 L12 -3 V3 L-6 4 A4 4 0 0 1 -6 -4 Z" />,
    base: (
      <>
        <circle cy="5" r="6" fill="var(--icon-bg)" stroke="currentColor" strokeWidth="2" />
        <circle cy="5" r="1.5" />
      </>
    ),
    mark: [[0, 0, 13], [9, -6, 8], [-8, 7, 8], [6, 9, 7], [-7, -8, 6]],
    attack: lobBall,
  },
  shotgun: {
    label: "Shotgun",
    icon: <path d="M-3 -4 H13 V-1.5 H-3 Z M-1 -0.5 H9 V2 H-1 Z M-4 -4 V2 L-12 6 L-13 1 Z" />,
    mark: PELLETS,
    attack: scatterPellets,
  },
  laser: {
    label: "Laser",
    icon: <path d="M-9 -5 H5 V-3 H8 V-5 H10 V-2.5 H13 V-0.5 H10 V2 H8 V0 H5 V2 H-2 L-4 9 H-9 L-7 2 H-9 Z" />,
    mark: [-20, -15, -10, -5, 0, 5, 10, 15, 20].map((x) => [x, x * -0.35, 3.5]),
    attack: shineBeam,
  },
  hammer: {
    label: "Hammer",
    icon: <path d="M-12 -1.5 H4 V-9 H12 V9 H4 V1.5 H-12 Z" />,
    mark: [
      [0, 0, 8],
      ...SPOKES.flatMap((angle) =>
        [[10, 4], [16, 2.5]].map(([reach, radius]) => [
          Math.cos(angle) * reach,
          Math.sin(angle) * reach,
          radius,
        ])
      ),
    ],
    attack: swingHammer,
  },
  boomerang: {
    label: "Boomerang",
    icon: <path d="M-8 -11 C2 -10 11 -6 11 0 C11 6 2 10 -8 11 C-11 11 -11 7 -8 6 C-2 4 2 3 2 0 C2 -3 -2 -4 -8 -6 C-11 -7 -11 -11 -8 -11 Z" />,
    mark: [[-14, 9, 3], [-10, 3, 5], [-4, -2, 6.5], [4, -3, 6.5], [11, 1, 5], [15, 7, 3]],
    attack: throwBoomerang,
  },
};
