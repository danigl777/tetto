"use client";

import { useState, useTransition } from "react";
import { excluirAviso, resolverAviso } from "@/app/actions/avisos";
import { Icones } from "./Icones";

export type Aviso = { chave: string; texto: string; curto?: string; urgente?: boolean; href?: string; rotuloLink?: string };

export default function ListaAvisos({ avisos, feitosAntes = [] }: { avisos: Aviso[]; feitosAntes?: Aviso[] }) {
  const [ocultos, setOcultos] = useState<string[]>([]);
  const [feitos, setFeitos] = useState<Aviso[]>([]);
  const [verFeitos, setVerFeitos] = useState(false);
  const [reabertos, setReabertos] = useState<string[]>([]);
  const [excluidos, setExcluidos] = useState<string[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  function marcar(a: Aviso) {
    setErro(null);
    setOcultos((o) => [...o, a.chave]);
    setFeitos((f) => [a, ...f.filter((x) => x.chave !== a.chave)]);
    iniciar(async () => {
      const r = await resolverAviso(a.chave, true);
      if (r && "erro" in r && r.erro) {
        setErro(r.erro);
        setOcultos((o) => o.filter((c) => c !== a.chave));
        setFeitos((f) => f.filter((x) => x.chave !== a.chave));
      }
    });
  }

  function desfazer(a: Aviso) {
    setErro(null);
    setReabertos((x) => [...x, a.chave]);
    setFeitos((f) => f.filter((x) => x.chave !== a.chave));
    setOcultos((o) => o.filter((c) => c !== a.chave));
    iniciar(async () => {
      const r = await resolverAviso(a.chave, false);
      if (r && "erro" in r && r.erro) {
        setErro(r.erro);
        setReabertos((x) => x.filter((c) => c !== a.chave));
      }
    });
  }

  function excluir(a: Aviso) {
    if (!window.confirm(`Excluir este lembrete de vez? Ele não vai aparecer mais.\n\n${a.curto ?? a.texto}`)) return;
    setErro(null);
    setExcluidos((x) => [...x, a.chave]);
    setFeitos((f) => f.filter((x) => x.chave !== a.chave));
    setOcultos((o) => [...o, a.chave]);
    iniciar(async () => {
      const r = await excluirAviso(a.chave);
      if (r && "erro" in r && r.erro) {
        setErro(r.erro);
        setExcluidos((x) => x.filter((c) => c !== a.chave));
      }
    });
  }

  const reabrir = feitosAntes.filter((a) => reabertos.includes(a.chave));
  const visiveis = [...avisos, ...reabrir.filter((f) => !avisos.some((a) => a.chave === f.chave))].filter((a) => !ocultos.includes(a.chave));
  const antigos = feitosAntes.filter((a) => !excluidos.includes(a.chave) && !reabertos.includes(a.chave) && !feitos.some((f) => f.chave === a.chave) && !avisos.some((x) => x.chave === a.chave));

  return (
    <>
      {erro && <div className="aviso erro">{erro}</div>}
      {feitos.map((a) => (
        <div key={`f:${a.chave}`} className="aviso-feito">
          <span className="corta">✓ Feito: {a.curto ?? a.texto}</span>
          <button type="button" className="link" onClick={() => desfazer(a)}>Desfazer</button>
          <button type="button" className="excluir" onClick={() => excluir(a)}>Excluir</button>
        </div>
      ))}
      {visiveis.length === 0 ? (feitos.length > 0 ? null : (
        <div className="vidro vazio"><p className="sutil" style={{ margin: 0 }}>Nada pendente agora.</p></div>
      )) : (
        visiveis.map((a) => (
          <div key={a.chave} className={`vidro item${a.urgente ? " urgente" : ""}`}>
            <span className="icone">{Icones.alerta}</span>
            <span style={{ flex: 1 }}>{a.curto ? <><span className="so-pc">{a.texto}</span><span className="so-cel">{a.curto}</span></> : a.texto}{a.href && <> · <a className="link" href={a.href} target={a.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">{a.rotuloLink ?? "abrir"}</a></>}</span>
            <label className="check-resolvido" title="Marcar como resolvido">
              <input type="checkbox" onChange={() => marcar(a)} aria-label={`Marcar como resolvido: ${a.texto}`} />
              <span>Feito</span>
            </label>
          </div>
        ))
      )}
      {antigos.length > 0 && (
        <div className="avisos-feitos-antes">
          <button type="button" className="link sutil" onClick={() => setVerFeitos((v) => !v)}>
            {verFeitos ? "Esconder" : "Ver"} avisos marcados como feitos ({antigos.length})
          </button>
          {verFeitos &&
            antigos.map((a) => (
              <div key={`a:${a.chave}`} className="aviso-feito">
                <span className="corta">✓ {a.curto ?? a.texto}</span>
                <button type="button" onClick={() => desfazer(a)}>Reabrir</button>
                <button type="button" className="excluir" onClick={() => excluir(a)}>Excluir</button>
              </div>
            ))}
        </div>
      )}
    </>
  );
}
