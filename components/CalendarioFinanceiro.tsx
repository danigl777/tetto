"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { moverConta } from "@/app/actions/contas";
import { brl, dataBR, diasNoMes, iso } from "@/lib/formatar";
import { NOME_SITUACAO, NOME_TIPO, type Item } from "@/lib/itens";

const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const contaId = (i: Item) => (i.id.startsWith("c:") ? i.id.slice(2) : null);
const rotulo = (i: Item) => (i.descricao === "Aluguel" ? i.pessoa : i.descricao);

export default function CalendarioFinanceiro({ itens, ano, mes, hoje, mesTxt }: { itens: Item[]; ano: number; mes: number; hoje: string; mesTxt: string }) {
  const router = useRouter();
  const total = diasNoMes(ano, mes);
  const inicio = new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay();
  const padrao = hoje.startsWith(mesTxt) ? hoje : (itens[0]?.vencimento ?? iso(ano, mes, 1));
  const [dia, setDia] = useState(padrao);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [mudando, setMudando] = useState<string | null>(null); // conta com o seletor de data aberto
  const [novaData, setNovaData] = useState("");
  const [aviso, setAviso] = useState<{ ok: boolean; txt: string } | null>(null);
  const [pendente, iniciar] = useTransition();

  const porDia = new Map<string, Item[]>();
  for (const i of itens) porDia.set(i.vencimento, [...(porDia.get(i.vencimento) ?? []), i]);
  const doDia = porDia.get(dia) ?? [];

  const celulas: (number | null)[] = [...Array(inicio).fill(null), ...Array.from({ length: total }, (_, k) => k + 1)];
  while (celulas.length % 7) celulas.push(null);

  function mover(item: Item, novaData: string) {
    const id = contaId(item);
    if (!id || !novaData || novaData === item.vencimento) return;
    setAviso(null);
    iniciar(async () => {
      const r = await moverConta(id, mesTxt, novaData);
      if ("erro" in r && r.erro) {
        setAviso({ ok: false, txt: r.erro });
        return;
      }
      setAviso({
        ok: true,
        txt: `${item.descricao} agora vence em ${dataBR(novaData)}${item.repete ? ", e os próximos meses também passam para o dia " + Number(novaData.slice(8)) : ""}.`,
      });
      setMudando(null);
      if (novaData.startsWith(mesTxt)) setDia(novaData);
      router.refresh();
    });
  }

  const arrastavel = (i: Item) => !!contaId(i) && i.situacao !== "pago";

  return (
    <div className={`vidro aluguel cal-painel${pendente ? " ocupado" : ""}`}>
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
              <div
                role="button"
                tabIndex={0}
                key={k}
                className={`cal-dia${data === dia ? " escolhido" : ""}${data === hoje ? " hoje" : ""}${sobre === data ? " alvo" : ""}`}
                onClick={() => setDia(data)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setDia(data)}
                onDragOver={(e) => {
                  if (!arrastando) return;
                  e.preventDefault();
                  setSobre(data);
                }}
                onDragLeave={() => setSobre((s) => (s === data ? null : s))}
                onDrop={(e) => {
                  e.preventDefault();
                  setSobre(null);
                  const item = itens.find((i) => i.id === e.dataTransfer.getData("text/plain"));
                  setArrastando(null);
                  if (item) mover(item, data);
                }}
              >
                <span className="cal-num">{n}</span>
                <span className="cal-itens">
                  {lista.slice(0, 3).map((i) => (
                    <span
                      key={i.id}
                      draggable={arrastavel(i)}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", i.id);
                        e.dataTransfer.effectAllowed = "move";
                        setArrastando(i.id);
                      }}
                      onDragEnd={() => {
                        setArrastando(null);
                        setSobre(null);
                      }}
                      title={arrastavel(i) ? "Arraste para outro dia" : undefined}
                      className={`cal-item ${i.tipo}${i.situacao === "pago" ? " pago" : ""}${i.situacao === "atrasado" ? " atrasado" : ""}${arrastavel(i) ? " arrastavel" : ""}`}
                    >
                      {rotulo(i)}
                    </span>
                  ))}
                  {lista.length > 3 && <span className="cal-mais">+{lista.length - 3}</span>}
                </span>
              </div>
            );
          })}
        </div>
        <div className="cal-legenda">
          <span><span className="bolinha receber" /> A receber</span>
          <span><span className="bolinha pagar" /> A pagar</span>
          <span className="dica-arrastar">Arraste uma conta para outro dia para mudar o vencimento</span>
        </div>
      </div>
      <div className="cal-detalhe">
        <b>{dataBR(dia)}</b>
        {aviso && <div className={`aviso ${aviso.ok ? "ok" : "erro"} aviso-fino`} style={{ marginTop: 8 }}>{aviso.txt}</div>}
        {doDia.length === 0 ? (
          <p className="sutil" style={{ margin: "6px 0 0" }}>Nada vence neste dia.</p>
        ) : (
          doDia.map((i) => (
            <div key={i.id} className="linha-dado">
              <span><span className={`bolinha ${i.tipo}`} /> {i.descricao === "Aluguel" ? `Aluguel · ${i.pessoa}` : i.descricao} <span className="sutil">· {NOME_TIPO[i.tipo]}</span></span>
              <span><b>{brl(i.valor)}</b> <span className="sutil">· {NOME_SITUACAO[i.situacao]}</span></span>
              {arrastavel(i) &&
                (mudando === i.id ? (
                  <span className="mudar-dia">
                    <input
                      type="date"
                      value={novaData}
                      min={i.repete ? iso(ano, mes, 1) : undefined}
                      max={i.repete ? iso(ano, mes, total) : undefined}
                      onChange={(e) => setNovaData(e.target.value)}
                      disabled={pendente}
                      aria-label="Novo vencimento"
                    />
                    <button type="button" className="botao pequeno" onClick={() => mover(i, novaData)} disabled={pendente || !novaData || novaData === i.vencimento}>Salvar</button>
                    <button type="button" className="link-discreto" onClick={() => setMudando(null)}>cancelar</button>
                  </span>
                ) : (
                  <button type="button" className="link-discreto" onClick={() => {
                    setNovaData(i.vencimento);
                    setMudando(i.id);
                  }}>Mudar dia</button>
                ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
