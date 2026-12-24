export const SWING_SECONDS = 0.85;
export const IMPACT_SECONDS = 0.44;
export const CHEER_SECONDS = 1.1;

const mix = (from, to, amount) => from + (to - from) * amount;
const smooth = (t) => t * t * (3 - 2 * t);

// Joint angles in degrees. Limbs hang at 0, negative swings them forward.
const STANDING = {
  lift: 0, crouch: 0, lean: 4, head: 0, jaw: 0, ears: 0,
  nearArm: 10, nearForearm: -28, farArm: 10, farForearm: -25,
  nearThigh: -10, nearShin: 14, farThigh: 10, farShin: 8,
};

// A swing winds up slowly, lands fast, sticks for a moment, then recovers.
const SWING = [
  [0, {}],
  [0.3, { crouch: 3, lean: -16, head: 8, jaw: 6, ears: -12, nearArm: -205, nearForearm: -70, farArm: -50, farForearm: -40, nearThigh: -28, nearShin: 36, farThigh: 22, farShin: 20 }],
  [0.36, { crouch: 3.5, lean: -19, head: 10, jaw: 14, ears: -14, nearArm: -212, nearForearm: -75, farArm: -58, farForearm: -40, nearThigh: -30, nearShin: 38, farThigh: 24, farShin: 22 }],
  [IMPACT_SECONDS, { crouch: 4, lean: 30, head: -14, jaw: 16, ears: 22, nearArm: -62, nearForearm: -6, farArm: 45, farForearm: -20, nearThigh: -42, nearShin: 40, farThigh: 28, farShin: 12 }],
  [0.54, { crouch: 4.5, lean: 32, head: -12, jaw: 10, ears: -8, nearArm: -56, nearForearm: -10, farArm: 40, farForearm: -20, nearThigh: -42, nearShin: 42, farThigh: 28, farShin: 12 }],
  [SWING_SECONDS, {}],
].map(([time, pose]) => [time, { ...STANDING, ...pose }]);

function blend(from, to, amount) {
  return Object.fromEntries(Object.keys(from).map((joint) => [joint, mix(from[joint], to[joint], amount)]));
}

function swingPose(clock, leaps) {
  const next = Math.max(1, SWING.findIndex(([time]) => time >= clock));
  const [start, from] = SWING[next - 1];
  const [end, to] = SWING[next];
  const t = (clock - start) / (end - start);
  const pose = blend(from, to, end === IMPACT_SECONDS ? t * t : smooth(t));
  if (leaps && clock > 0.12 && clock < IMPACT_SECONDS) {
    pose.lift = 20 * Math.sin(((clock - 0.12) / (IMPACT_SECONDS - 0.12)) * Math.PI);
  }
  return pose;
}

function idlePose(clock) {
  const breath = Math.sin(clock * 3.2);
  return {
    ...STANDING,
    crouch: 0.6 + breath * 0.5,
    lean: 4 + breath * 1.2,
    head: Math.sin(clock * 1.7) * 7,
    ears: Math.sin(clock * 5.1) * 3,
    nearArm: 10 + breath * 3,
  };
}

function runPose(phase, effort) {
  const stride = Math.sin(phase);
  const passing = Math.cos(phase);
  const bounce = Math.abs(passing);
  return {
    lift: bounce * 3.5 * effort,
    crouch: (1 - bounce) * 1.8,
    lean: 6 + 14 * effort + Math.sin(phase * 2) * 2,
    // The head and ears trail the bounce by a fraction of a step.
    head: -10 * effort + Math.sin(phase * 2 - 0.7) * 4,
    jaw: 4 + Math.sin(phase * 2 - 1) * 4,
    ears: -14 * effort + Math.sin(phase * 2 - 1.3) * 14,
    nearArm: 18 + stride * 34,
    nearForearm: -42 + passing * 10,
    farArm: -8 - stride * 48,
    farForearm: -65 + stride * 18,
    nearThigh: -8 - stride * 46,
    nearShin: 18 + Math.max(0, passing) * 72,
    farThigh: -8 + stride * 46,
    farShin: 18 + Math.max(0, -passing) * 72,
  };
}

function cheerPose(clock) {
  const beat = clock * 11;
  const hop = Math.max(0, Math.sin(beat));
  const landing = Math.max(0, -Math.sin(beat));
  return {
    ...STANDING,
    lift: hop * 9,
    crouch: landing * 4,
    lean: -6,
    head: -10 + Math.sin(beat - 0.6) * 6,
    jaw: 16,
    ears: Math.sin(beat - 1) * 16,
    nearArm: -170 + Math.sin(beat * 2) * 18,
    nearForearm: -20,
    farArm: -160 - Math.sin(beat * 2) * 18,
    farForearm: -25,
    nearThigh: -10 - hop * 18 - landing * 20,
    nearShin: 14 + hop * 36 + landing * 34,
    farThigh: 8 + hop * 6 - landing * 14,
    farShin: 10 + hop * 34 + landing * 30,
  };
}

export function poseFor({ mode, clock, age, leaps, phase, speed }) {
  if (mode === "swing") return swingPose(clock, leaps);
  if (mode === "cheer") return cheerPose(clock);
  const effort = Math.min(1, speed / 170);
  return blend(idlePose(age), runPose(phase, effort), Math.min(1, speed / 60));
}

export function applyPose(parts, pose, { tilt, age }) {
  const rotate = (part, angle) => parts[part].setAttribute("transform", `rotate(${angle.toFixed(1)})`);
  const blinking = age % 3.4 < 0.13;
  const bend = `rotate(${pose.lean.toFixed(1)} 0 -14)`;

  parts.body.setAttribute("transform", `rotate(${tilt.toFixed(1)}) translate(0 ${(pose.crouch - pose.lift).toFixed(1)})`);
  parts.shadow.setAttribute("transform", `rotate(${tilt.toFixed(1)}) scale(${(1 - pose.lift / 45).toFixed(2)})`);
  parts.torso.setAttribute("transform", bend);
  parts.torsoFront.setAttribute("transform", bend);
  parts.eye.setAttribute("transform", `scale(1 ${blinking ? 0.1 : 1})`);
  rotate("head", pose.head - pose.lean * 0.5 - tilt * 0.4);
  rotate("jaw", pose.jaw);
  rotate("nearEar", pose.ears);
  rotate("farEar", pose.ears * 0.8);
  for (const joint of ["nearArm", "nearForearm", "farArm", "farForearm", "nearThigh", "nearShin", "farThigh", "farShin"]) {
    rotate(joint, pose[joint]);
  }
}
