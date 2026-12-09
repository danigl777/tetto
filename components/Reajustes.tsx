"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Janela from "@/components/Janela";
import { aplicarReajuste, desfazerReajuste, salvarDadosReajuste } from "@/app/actions/reajustes";
import { brl } from "@/lib/formatar";

const paraNumero = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));
const pctTexto = (v: number) => v.toFixed(2).replace(".", ",");
const pctC = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");

export type LinhaReajuste = {
  contratoId: string;
  inquilino: string;
  galpao: string;
  indice: string;
  base: string | null; // data base gravada (último reajuste); null = início do contrato
  inicio: string;
  proximo: string;
  obs: string | null;
  minimo: number | null;
  atual: number;
  acumulado: { pct: number; meses: number; de: string; ate: string } | null;
};

/* ---------- aplicar ---------- */
export function BotaoAplicar({ l, classe = "botao pequeno" }: { l: LinhaReajuste; classe?: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" className={classe} onClick={() => setAberto(true)}>Aplicar</button>
      {aberto && <FormAplicar l={l} fechar={() => setAberto(false)} />}
    </>
  );
}

function FormAplicar({ l, fechar }: { l: LinhaReajuste; fechar: () => void }) {
  const router = useRouter();
  const sugerido = Math.max(l.minimo ?? 0, l.acumulado ? l.acumulado.pct : 0);
  const [data, setData] = useState(l.proximo);
  const [pct, setPct] = useState(pctTexto(sugerido));
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const p = Math.max(0, paraNumero(pct) || 0);
  const novo = Math.round(l.atual * (1 + p / 100) * 100) / 100;

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await aplicarReajuste(l.contratoId, { data, indice: l.indice, percentual: paraNumero(pct) || 0 });
      if ("erro" in r) return setErro(r.erro);
      fechar();
      router.refresh();
    });
  }

  return (
    <Janela titulo={`Reajuste · ${l.inquilino}`} rotulo="Reajustes" sub={l.galpao} fechar={fechar} travada={pendente}>
      <form onSubmit={salvar}>
        <div className="grade-form">
          <div className="campo">
            <label htmlFor="rj-data">Data do reajuste</label>
            <input id="rj-data" type="date" value={data} onChange={(e) => setData(e.target.value)} required />
          </div>
          <div className="campo">
            <label htmlFor="rj-pct">Percentual aplicado (%)</label>
            <input id="rj-pct" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value.replace(/[^\d,.-]/g, ""))} required />
            <span className="sutil dica">
              {l.acumulado
                ? `${l.acumulado.meses < 12 ? `Parcial (${l.acumulado.meses} de 12 meses publicados). ` : ""}Banco Central, ${mesAno(l.acumulado.de)} a ${mesAno(l.acumulado.ate)}.`
                : "Índice indisponível agora: digite o percentual."}
              {l.minimo && l.acumulado && l.acumulado.pct < l.minimo ? ` Abaixo do mínimo do contrato: vale ${pctTexto(l.minimo)}%.` : l.acumulado && l.acumulado.pct < 0 ? " Deu negativo: o aluguel fica igual." : ""}
            </span>
          </div>
          <div className="campo g2 rj-conta">
            <span className="sutil" style={{ fontSize: 13 }}>Índice: {l.indice}{l.minimo ? ` · mínimo ${pctC(l.minimo)}% (só se o ${l.indice} ficar abaixo de ${pctC(l.minimo)}%)` : " · sem mínimo"}</span>
            {l.acumulado && <span>{l.indice} acumulado: <b>{pctTexto(l.acumulado.pct)}%</b> → {l.minimo && l.acumulado.pct < l.minimo ? <b>vale o mínimo de {pctC(l.minimo)}%</b> : l.acumulado.pct < 0 ? <b>negativo, o aluguel fica igual</b> : <b>vale o {l.indice}</b>}</span>}
            <span>Aluguel atual <b>{brl(l.atual)}</b></span>
            <span>+ {pctTexto(p)}% = <b>{brl(novo - l.atual)}</b></span>
            <span>Novo aluguel <b className="texto-ok">{brl(novo)}</b></span>
          </div>
        </div>
        <p className="sutil" style={{ fontSize: 13, margin: "8px 0 0" }}>O novo valor entra no boleto, no recibo e em todas as telas (condomínio e IPTU continuam somados à parte).</p>
        {erro && <div className="aviso erro">{erro}</div>}
        <div className="janela-acoes">
          <button type="button" className="botao secundario pequeno" onClick={fechar} disabled={pendente}>Cancelar</button>
          <button className="botao pequeno" disabled={pendente}>{pendente ? "Aplicando…" : "Aplicar reajuste"}</button>
        </div>
      </form>
    </Janela>
  );
}

/* ---------- dados do contrato ---------- */
export function BotaoDados({ l }: { l: LinhaReajuste }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" className="link-discreto" title="Editar data base, índice e cláusula" onClick={() => setAberto(true)}>✎</button>
      {aberto && <FormDados l={l} fechar={() => setAberto(false)} />}
    </>
  );
}

function FormDados({ l, fechar }: { l: LinhaReajuste; fechar: () => void }) {
  const router = useRouter();
  const [base, setBase] = useState(l.base ?? l.inicio);
  const [indice, setIndice] = useState(l.indice);
  const [obs, setObs] = useState(l.obs ?? "");
  const [minimo, setMinimo] = useState(l.minimo ? pctTexto(l.minimo) : "");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await salvarDadosReajuste(l.contratoId, { base: base === l.inicio ? null : base, indice, obs, minimo: minimo ? paraNumero(minimo) : null });
      if ("erro" in r) return setErro(r.erro);
      fechar();
      router.refresh();
    });
  }

  return (
    <Janela titulo={`Dados do reajuste · ${l.inquilino}`} rotulo="Reajustes" sub={l.galpao} fechar={fechar} travada={pendente}>
      <form onSubmit={salvar}>
        <div className="grade-form">
          <div className="campo">
            <label htmlFor="rd-base">Último reajuste (ou início)</label>
            <input id="rd-base" type="date" value={base} onChange={(e) => setBase(e.target.value)} required />
            <span className="sutil dica">O próximo é 12 meses depois desta data.</span>
          </div>
          <div className="campo">
            <label htmlFor="rd-ind">Índice</label>
            <select id="rd-ind" value={indice} onChange={(e) => setIndice(e.target.value)}>
              <option>IGP-M</option>
              <option>IPCA</option>
              <option>Outro</option>
            </select>
          </div>
          <div className="campo">
            <label htmlFor="rd-min">Mínimo (%)</label>
            <input id="rd-min" inputMode="decimal" value={minimo} onChange={(e) => setMinimo(e.target.value.replace(/[^\d,.]/g, ""))} placeholder="sem mínimo" />
            <span className="sutil dica">Se o índice vier menor, vale este.</span>
          </div>
          <div className="campo g2">
            <label htmlFor="rd-obs">O que o contrato diz (opcional)</label>
            <input id="rd-obs" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: cláusula 5ª, anual pelo IGP-M; na falta, IPCA" />
          </div>
        </div>
        {erro && <div className="aviso erro">{erro}</div>}
        <div className="janela-acoes">
          <button type="button" className="botao secundario pequeno" onClick={fechar} disabled={pendente}>Cancelar</button>
          <button className="botao pequeno" disabled={pendente}>{pendente ? "Salvando…" : "Salvar"}</button>
        </div>
      </form>
    </Janela>
  );
}

/* ---------- histórico ---------- */
export function DesfazerReajuste({ id }: { id: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <button
      type="button"
      className="link-discreto"
      title={erro ?? "Desfazer este reajuste"}
      disabled={pendente}
      onClick={() =>
        iniciar(async () => {
          const r = await desfazerReajuste(id);
          if ("erro" in r) setErro(r.erro);
          else router.refresh();
        })
      }
    >
      {pendente ? "…" : erro ? "!" : "desfazer"}
    </button>
  );
}

function mesAno(m: string) {
  const [a, mm] = m.split("-");
  return `${["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][Number(mm) - 1]}/${a.slice(2)}`;
}
