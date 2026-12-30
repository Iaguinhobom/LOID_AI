import { GalaxyCanvas } from './GalaxyCanvas';

/** Logo LOID IA com a galáxia espiral viva atrás das letras. */
export function GalaxyLogo() {
  return (
    <div role="img" aria-label="LOID AI" className="loid-galaxy-logo">
      <GalaxyCanvas className="loid-galaxy-canvas" />
      <img src="/assets/loid-letras.webp" alt="" width={625} height={450} fetchPriority="high" />
    </div>
  );
}
