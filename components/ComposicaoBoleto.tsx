"use client";

import { useState, useTransition } from "react";
import { salvarComposicao } from "@/app/actions/composicao";
import { brl } from "@/lib/formatar";

const texto = (v: number | null) => (v ? v.toFixed(2).replace(".", ",") : "");
const numero = (t: string) => (t.trim() ? Number(t.replace(/\./g, "").replace(",", ".")) : null);

export default function ComposicaoBoleto({ contratoId, aluguel, indice, inicial }: { contratoId: string; aluguel: number; indice: string; inicial: { reajuste: number | null; condominio: number | null; iptu: number | null } }) {
  const [reajuste, setReajuste] = useState(texto(inicial.reajuste));
  const [condominio, setCondominio] = useState(texto(inicial.condominio));
  const [iptu, setIptu] = useState(texto(inicial.iptu));
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const total = aluguel + (numero(reajuste) ?? 0) + (numero(condominio) ?? 0) + (numero(iptu) ?? 0);
  const mudou = reajuste !== texto(inicial.reajuste) || condominio !== texto(inicial.condominio) || iptu !== texto(inicial.iptu);
  const campo = (id: string, rotulo: string, v: string, set: (s: string) => void) => (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <input id={id} inputMode="decimal" placeholder="0,00" value={v} onChange={(e) => { setMsg(null); set(e.target.value.replace(/[^\d,.]/g, "")); }} />
    </div>
  );
  return (
    <form
      className="composicao"
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          const r = await salvarComposicao(contratoId, { reajuste: numero(reajuste), condominio: numero(condominio), iptu: numero(iptu) });
          setMsg("erro" in r ? { ok: false, t: r.erro } : { ok: true, t: "Salvo" });
        });
      }}
    >
      <div className="composicao-cab">
        <span className="rotulo">Composição do boleto</span>
        <span className="sutil">Condomínio e IPTU: a empresa paga e o inquilino reembolsa junto com o aluguel</span>
      <div className="composicao-acoes">
        {msg && <span className={msg.ok ? "texto-ok" : "texto-atraso"} style={{ fontSize: 13 }}>{msg.t}</span>}
        <button className="botao pequeno" disabled={pendente || !mudou}>{pendente ? "Salvando…" : "Salvar valores"}</button>
      </div>
      </div>
      <div className="composicao-grade">
        <div className="campo"><label>Aluguel base</label><div className="composicao-fixo">{brl(aluguel)}</div></div>
        <span className="composicao-op">+</span>
        {campo("cp-reaj", `Reajuste ${indice} aplicado`, reajuste, setReajuste)}
        <span className="composicao-op">+</span>
        {campo("cp-cond", "Condomínio", condominio, setCondominio)}
        <span className="composicao-op">+</span>
        {campo("cp-iptu", "IPTU", iptu, setIptu)}
        <span className="composicao-op">=</span>
        <div className="campo"><label>Total do boleto</label><div className="composicao-fixo total">{brl(total)}</div></div>
      </div>
    </form>
  );
}
