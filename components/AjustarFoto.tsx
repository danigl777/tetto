"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import FotoCapa, { type Enquadramento } from "./FotoCapa";
import { ajustarFoto } from "@/app/actions/inquilinos";

export default function AjustarFoto({ imovelId, src, inicial }: { imovelId: string; src: string; inicial: Enquadramento }) {
  const [aberto, setAberto] = useState(false);
  const [e, setE] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();
  const arrasto = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const router = useRouter();

  function mover(ev: React.PointerEvent) {
    if (!arrasto.current || !area.current) return;
    const r = area.current.getBoundingClientRect();
    // arrastar para a direita mostra mais do lado esquerdo da foto
    const dx = ((ev.clientX - arrasto.current.px) / r.width) * 100 / e.zoom;
    const dy = ((ev.clientY - arrasto.current.py) / r.height) * 100 / e.zoom;
    const lim = (v: number) => Math.max(0, Math.min(100, v));
    setE((a) => ({ ...a, x: lim(arrasto.current!.x - dx), y: lim(arrasto.current!.y - dy) }));
  }

  function salvar() {
    setErro(null);
    iniciar(async () => {
      const r = await ajustarFoto(imovelId, e);
      if (r && "erro" in r && r.erro) return setErro(r.erro);
      setAberto(false);
      router.refresh();
    });
  }

  if (!aberto) {
    return (
      <button type="button" className="botao secundario pequeno" onClick={() => { setE(inicial); setAberto(true); }}>
        Ajustar enquadramento
      </button>
    );
  }

  return (
    <div className="visualizador" role="dialog" aria-modal="true" aria-label="Ajustar foto">
      <div className="visualizador-topo">
        <span>Arraste a foto para enquadrar</span>
        <span className="visualizador-acoes">
          <button type="button" className="link" onClick={() => setAberto(false)}>Cancelar</button>
          <button type="button" className="botao pequeno" onClick={salvar} disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
        </span>
      </div>
      <div className="ajuste">
        {erro && <div className="aviso erro">{erro}</div>}
        <div
          ref={area}
          className="capa ajuste-area"
          onPointerDown={(ev) => { (ev.target as HTMLElement).setPointerCapture?.(ev.pointerId); arrasto.current = { px: ev.clientX, py: ev.clientY, x: e.x, y: e.y }; }}
          onPointerMove={mover}
          onPointerUp={() => (arrasto.current = null)}
          onPointerCancel={() => (arrasto.current = null)}
        >
          <FotoCapa src={src} e={e} />
        </div>
        <label className="ajuste-zoom">
          <span>Zoom</span>
          <input type="range" min={1} max={3} step={0.05} value={e.zoom} onChange={(ev) => setE((a) => ({ ...a, zoom: Number(ev.target.value) }))} />
        </label>
        <button type="button" className="link" style={{ color: "#fff" }} onClick={() => setE({ x: 50, y: 50, zoom: 1 })}>Voltar ao padrão</button>
      </div>
    </div>
  );
}
