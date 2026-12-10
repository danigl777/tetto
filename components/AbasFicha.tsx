"use client";

import { Children, isValidElement, useEffect, useState } from "react";

/** Uma aba da ficha (só guarda título, resumo e conteúdo; quem desenha é AbasFicha). */
export function Aba(_: { id: string; titulo: string; resumo?: React.ReactNode; alerta?: boolean; children: React.ReactNode }) {
  return null;
}

/** Ficha em abas: a lista de abas em cima e o conteúdo da aba escolhida ocupando o resto da tela. */
export default function AbasFicha({ children, chave }: { children: React.ReactNode; chave: string }) {
  const abas = Children.toArray(children).filter(isValidElement) as React.ReactElement<{ id: string; titulo: string; resumo?: React.ReactNode; alerta?: boolean; children: React.ReactNode }>[];
  const [ativa, setAtiva] = useState(abas[0]?.props.id);
  useEffect(() => {
    const daUrl = new URLSearchParams(window.location.search).get("aba");
    const salva = daUrl ?? sessionStorage.getItem(`tetto:aba:${chave}`);
    if (salva && abas.some((a) => a.props.id === salva)) setAtiva(salva);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  const escolher = (id: string) => {
    setAtiva(id);
    sessionStorage.setItem(`tetto:aba:${chave}`, id);
    // no celular, leva a tela até o conteúdo da aba escolhida
    if (window.matchMedia("(max-width: 959.98px)").matches)
      requestAnimationFrame(() => document.querySelector(".ficha-abas-conteudo")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  // atalhos de fora das abas (ex.: o aluguel no topo da ficha abre a aba Contrato)
  useEffect(() => {
    const abrir = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (abas.some((a) => a.props.id === id)) escolher(id);
    };
    window.addEventListener("tetto:abrir-aba", abrir);
    return () => window.removeEventListener("tetto:abrir-aba", abrir);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, abas.length]);
  const atual = abas.find((a) => a.props.id === ativa) ?? abas[0];
  return (
    <div className="ficha-abas">
      <nav className="ficha-abas-lista" role="tablist">
        {abas.map((a) => (
          <button key={a.props.id} type="button" role="tab" aria-selected={a.props.id === atual?.props.id} className={a.props.id === atual?.props.id ? "ativo" : ""} onClick={() => escolher(a.props.id)}>
            <span>{a.props.titulo}</span>
            {a.props.resumo != null && a.props.resumo !== "" && <small className={a.props.alerta ? "alerta" : ""}>{a.props.resumo}</small>}
          </button>
        ))}
      </nav>
      <section className="vidro ficha-abas-conteudo" role="tabpanel">
        {atual && (
          <>
            <h2 className="rotulo">{atual.props.titulo}</h2>
            <div className="ficha-abas-corpo">{atual.props.children}</div>
          </>
        )}
      </section>
    </div>
  );
}

/** Botão que abre uma aba da ficha. */
export function IrParaAba({ id, className, children }: { id: string; className?: string; children: React.ReactNode }) {
  return <button type="button" className={className} onClick={() => window.dispatchEvent(new CustomEvent("tetto:abrir-aba", { detail: id }))}>{children}</button>;
}
