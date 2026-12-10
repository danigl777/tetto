"use client";

import { useState, useTransition } from "react";
import { trocarLinkPortal } from "@/app/actions/portal";

/** Link exclusivo da página do inquilino: abrir, copiar, mandar no WhatsApp e trocar. */
export default function LinkInquilino({ id, url, zap, nome }: { id: string; url: string; zap: string | null; nome: string }) {
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const texto = `Olá! Este é o link da sua locação no tetto, com boletos, recibos e o contrato: ${url}`;
  return (
    <div className="link-inquilino">
      <span className="sutil" style={{ fontSize: 13 }}>Página do inquilino (link exclusivo, sem senha)</span>
      <div className="link-inquilino-botoes">
        <a className="botao pequeno" href={url} target="_blank" rel="noreferrer">Ver como o inquilino vê</a>
        <button type="button" className="botao secundario pequeno" onClick={async () => { await navigator.clipboard.writeText(url); setCopiado(true); setTimeout(() => setCopiado(false), 2000); }}>{copiado ? "✓ Copiado" : "Copiar link"}</button>
        {zap && <a className="botao secundario pequeno" href={`https://wa.me/${zap}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer">Mandar no WhatsApp</a>}
        <button
          type="button"
          className="link sutil"
          disabled={pendente}
          onClick={() => {
            if (!window.confirm(`Trocar o link de ${nome}? O link antigo para de funcionar.`)) return;
            setErro(null);
            iniciar(async () => {
              const r = await trocarLinkPortal(id);
              if ("erro" in r && r.erro) setErro(r.erro);
            });
          }}
        >
          Trocar link
        </button>
      </div>
      {erro && <span className="texto-atraso" style={{ fontSize: 13 }}>{erro}</span>}
    </div>
  );
}
