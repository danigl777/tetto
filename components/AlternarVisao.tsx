"use client";

import { useEffect, useState } from "react";

/** Alterna a lista (inquilinos, galpões) entre quadrados e lista, lembrando a última escolha. */
export default function AlternarVisao({ children, chave = "inquilinos" }: { children: React.ReactNode; chave?: string }) {
  const [modo, setModo] = useState<"cartoes" | "lista">("cartoes");
  useEffect(() => {
    const salvo = localStorage.getItem(`tetto:${chave}-visao`);
    if (salvo === "lista" && !window.matchMedia("(max-width: 959.98px)").matches) setModo("lista");
  }, []);
  const mudar = (m: "cartoes" | "lista") => {
    setModo(m);
    localStorage.setItem(`tetto:${chave}-visao`, m);
  };
  return (
    <>
      <div className="alternar-visao" role="group" aria-label="Formato da lista">
        <button type="button" className={modo === "cartoes" ? "ativo" : ""} onClick={() => mudar("cartoes")} aria-pressed={modo === "cartoes"} title="Quadrados">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>
          Quadrados
        </button>
        <button type="button" className={modo === "lista" ? "ativo" : ""} onClick={() => mudar("lista")} aria-pressed={modo === "lista"} title="Lista">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></svg>
          Lista
        </button>
      </div>
      <div className={modo === "lista" ? "visao-lista" : "visao-cartoes"}>{children}</div>
    </>
  );
}
