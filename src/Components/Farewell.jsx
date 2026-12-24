import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "./damage";
import { skinFor } from "./goblinSkins";

const APPROACH_MS = 2400;
const STEPS = 8;
const WAVES = 5;
const WAVE_MS = 420;
const RAISE_MS = 450;
const EXIT_MS = 900;
const WAVING_AT = APPROACH_MS + RAISE_MS;
const EXIT_AT = WAVING_AT + WAVES * WAVE_MS + 250;

const VIEW = { width: 240, height: 260 };
// Height of the side-view goblin at scale 1, so the swap to this drawing is seamless.
const HORDE_HEIGHT = 46;

const ARM_UP = "rotate(-108deg)";
const HAND_UP = "rotate(-62deg)";

function standIn(svg, herald) {
  const height = Math.min(innerHeight * 1.2, innerWidth * 1.1);
  const width = (height * VIEW.width) / VIEW.height;
  Object.assign(svg.style, { width: `${width}px`, height: `${height}px`, transformOrigin: "50% 100%" });

  const feetAt = (y, scale) =>
    `translate(${innerWidth / 2 - width / 2}px, ${y - height}px) scale(${scale})`;
  const closeUp = Math.max(innerHeight, innerHeight * 0.12 + height);
  return {
    far: feetAt(herald.y, (HORDE_HEIGHT * herald.scale) / height),
    near: feetAt(closeUp, 1),
    crouched: feetAt(closeUp - height * 0.03, 1),
    below: feetAt(innerHeight + height * 1.1, 1),
  };
}

export default function Farewell({ herald, onLeave }) {
  const svgRef = useRef(null);

  useEffect(() => {
    const svg = svgRef.current;
    const part = (name) => svg.querySelector(`[data-part="${name}"]`);
    const { far, near, crouched, below } = standIn(svg, herald);
    const animations = [];
    const play = (element, keyframes, options) => {
      const animation = element.animate(keyframes, { fill: "both", ...options });
      animations.push(animation);
      return animation;
    };

    let exit;
    if (prefersReducedMotion()) {
      svg.style.transform = near;
      part("arm").style.transform = ARM_UP;
      part("forearm").style.transform = HAND_UP;
      exit = play(svg, { opacity: [0, 1, 1, 0], offset: [0, 0.1, 0.9, 1] }, { duration: 4000 });
    } else {
      const step = APPROACH_MS / STEPS;
      const stepping = { duration: step * 2, iterations: STEPS / 2, fill: "none", easing: "ease-in-out" };
      const waving = { delay: WAVING_AT, duration: WAVE_MS, iterations: WAVES, fill: "none", easing: "ease-in-out" };

      play(svg, { transform: [far, near] }, { duration: APPROACH_MS, easing: "cubic-bezier(0.55, 0, 0.75, 0.7)" });
      play(part("body"), {
        transform: ["none", "translate(-3px, -6px) rotate(-2.5deg)", "none", "translate(3px, -6px) rotate(2.5deg)", "none"],
      }, stepping);
      play(part("leftLeg"), { transform: ["none", "none", "none", "translateY(-15px)", "none"] }, stepping);
      play(part("rightLeg"), { transform: ["none", "translateY(-15px)", "none", "none", "none"] }, stepping);
      play(part("clubArm"), { transform: ["none", "rotate(9deg)", "none", "rotate(-7deg)", "none"] }, stepping);

      const raise = { delay: APPROACH_MS, duration: RAISE_MS, easing: "cubic-bezier(0.3, 1.5, 0.6, 1)" };
      play(part("arm"), { transform: ["rotate(0deg)", ARM_UP] }, raise);
      play(part("forearm"), { transform: ["rotate(0deg)", HAND_UP] }, raise);
      play(part("head"), { transform: ["none", "rotate(-6deg)"] }, raise);
      play(part("forearm"), {
        transform: [HAND_UP, "rotate(-34deg)", HAND_UP, "rotate(-92deg)", HAND_UP],
      }, waving);
      play(part("body"), { transform: ["none", "translateY(-3px) rotate(1deg)", "none"] }, waving);
      for (const [ear, angle] of [["leftEar", 9], ["rightEar", -9]]) {
        play(part(ear), { transform: ["none", `rotate(${angle}deg)`, "none"] }, waving);
      }
      for (const delay of [APPROACH_MS + 150, WAVING_AT + 1300]) {
        play(part("eyes"), { transform: ["none", "scaleY(0.1)", "none"] }, { delay, duration: 170, fill: "none" });
      }

      exit = play(svg, [
        { transform: near, easing: "ease-out" },
        { transform: crouched, offset: 0.25, easing: "cubic-bezier(0.6, 0, 0.9, 0.5)" },
        { transform: below },
      ], { delay: EXIT_AT, duration: EXIT_MS, fill: "forwards" });
    }
    exit.onfinish = onLeave;

    return () => animations.forEach((animation) => animation.cancel());
  }, [herald, onLeave]);

  const { light, dark } = skinFor(herald.variant);
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
      <svg
        ref={svgRef}
        data-testid="goblin-farewell"
        viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
        overflow="visible"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="absolute left-0 top-0 max-w-none"
      >
        <ellipse cx="120" cy="254" rx="52" ry="6" fill="#000000" opacity="0.2" />
        {[["leftLeg", 103, 95], ["rightLeg", 137, 145]].map(([name, hip, foot]) => (
          <g key={name} data-part={name}>
            <path d={`M${hip} 196 V244`} stroke={dark} strokeWidth="19" />
            <ellipse cx={foot} cy="248" rx="18" ry="8" fill={light} />
          </g>
        ))}
        <g transform="translate(120 200)">
          <g data-part="body">
            <g transform="translate(-120 -200)">
              <g transform="translate(88 142)">
                <g data-part="clubArm">
                  <path d="M-20 38 L-46 84" stroke="#7a4a21" strokeWidth="9" />
                  <path d="M-38 70 L-54 98" stroke="#5c3515" strokeWidth="21" />
                  <path d="M0 0 L-17 22 L-20 44" stroke={dark} strokeWidth="15" />
                  <circle cx="-20" cy="45" r="10" fill={light} />
                </g>
              </g>
              <path d="M88 136 C74 168 78 204 120 206 C162 204 166 168 152 136 C146 122 94 122 88 136 Z" fill={light} />
              <path d="M98 168 C100 190 140 190 142 168 C140 150 100 150 98 168 Z" fill="#ffffff" opacity="0.14" />
              <circle cx="120" cy="180" r="1.8" fill={dark} />
              <path d="M81 187 L159 187 L163 218 L146 208 L134 222 L120 209 L106 222 L94 208 L77 218 Z" fill="#6b3f1d" />
              <path d="M81 189 H159" stroke="#3f2410" strokeWidth="6" />
              <g transform="translate(120 122)">
                <g data-part="head">
                  <g transform="translate(-34 -46)">
                    <g data-part="leftEar">
                      <path d="M0 -12 L-62 -30 L4 20 Z" fill={light} stroke={dark} strokeWidth="2.5" />
                      <path d="M-4 -3 L-42 -20 L0 10 Z" fill={dark} />
                    </g>
                  </g>
                  <g transform="translate(34 -46)">
                    <g data-part="rightEar">
                      <path d="M0 -12 L62 -30 L-4 20 Z" fill={light} stroke={dark} strokeWidth="2.5" />
                      <path d="M4 -3 L42 -20 L0 10 Z" fill={dark} />
                    </g>
                  </g>
                  <path d="M0 14 C-20 12 -42 -14 -42 -44 C-42 -76 -22 -92 0 -92 C22 -92 42 -76 42 -44 C42 -14 20 12 0 14 Z" fill={light} />
                  <g transform="translate(0 -46)">
                    <g data-part="eyes">
                      <ellipse cx="-18" rx="11.5" ry="10.5" fill="#ffd54a" />
                      <ellipse cx="18" rx="11.5" ry="10.5" fill="#ffd54a" />
                      <circle cx="-16" cy="1" r="4.5" fill="#161616" />
                      <circle cx="16" cy="1" r="4.5" fill="#161616" />
                      <circle cx="-14.5" cy="-1" r="1.4" fill="#ffffff" />
                      <circle cx="17.5" cy="-1" r="1.4" fill="#ffffff" />
                    </g>
                  </g>
                  <path d="M-32 -62 L-10 -57 M32 -62 L10 -57" stroke={dark} strokeWidth="6" />
                  <path d="M-23 -18 C-12 -13 12 -13 23 -18 C20 4 -20 4 -23 -18 Z" fill="#3a1414" />
                  <path d="M-17 -15.6 L-13 -7 L-9 -14.4 Z M9 -14.4 L13 -7 L17 -15.6 Z M-4 0 L0 -7 L4 0 Z" fill="#fff8e1" />
                  <path d="M-5 -44 C-7 -32 -13 -28 -9 -22 C-5 -18 5 -18 9 -22 C13 -28 7 -32 5 -44" fill={light} stroke={dark} strokeWidth="2.5" />
                </g>
              </g>
              <g transform="translate(152 142)">
                <g data-part="arm">
                  <path d="M0 0 V36" stroke={light} strokeWidth="15" />
                  <g transform="translate(0 36)">
                    <g data-part="forearm">
                      <path d="M0 0 V34" stroke={light} strokeWidth="13" />
                      <path d="M-6 42 L-16 38 M-6 46 L-10 61 M0 47 V64 M6 46 L10 60" stroke={light} strokeWidth="6.5" />
                      <circle cy="42" r="11" fill={light} />
                      <circle cy="43" r="5.5" fill={dark} opacity="0.45" />
                    </g>
                  </g>
                </g>
              </g>
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}
