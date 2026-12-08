"use client";

import { useState } from "react";
import { brl, diasNoMes, iso } from "@/lib/formatar";
import { NOME_SITUACAO, NOME_TIPO, type Item } from "@/lib/itens";

const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export default function CalendarioFinanceiro({ itens, ano, mes, hoje }: { itens: Item[]; ano: number; mes: number; hoje: string }) {
  const total = diasNoMes(ano, mes);
  const inicio = new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay();
  const padrao = hoje.startsWith(iso(ano, mes, 1).slice(0, 7)) ? hoje : (itens[0]?.vencimento ?? iso(ano, mes, 1));
  const [dia, setDia] = useState(padrao);
  const porDia = new Map<string, Item[]>();
  for (const i of itens) porDia.set(i.vencimento, [...(porDia.get(i.vencimento) ?? []), i]);
  const doDia = porDia.get(dia) ?? [];

  const celulas: (number | null)[] = [...Array(inicio).fill(null), ...Array.from({ length: total }, (_, k) => k + 1)];
  while (celulas.length % 7) celulas.push(null);

  return (
    <div className="vidro aluguel cal-painel">
      <div className="cal-esq">
      <div className="calendario" style={{ gridTemplateRows: `auto repeat(${celulas.length / 7}, minmax(0, 1fr))` }}>
        {SEMANA.map((s) => (
          <div key={s} className="cal-semana">{s}</div>
        ))}
        {celulas.map((n, k) => {
          if (!n) return <div key={k} className="cal-vazio" />;
          const data = iso(ano, mes, n);
          const lista = porDia.get(data) ?? [];
          return (
            <button
              type="button"
              key={k}
              className={`cal-dia${data === dia ? " escolhido" : ""}${data === hoje ? " hoje" : ""}`}
              onClick={() => setDia(data)}
            >
              <span className="cal-num">{n}</span>
              <span className="cal-itens">
                {lista.slice(0, 3).map((i) => (
                  <span key={i.id} className={`cal-item ${i.tipo}${i.situacao === "pago" ? " pago" : ""}${i.situacao === "atrasado" ? " atrasado" : ""}`}>
                    {i.descricao === "Aluguel" ? i.pessoa : i.descricao}
                  </span>
                ))}
                {lista.length > 3 && <span className="cal-mais">+{lista.length - 3}</span>}
              </span>
            </button>
          );
        })}
      </div>
      <div className="cal-legenda">
        <span><span className="bolinha receber" /> A receber</span>
        <span><span className="bolinha pagar" /> A pagar</span>
        <span><span className="bolinha inquilino" /> Do inquilino</span>
      </div>
      </div>
      <div className="cal-detalhe">
        <b>{dia.split("-").reverse().join("/")}</b>
        {doDia.length === 0 ? (
          <p className="sutil" style={{ margin: "6px 0 0" }}>Nada vence neste dia.</p>
        ) : (
          doDia.map((i) => (
            <div key={i.id} className="linha-dado">
              <span><span className={`bolinha ${i.tipo}`} /> {i.descricao === "Aluguel" ? `Aluguel · ${i.pessoa}` : i.descricao} <span className="sutil">· {NOME_TIPO[i.tipo]}</span></span>
              <span><b>{brl(i.valor)}</b> <span className="sutil">· {NOME_SITUACAO[i.situacao]}</span></span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
