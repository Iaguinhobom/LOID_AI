/** Logo LOID: a mesma arte, com o disco da galáxia girando no próprio plano. */
export function GalaxyLogo() {
  return (
    <div role="img" aria-label="LOID AI" className="loid-galaxy-logo loid-galaxy-animated">
      <div aria-hidden="true" className="loid-disc">
        <img src="/assets/loid-disc.webp" alt="" className="loid-disc-arms" />
        <img src="/assets/loid-disc.webp" alt="" className="loid-disc-core" />
      </div>
      <img src="/assets/loid-base.webp" alt="" width={625} height={450} fetchPriority="high" />
    </div>
  );
}
