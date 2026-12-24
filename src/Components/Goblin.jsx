const SKINS = [
  { light: "#6fae4e", dark: "#4a7d35" },
  { light: "#8a9a3c", dark: "#616e28" },
  { light: "#4f9a6b", dark: "#357049" },
];

function Leg({ name, color }) {
  return (
    <g data-part={`${name}Thigh`} stroke={color} strokeWidth="4.5">
      <path d="M0 0 V7" />
      <g transform="translate(0 7)">
        <g data-part={`${name}Shin`}>
          <path d="M0 0 V6" strokeWidth="3.5" />
          <path d="M0 6.5 H4.5" strokeWidth="3" />
        </g>
      </g>
    </g>
  );
}

function Arm({ name, color, children }) {
  return (
    <g data-part={`${name}Arm`} stroke={color} strokeWidth="4">
      <path d="M0 0 V7" />
      <g transform="translate(0 7)">
        <g data-part={`${name}Forearm`}>
          {children}
          <path d="M0 0 V7" strokeWidth="3.5" />
        </g>
      </g>
    </g>
  );
}

// Drawn facing right with the feet at the origin. Every joint is a `data-part`
// group sitting on its pivot, so goblinPose only has to rotate it.
export default function Goblin({ variant }) {
  const { light, dark } = SKINS[variant % SKINS.length];
  return (
    <svg
      width="80"
      height="80"
      viewBox="-40 -64 80 80"
      overflow="visible"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      className="absolute left-0 top-0 hidden"
    >
      <ellipse data-part="shadow" rx="12" ry="2.5" fill="#000000" opacity="0.2" />
      <g data-part="body">
        <g transform="translate(-2 -14)"><Leg name="far" color={dark} /></g>
        <g data-part="torso">
          <g transform="translate(6 -26)"><Arm name="far" color={dark} /></g>
        </g>
        <g transform="translate(2 -14)"><Leg name="near" color={light} /></g>
        <g data-part="torsoFront">
          <path d="M-7 -13 C-11 -22 -5 -31 4 -30 C11 -28 11 -18 8 -13 Z" fill={light} />
          <path d="M-6 -20 C-7 -24 -4 -28 0 -29" stroke={dark} strokeWidth="1.5" />
          <path d="M-8 -17 L9 -16 L10 -8 L5 -11 L2 -7 L-2 -11 L-7 -7 Z" fill="#6b3f1d" />
          <g transform="translate(6 -28)">
            <g data-part="head">
              <g transform="translate(1 -8)">
                <path data-part="farEar" d="M0 -2 L-11 -9 L-1 3 Z" fill={dark} />
              </g>
              <g transform="translate(2 -1)">
                <path data-part="jaw" d="M-1 -1 L10 -1 L8 3.5 L1 3.5 Z" fill={dark} />
              </g>
              <path d="M-5 -6 C-5 -14 5 -17 11 -12 C13 -10 13 -8 19 -5 C16 -2 12 -2 11 -1 L0 0 C-4 -1 -5 -3 -5 -6 Z" fill={light} />
              <path d="M5 -1 L6 1.8 L7 -1 Z M9 -1 L10 1.5 L11 -1 Z" fill="#fff8e1" />
              <g transform="translate(8 -9)">
                <g data-part="eye">
                  <ellipse rx="2.6" ry="2.2" fill="#ffd54a" />
                  <circle cx="0.8" r="1" fill="#161616" />
                </g>
              </g>
              <path d="M4 -13 L11 -10.8" stroke={dark} strokeWidth="1.8" />
              <g transform="translate(-1 -7)">
                <path data-part="nearEar" d="M1 -3 L-15 -8 L0 4 Z" fill={light} stroke={dark} strokeWidth="0.8" />
              </g>
            </g>
          </g>
          <g transform="translate(1 -26)">
            <Arm name="near" color={light}>
              <g transform="translate(0 7) rotate(-75)">
                <path d="M0 -3 V12" stroke="#7a4a21" strokeWidth="3" />
                <path d="M0 9 V15" stroke="#5c3515" strokeWidth="7" />
              </g>
            </Arm>
          </g>
        </g>
      </g>
    </svg>
  );
}
