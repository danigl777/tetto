"use client";

import { brl, dataBR } from "@/lib/formatar";
import { NOME_SITUACAO, NOME_TIPO, type Item } from "@/lib/itens";

const SELO = { pago: "ok", atrasado: "atraso", aberto: "aberto", enviado: "aberto" } as const;

export default function PlanilhaFinanceiro({ itens, nomeArquivo }: { itens: Item[]; nomeArquivo: string }) {
  const total = itens.reduce((s, i) => s + (i.tipo === "pagar" ? -i.valor : i.valor), 0);
  const realizado = itens.reduce((s, i) => s + (i.valorPago == null ? 0 : i.tipo === "pagar" ? -i.valorPago : i.valorPago), 0);

  function baixar() {
    const num = (v: number | null) => (v == null ? "" : v.toFixed(2).replace(".", ","));
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const linhas = [
      ["Tipo", "Descrição", "Quem", "Detalhe", "Vencimento", "Valor", "Valor pago", "Data do pagamento", "Situação"],
      ...itens.map((i) => [NOME_TIPO[i.tipo], i.descricao, i.pessoa, i.detalhe ?? "", dataBR(i.vencimento), num(i.valor), num(i.valorPago), i.pagoEm ? dataBR(i.pagoEm) : "", NOME_SITUACAO[i.situacao]]),
    ];
    // ponto e vírgula e BOM: abre certinho no Excel em português
    const csv = "﻿" + linhas.map((l) => l.map((c) => esc(String(c))).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${nomeArquivo}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (itens.length === 0) return <div className="vidro aluguel"><p className="sutil" style={{ margin: 0 }}>Nada neste mês com este filtro.</p></div>;

  return (
    <div className="vidro aluguel planilha-painel">
      <div className="planilha-topo">
        <span className="sutil">{itens.length} {itens.length === 1 ? "lançamento" : "lançamentos"}</span>
        <button type="button" className="botao secundario pequeno" onClick={baixar}>Baixar planilha (Excel)</button>
      </div>
      <div className="planilha-rolagem">
        <table className="tabela planilha planilha-fin">
          <thead>
            <tr>
              <th>Vence</th><th>Tipo</th><th>Descrição</th><th>Quem</th><th className="num">Valor</th><th className="num">Valor pago</th><th>Pago em</th><th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((i) => (
              <tr key={i.id}>
                <td>{dataBR(i.vencimento).slice(0, 5)}</td>
                <td><span className={`bolinha ${i.tipo}`} /> {NOME_TIPO[i.tipo]}</td>
                <td>{i.descricao}{i.detalhe ? <span className="sutil"> · {i.detalhe}</span> : null}</td>
                <td>{i.pessoa}</td>
                <td className="num">{i.tipo === "pagar" ? "−" : ""}{brl(i.valor)}</td>
                <td className="num">{i.valorPago != null ? (i.tipo === "pagar" ? "−" : "") + brl(i.valorPago) : "—"}</td>
                <td>{i.pagoEm ? dataBR(i.pagoEm) : "—"}</td>
                <td><span className={`selo ${SELO[i.situacao]}`}>{NOME_SITUACAO[i.situacao]}</span></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={4}><b>Saldo previsto</b></td>
              <td className="num"><b>{brl(total)}</b></td>
              <td className="num"><b>{brl(realizado)}</b></td>
              <td colSpan={2} className="sutil">saldo realizado</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
