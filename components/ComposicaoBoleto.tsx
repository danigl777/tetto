"use client";

import { useEffect, useState, useTransition } from "react";
import { salvarComposicao } from "@/app/actions/composicao";
import { brl } from "@/lib/formatar";

export type ContaOpcao = { id: string; descricao: string; categoria: string | null; valor: number; galpao: string | null; marcada: boolean; deOutro: string | null; doGalpao: boolean };

const texto = (v: number | null) => (v ? v.toFixed(2).replace(".", ",") : "");
const numero = (t: string) => (t.trim() ? Number(t.replace(/\./g, "").replace(",", ".")) : null);

/** Condomínio e IPTU com caixinha: os marcados o inquilino reembolsa. Depois de escolher, mostra só os escolhidos até clicar em Editar. */
export function EscolherContas({ contas, marcadas, mudar, nome, compacto }: { contas: ContaOpcao[]; marcadas: string[]; mudar: (ids: string[]) => void; nome?: string; compacto?: boolean }) {
  const [aberta, setAberta] = useState(marcadas.length === 0);
  if (contas.length === 0) return <p className="sutil" style={{ fontSize: 13, margin: 0 }}>Nenhum condomínio ou IPTU nas contas a pagar. Cadastre em Financeiro e volte aqui para ligar.</p>;
  const escolhidas = contas.filter((c) => marcadas.includes(c.id));
  if (!aberta) {
    return (
      <div className="contas-escolhidas">
        {nome && marcadas.map((id) => <input key={id} type="hidden" name={nome} value={id} />)}
        {escolhidas.length === 0 ? <span className="sutil">Nenhuma conta ligada.</span> : compacto ? null : escolhidas.map((c) => (
          <span key={c.id} className="conta-escolhida"><b>{c.descricao}</b><span>{brl(c.valor)}</span></span>
        ))}
        <button type="button" className="link" onClick={() => setAberta(true)}>{compacto ? "Editar condomínio e IPTU" : "Editar"}</button>
      </div>
    );
  }
  return (
    <div className="escolher-contas">
      {contas.map((c) => (
        <label key={c.id} className={`conta-opcao${c.deOutro ? " ocupada" : ""}`} title={c.deOutro ? `Já reembolsada por ${c.deOutro}` : undefined}>
          <input type="checkbox" name={nome} value={c.id} checked={marcadas.includes(c.id)} disabled={!!c.deOutro} onChange={(e) => mudar(e.target.checked ? [...marcadas, c.id] : marcadas.filter((x) => x !== c.id))} />
          <span className="conta-opcao-nome"><b>{c.descricao}</b><small className="sutil">{[c.categoria, c.galpao, c.deOutro ? `reembolsada por ${c.deOutro}` : null].filter(Boolean).join(" · ")}</small></span>
          <span className="conta-opcao-valor">{brl(c.valor)}</span>
        </label>
      ))}
      {marcadas.length > 0 && <div className="escolher-fim"><button type="button" className="botao secundario pequeno" onClick={() => setAberta(false)}>Pronto</button></div>}
    </div>
  );
}

export default function ComposicaoBoleto({ contratoId, aluguel, indice, reajusteInicial, contas, children }: { contratoId: string; aluguel: number; indice: string; reajusteInicial: number | null; contas: ContaOpcao[]; children?: React.ReactNode }) {
  const iniciais = contas.filter((c) => c.marcada).map((c) => c.id);
  const [reajuste, setReajuste] = useState(texto(reajusteInicial));
  const [marcadas, setMarcadas] = useState<string[]>(iniciais);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const [editando, setEditando] = useState(false);
  useEffect(() => {
    const abrir = (e: Event) => { if ((e as CustomEvent).detail === "contrato") setEditando(true); };
    window.addEventListener("tetto:abrir-aba", abrir);
    return () => window.removeEventListener("tetto:abrir-aba", abrir);
  }, []);
  const escolhidas = contas.filter((c) => marcadas.includes(c.id));
  const total = aluguel + (numero(reajuste) ?? 0) + escolhidas.reduce((t, c) => t + c.valor, 0);
  const salvar = () =>
    iniciar(async () => {
      const r = await salvarComposicao(contratoId, { reajuste: numero(reajuste), contas: marcadas });
      setMsg("erro" in r ? { ok: false, t: r.erro } : { ok: true, t: "Salvo" });
      if (!("erro" in r)) setEditando(false);
    });
  const mudou = reajuste !== texto(reajusteInicial) || marcadas.length !== iniciais.length || marcadas.some((id) => !iniciais.includes(id));
  const extras = (numero(reajuste) ?? 0) > 0 || escolhidas.length > 0;
  if (!editando)
    return (
      <div className="composicao composicao-fechada">
        <div className="linha-dado">
          <span className="sutil">Aluguel{extras ? " (boleto)" : ""}</span>
          <span className="composicao-resumo">
            <b>{brl(total)}</b>
            {extras && <small className="sutil">base {brl(aluguel)} + encargos</small>}
            {msg?.ok && <small className="texto-ok">Salvo</small>}
          </span>
        </div>
        <button type="button" className="botao secundario pequeno" onClick={() => { setMsg(null); setEditando(true); }}>✎ Editar composição do boleto</button>
        {children && <div className="composicao-extras">{children}</div>}
      </div>
    );
  return (
    <div className="composicao">
      <div className="composicao-cab">
        <span className="rotulo">Composição do boleto</span>
        <span className="composicao-acoes">
          {msg && <span className={msg.ok ? "texto-ok" : "texto-atraso"} style={{ fontSize: 13 }}>{msg.t}</span>}
          <button type="button" className="link sutil" disabled={pendente} onClick={() => { setReajuste(texto(reajusteInicial)); setMarcadas(iniciais); setMsg(null); setEditando(false); }}>Cancelar</button>
          <button type="button" className="botao pequeno" disabled={pendente || !mudou} onClick={salvar}>{pendente ? "Salvando…" : "Salvar"}</button>
        </span>
      </div>
      <div className="composicao-corpo">
        <div className="composicao-soma">
          <div className="linha-dado"><span className="sutil">Aluguel base</span><span>{brl(aluguel)}</span></div>
          <div className="linha-dado">
            <label htmlFor="cp-reaj" className="sutil">+ Reajuste {indice} aplicado</label>
            <input id="cp-reaj" className="composicao-input" inputMode="decimal" placeholder="0,00" value={reajuste} onChange={(e) => { setMsg(null); setReajuste(e.target.value.replace(/[^\d,.]/g, "")); }} />
          </div>
          {escolhidas.map((c) => (
            <div key={c.id} className="linha-dado"><span className="sutil corta">+ {c.descricao}</span><span>{brl(c.valor)}</span></div>
          ))}
          <div className="linha-dado composicao-total"><span>Total do boleto</span><b>{brl(total)}</b></div>
        </div>
        <div className="composicao-lista">
          <span className="sutil" style={{ fontSize: 12.5 }}>Condomínio e IPTU que nós pagamos e o inquilino reembolsa junto com o aluguel:</span>
          <EscolherContas compacto contas={contas} marcadas={marcadas} mudar={(ids) => { setMsg(null); setMarcadas(ids); }} />
          {children && <div className="composicao-extras">{children}</div>}
        </div>
      </div>
    </div>
  );
}
