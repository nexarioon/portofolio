import { useState } from "react";
import Farewell from "./Farewell";
import Horde from "./Horde";

export default function Raid({ onHit, onCollapse, onLeave }) {
  const [herald, setHerald] = useState(null);
  return herald ? (
    <Farewell herald={herald} onLeave={onLeave} />
  ) : (
    <Horde onHit={onHit} onCollapse={onCollapse} onLeave={setHerald} />
  );
}
