export default function Logo({ grande = false }: { grande?: boolean }) {
  return (
    <div className={grande ? "logo grande" : "logo"} aria-label="tetto.">
      tetto<span className="ponto">.</span>
    </div>
  );
}
