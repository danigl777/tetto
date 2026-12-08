"use client";

import { useState, useTransition } from "react";
import { salvarComposicao } from "@/app/actions/composicao";
import { brl } from "@/lib/formatar";

export type ContaOpcao = { id: string; descricao: string; categoria: string | null; valor: number; galpao: string | null; marcada: boolean; deOutro: string | null; doGalpao: boolean };

const texto = (v: number | null) => (v ? v.toFixed(2).replace(".", ",") : "");
const numero = (t: string) => (t.trim() ? Number(t.replace(/\./g, "").replace(",", ".")) : null);

/** Lista de contas a pagar com caixinha: as marcadas o inquilino reembolsa no boleto. Usada na ficha e no Editar. */
export function EscolherContas({ contas, marcadas, mudar, nome }: { contas: ContaOpcao[]; marcadas: string[]; mudar: (ids: string[]) => void; nome?: string }) {
  if (contas.length === 0) return <p className="sutil" style={{ fontSize: 13, margin: 0 }}>Nenhuma conta a pagar cadastrada. Cadastre o condomínio e o IPTU em Financeiro e volte aqui para ligar.</p>;
  return (
    <div className="escolher-contas">
      {contas.map((c) => (
        <label key={c.id} className={`conta-opcao${c.deOutro ? " ocupada" : ""}`} title={c.deOutro ? `Já reembolsada por ${c.deOutro}` : undefined}>
          <input type="checkbox" name={nome} value={c.id} checked={marcadas.includes(c.id)} disabled={!!c.deOutro} onChange={(e) => mudar(e.target.checked ? [...marcadas, c.id] : marcadas.filter((x) => x !== c.id))} />
          <span className="conta-opcao-nome"><b>{c.descricao}</b><small className="sutil">{[c.categoria, c.galpao, c.deOutro ? `reembolsada por ${c.deOutro}` : null].filter(Boolean).join(" · ")}</small></span>
          <span className="conta-opcao-valor">{brl(c.valor)}</span>
        </label>
      ))}
    </div>
  );
}

export default function ComposicaoBoleto({ contratoId, aluguel, indice, reajusteInicial, contas }: { contratoId: string; aluguel: number; indice: string; reajusteInicial: number | null; contas: ContaOpcao[] }) {
  const iniciais = contas.filter((c) => c.marcada).map((c) => c.id);
  const [reajuste, setReajuste] = useState(texto(reajusteInicial));
  const [marcadas, setMarcadas] = useState<string[]>(iniciais);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const escolhidas = contas.filter((c) => marcadas.includes(c.id));
  const total = aluguel + (numero(reajuste) ?? 0) + escolhidas.reduce((t, c) => t + c.valor, 0);
  const mudou = reajuste !== texto(reajusteInicial) || marcadas.length !== iniciais.length || marcadas.some((id) => !iniciais.includes(id));
  return (
    <form
      className="composicao"
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          const r = await salvarComposicao(contratoId, { reajuste: numero(reajuste), contas: marcadas });
          setMsg("erro" in r ? { ok: false, t: r.erro } : { ok: true, t: "Salvo" });
        });
      }}
    >
      <div className="composicao-cab">
        <span className="rotulo">Composição do boleto</span>
        <span className="composicao-acoes">
          {msg && <span className={msg.ok ? "texto-ok" : "texto-atraso"} style={{ fontSize: 13 }}>{msg.t}</span>}
          <button className="botao pequeno" disabled={pendente || !mudou}>{pendente ? "Salvando…" : "Salvar"}</button>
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
          <span className="sutil" style={{ fontSize: 12.5 }}>Marque as contas que nós pagamos e o inquilino reembolsa junto com o aluguel:</span>
          <EscolherContas contas={contas} marcadas={marcadas} mudar={(ids) => { setMsg(null); setMarcadas(ids); }} />
        </div>
      </div>
    </form>
  );
}
