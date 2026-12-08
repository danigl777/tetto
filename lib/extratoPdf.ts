import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { NOME_SIT, type Extrato } from "@/lib/extrato";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dBR = (s: string | null) => (s ? s.slice(0, 10).split("-").reverse().join("/") : "—");
const t = (s: string) => s.replace(/[^\x20-\x7E -ÿ]/g, "-");

/** Extrato de locação do inquilino em PDF (A4 deitado, para caber a tabela). */
export async function gerarExtratoPDF(e: Extrato, locadora: { nome: string; documento?: string | null; telefone?: string | null }) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Extrato de locação - ${e.inquilino}`);
  const reg = await pdf.embedFont(StandardFonts.Helvetica);
  const neg = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ser = await pdf.embedFont(StandardFonts.TimesRoman);
  const preto = rgb(0.07, 0.07, 0.07), cinza = rgb(0.4, 0.4, 0.4), ouro = rgb(0.72, 0.57, 0.23), vermelho = rgb(0.6, 0.17, 0.17), linha = rgb(0.86, 0.86, 0.86);
  const L = 841.89, A = 595.28, M = 40;
  let pg = pdf.addPage([L, A]);
  let y = A - 48;
  const tx = (s: string, x: number, o: { f?: typeof reg; tam?: number; cor?: typeof preto } = {}) => pg.drawText(t(s), { x, y, size: o.tam ?? 9.5, font: o.f ?? reg, color: o.cor ?? preto });
  const dir = (s: string, x: number, o: { f?: typeof reg; tam?: number; cor?: typeof preto } = {}) => {
    const f = o.f ?? reg, tam = o.tam ?? 9.5;
    pg.drawText(t(s), { x: x - f.widthOfTextAtSize(t(s), tam), y, size: tam, font: f, color: o.cor ?? preto });
  };

  pg.drawText("tetto", { x: M, y, size: 22, font: ser, color: preto });
  pg.drawText(".", { x: M + ser.widthOfTextAtSize("tetto", 22), y, size: 22, font: ser, color: ouro });
  dir(`${locadora.nome}${locadora.documento ? ` · ${locadora.documento}` : ""}`, L - M, { tam: 9, cor: cinza });
  y -= 28;
  tx(`Extrato de locação · ${e.inquilino}`, M, { f: neg, tam: 15 });
  y -= 16;
  tx(`${e.imovel}${e.documento ? ` · ${e.documento}` : ""} · Período: ${e.periodo}`, M, { tam: 9.5, cor: cinza });
  y -= 24;

  // colunas: referência, vencimento, valor, pago em, valor pago, dias, encargos, situação
  const cols = [M, M + 150, M + 230, M + 330, M + 410, M + 510, M + 560, M + 660];
  const cab = ["Aluguel de", "Vencimento", "Valor", "Pago em", "Valor pago", "Atraso", "Multa/juros", "Situação"];
  const cabecalho = () => {
    cab.forEach((c, i) => ([2, 4, 6].includes(i) ? dir(c, cols[i] + 80, { f: neg, tam: 8.5, cor: cinza }) : tx(c, cols[i], { f: neg, tam: 8.5, cor: cinza })));
    y -= 14;
  };
  cabecalho();
  for (const l of e.linhas) {
    if (y < 110) {
      pg = pdf.addPage([L, A]);
      y = A - 48;
      cabecalho();
    }
    pg.drawLine({ start: { x: M, y: y + 10 }, end: { x: L - M, y: y + 10 }, thickness: 0.5, color: linha });
    const cor = l.situacao === "atrasado" ? vermelho : preto;
    tx(l.referencia, cols[0]);
    tx(dBR(l.vencimento), cols[1]);
    dir(brl(l.valor), cols[2] + 80);
    tx(dBR(l.pagoEm), cols[3]);
    dir(l.valorPago != null ? brl(l.valorPago) : "—", cols[4] + 80);
    tx(l.dias > 0 ? `${l.dias} d` : "—", cols[5], { cor });
    dir(l.encargos > 0 ? brl(l.encargos) : "—", cols[6] + 80, { cor });
    tx(NOME_SIT[l.situacao] + (l.situacao === "atrasado" ? " (até hoje)" : ""), cols[7], { cor, f: l.situacao === "atrasado" ? neg : reg });
    y -= 15;
  }
  if (e.linhas.length === 0) {
    tx("Nenhum aluguel no período.", M, { cor: cinza });
    y -= 15;
  }

  y -= 14;
  const tot: [string, string, boolean?][] = [
    ["Total devido no período", brl(e.totais.devido)],
    ["Total pago", brl(e.totais.pago)],
    ["Multa e juros pagos", brl(e.totais.encargosPagos)],
    [`Em aberto (${e.totais.atrasados} ${e.totais.atrasados === 1 ? "aluguel" : "aluguéis"})`, brl(e.totais.emAberto)],
    ["Em aberto, atualizado com multa e juros até hoje", brl(e.totais.emAbertoAtualizado), true],
  ];
  pg.drawRectangle({ x: L - M - 330, y: y - tot.length * 15 + 6, width: 330, height: tot.length * 15 + 10, color: rgb(0.97, 0.96, 0.93) });
  for (const [r, v, forte] of tot) {
    tx(r, L - M - 320, { f: forte ? neg : reg });
    dir(v, L - M - 10, { f: forte ? neg : reg, cor: forte && e.totais.emAbertoAtualizado > 0 ? vermelho : preto });
    y -= 15;
  }
  y -= 12;
  tx(
    `Multa de ${e.multaPct ?? 0}% e juros de ${e.jurosPct ?? 0}% ao mês, conforme contrato. Valores atualizados até ${new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}.`,
    M,
    { tam: 8.5, cor: cinza },
  );
  y -= 12;
  if (locadora.telefone) tx(`Dúvidas: ${locadora.telefone}`, M, { tam: 8.5, cor: cinza });

  return pdf.save();
}
