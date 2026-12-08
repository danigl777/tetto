/* eslint-disable @next/next/no-img-element */
export type Enquadramento = { x: number; y: number; zoom: number };

/** Mostra a foto preenchendo o espaço sem distorcer, no enquadramento escolhido. */
export default function FotoCapa({ src, e, alt = "Foto do imóvel" }: { src: string; e?: Partial<Enquadramento>; alt?: string }) {
  const x = e?.x ?? 50, y = e?.y ?? 50, zoom = e?.zoom ?? 1;
  return (
    <img
      src={src}
      alt={alt}
      className="foto-capa"
      decoding="async"
      style={{ objectPosition: `${x}% ${y}%`, transform: `scale(${zoom})`, transformOrigin: `${x}% ${y}%` }}
    />
  );
}
