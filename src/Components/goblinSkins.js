const SKINS = [
  { light: "#6fae4e", dark: "#4a7d35" },
  { light: "#8a9a3c", dark: "#616e28" },
  { light: "#4f9a6b", dark: "#357049" },
];

export const skinFor = (variant) => SKINS[variant % SKINS.length];
