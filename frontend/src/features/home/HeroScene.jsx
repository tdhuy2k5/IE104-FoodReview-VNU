/**
 * Hero · Arch — faithful rebuild of Figma "Scene · 3D" (99:63).
 * Layers are the real exported assets from the Figma file, stacked with the
 * same 3D transforms (perspective 900, preserve-3d) and the same Figma Motion:
 *   · Plant · left  (100:63) rotateZ 0° → +2.8° → −1.9° → 0° over 7s
 *   · Plant · right (100:72) rotateZ 0° → −2.4° → +1.7° → 0° over 7s
 *   · Salad bowl    (100:80) rotateY −10° → +5° → −10° over 7s
 */
const ASSET = "/images/home";

export function HeroScene() {
  return (
    <div
      className="hp-scene"
      role="img"
      aria-label="Bát salad rau củ tươi với hai chậu cây cảnh quanh Làng Đại học"
    >
      <span className="hp-scene-layer hp-glow" aria-hidden="true">
        <img src={`${ASSET}/glow.png`} alt="" />
      </span>
      <span className="hp-scene-layer hp-plant-sl" aria-hidden="true">
        <img src={`${ASSET}/plant-simple-left.png`} alt="" />
      </span>
      <span className="hp-scene-layer hp-plant-sr" aria-hidden="true">
        <img src={`${ASSET}/plant-simple-right.png`} alt="" />
      </span>
      <span className="hp-scene-layer hp-plinth" aria-hidden="true">
        <img src={`${ASSET}/plinth.png`} alt="" />
      </span>
      <span className="hp-scene-layer hp-plant-l" aria-hidden="true">
        <img className="sway-left" src={`${ASSET}/plant-left.png`} alt="" />
      </span>
      <span className="hp-scene-layer hp-plant-r" aria-hidden="true">
        <img className="sway-right" src={`${ASSET}/plant-right.png`} alt="" />
      </span>
      <span className="hp-scene-layer hp-bowl" aria-hidden="true">
        <img className="bowl-spin" src={`${ASSET}/bowl.png`} alt="" />
      </span>
    </div>
  );
}
