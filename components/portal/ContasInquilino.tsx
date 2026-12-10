"use client";

import { useState, useTransition } from "react";
import Janela from "@/components/Janela";
import { excluirContaInquilino, marcarContaInquilino, salvarContaInquilino, type ContaInquilino } from "@/app/actions/portal-inquilino";
import { brl, dataBR } from "@/lib/formatar";

export type LinhaContaInq = {
  id: string;
  ref: string; // primeiro dia do mês
  descricao: string;
  categoria: string | null;
  valor: number;
  vencimento: string;
  parcela: string | null;
  mensal: boolean;
  lembrete: boolean;
  pagoEm: string | null;
  valorPago: number | null;
  situacao: "pago" | "atrasado" | "aberto";
  conta: ContaInquilino;
};

const SELO = { pago: ["ok", "Paga"], atrasado: ["atraso", "Atrasada"], aberto: ["aberto", "A pagar"] } as const;
const num = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));

export function NovaContaInquilino({ token, hoje, editar, fechar }: { token: string; hoje: string; editar?: ContaInquilino; fechar?: () => void }) {
  const [aberto, setAberto] = useState(!!editar);
  const [d, setD] = useState({
    descricao: editar?.descricao ?? "",
    categoria: editar?.categoria ?? "",
    valor: editar ? editar.valor.toFixed(2).replace(".", ",") : "",
    vencimento: editar?.vencimento ?? hoje,
    tipo: editar?.parcelas ? "parcelada" : editar?.repeteMensal ? "mensal" : "unica",
    parcelas: String(editar?.parcelas ?? 2),
    fim: editar?.fim ?? "",
    lembrete: editar?.lembrete ?? true,
  });
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const sair = () => { setAberto(false); fechar?.(); };
  const salvar = () =>
    iniciar(async () => {
      setErro(null);
      const r = await salvarContaInquilino(token, {
        id: editar?.id,
        descricao: d.descricao,
        categoria: d.categoria,
        valor: num(d.valor),
        vencimento: d.vencimento,
        repeteMensal: d.tipo !== "unica",
        parcelas: d.tipo === "parcelada" ? Number(d.parcelas) : null,
        fim: d.tipo === "mensal" ? d.fim || null : null,
        lembrete: d.lembrete,
      });
      if ("erro" in r && r.erro) return setErro(r.erro);
      sair();
    });
  if (!aberto) return <button type="button" className="botao pequeno" onClick={() => setAberto(true)}>+ Nova conta</button>;
  return (
    <Janela titulo={editar ? "Editar conta" : "Nova conta"} sub="Contas ligadas à locação (luz, água, IPTU, condomínio…)" fechar={sair} travada={pendente}>
      <div className="campo"><label htmlFor="ci-desc">Nome da conta</label><input id="ci-desc" value={d.descricao} maxLength={120} placeholder="ex.: Conta de luz" onChange={(e) => setD({ ...d, descricao: e.target.value })} /></div>
      <div className="grade-form">
        <div className="campo"><label htmlFor="ci-valor">Valor (R$)</label><input id="ci-valor" inputMode="decimal" value={d.valor} placeholder="0,00" onChange={(e) => setD({ ...d, valor: e.target.value.replace(/[^\d,.]/g, "") })} /></div>
        <div className="campo"><label htmlFor="ci-venc">{d.tipo === "unica" ? "Vencimento" : "Primeiro vencimento"}</label><input id="ci-venc" type="date" value={d.vencimento} onChange={(e) => setD({ ...d, vencimento: e.target.value })} /></div>
      </div>
      <div className="campo">
        <label>Repetição</label>
        <div className="mini-abas ci-tipo">
          {[["unica", "Só uma vez"], ["mensal", "Todo mês"], ["parcelada", "Parcelada"]].map(([v, n]) => (
            <button key={v} type="button" className={d.tipo === v ? "ativo" : ""} onClick={() => setD({ ...d, tipo: v })}>{n}</button>
          ))}
        </div>
      </div>
      {d.tipo === "parcelada" && <div className="campo"><label htmlFor="ci-parc">Número de parcelas</label><input id="ci-parc" inputMode="numeric" value={d.parcelas} onChange={(e) => setD({ ...d, parcelas: e.target.value.replace(/\D/g, "") })} /></div>}
      {d.tipo === "mensal" && <div className="campo"><label htmlFor="ci-fim">Até quando (opcional)</label><input id="ci-fim" type="date" value={d.fim} onChange={(e) => setD({ ...d, fim: e.target.value })} /></div>}
      <label className="ci-lembrete"><input type="checkbox" checked={d.lembrete} onChange={(e) => setD({ ...d, lembrete: e.target.checked })} /> Lembrete por e-mail (1 dia antes e no dia do vencimento)</label>
      {erro && <div className="aviso erro">{erro}</div>}
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 10 }}>
        <button type="button" className="botao secundario" disabled={pendente} onClick={sair}>Cancelar</button>
        <button type="button" className="botao" disabled={pendente} onClick={salvar}>{pendente ? "Salvando…" : "Salvar"}</button>
      </div>
    </Janela>
  );
}

export default function ListaContasInquilino({ token, linhas, hoje }: { token: string; linhas: LinhaContaInq[]; hoje: string }) {
  const [editando, setEditando] = useState<ContaInquilino | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const marcar = (l: LinhaContaInq) =>
    iniciar(async () => {
      setErro(null);
      const r = await marcarContaInquilino(token, l.id, l.ref, l.pagoEm ? null : { em: hoje < l.vencimento ? hoje : hoje, valor: l.valor });
      if ("erro" in r && r.erro) setErro(r.erro);
    });
  const excluir = (l: LinhaContaInq) => {
    if (!window.confirm(`Excluir a conta "${l.descricao}"${l.mensal ? " (todos os meses)" : ""}?`)) return;
    iniciar(async () => {
      const r = await excluirContaInquilino(token, l.id);
      if ("erro" in r && r.erro) setErro(r.erro);
    });
  };
  if (linhas.length === 0) return <p className="sutil" style={{ margin: "6px 0" }}>Nenhuma conta neste mês. Toque em “+ Nova conta” para cadastrar.</p>;
  return (
    <>
      {erro && <div className="aviso erro">{erro}</div>}
      <ul className="ci-lista">
        {linhas.map((l) => (
          <li key={`${l.id}:${l.ref}`} className={l.pagoEm ? "pago" : ""}>
            <label className="ci-check" title={l.pagoEm ? "Desmarcar" : "Marcar como paga"}>
              <input type="checkbox" checked={!!l.pagoEm} disabled={pendente} onChange={() => marcar(l)} />
            </label>
            <div className="ci-info">
              <b className="corta">{l.descricao}{l.parcela ? ` · ${l.parcela}` : ""}</b>
              <span className="sutil">
                {l.pagoEm ? `paga em ${dataBR(l.pagoEm)}` : `vence ${dataBR(l.vencimento)}`}
                {l.mensal && !l.parcela ? " · todo mês" : ""}
                {l.lembrete && !l.pagoEm ? " · 🔔" : ""}
              </span>
            </div>
            <b className="ci-valor">{brl(l.valorPago ?? l.valor)}</b>
            <span className={`selo ${SELO[l.situacao][0]}`}>{SELO[l.situacao][1]}</span>
            <span className="ci-acoes">
              <button type="button" className="link sutil" onClick={() => setEditando(l.conta)}>editar</button>
              <button type="button" className="link sutil" onClick={() => excluir(l)}>excluir</button>
            </span>
          </li>
        ))}
      </ul>
      {editando && <NovaContaInquilino token={token} hoje={hoje} editar={editando} fechar={() => setEditando(null)} />}
    </>
  );
}
