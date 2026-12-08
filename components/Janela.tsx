"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

/** Janela por cima da página (fora dos cartões de vidro, para ficar fixa na tela). */
export default function Janela({ titulo, rotulo, sub, fechar, travada, children }: { titulo: string; rotulo?: string; sub?: string; fechar: () => void; travada?: boolean; children: React.ReactNode }) {
  useEffect(() => {
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !travada && fechar();
    document.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", esc);
    };
  }, [fechar, travada]);

  return createPortal(
    <div className="janela-fundo" role="dialog" aria-modal="true" aria-label={titulo} onClick={() => !travada && fechar()}>
      <div className="janela vidro" onClick={(e) => e.stopPropagation()}>
        <div className="janela-topo">
          <div>
            {rotulo && <span className="rotulo">{rotulo}</span>}
            <h2>{titulo}</h2>
            {sub && <span className="sutil">{sub}</span>}
          </div>
          <button type="button" className="fechar" aria-label="Fechar" onClick={fechar} disabled={travada}>×</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
