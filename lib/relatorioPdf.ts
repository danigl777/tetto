import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { DadosMes } from "@/lib/relatorio";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dBR = (s: string | null) => (s ? s.slice(0, 10).split("-").reverse().join("/") : "—");
const t = (s: string) => s.replace(/[^\x20-\x7E -ÿ]/g, "-");

/** Relatório mensal em PDF (A4), com várias páginas se precisar. */
export async function gerarRelatorioPDF(d: DadosMes, o: { empresa: string; documento?: string | null; obs?: string | null; aprovadoEm?: string | null }) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Relatório ${d.nomeMes}`);
  const reg = await pdf.embedFont(StandardFonts.Helvetica);
  const neg = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ser = await pdf.embedFont(StandardFonts.TimesRoman);
  const preto = rgb(0.07, 0.07, 0.07), cinza = rgb(0.4, 0.4, 0.4), ouro = rgb(0.72, 0.57, 0.23), linha = rgb(0.86, 0.86, 0.86);
  const L = 595.28, A = 841.89, M = 48, W = L - M * 2;
  let pg: PDFPage = pdf.addPage([L, A]);
  let y = A - 56;

  const nova = () => {
    pg = pdf.addPage([L, A]);
    y = A - 56;
  };
  const precisa = (h: number) => {
    if (y - h < 60) nova();
  };
  const texto = (s: string, x: number, o2: { f?: PDFFont; tam?: number; cor?: ReturnType<typeof rgb>; dir?: number } = {}) => {
    const f = o2.f ?? reg, tam = o2.tam ?? 10;
    let v = t(s);
    const max = o2.dir ?? W;
    while (v.length > 3 && f.widthOfTextAtSize(v, tam) > max) v = v.slice(0, -2);
    pg.drawText(v, { x, y, size: tam, font: f, color: o2.cor ?? preto });
  };
  const direita = (s: string, xDir: number, o2: { f?: PDFFont; tam?: number; cor?: ReturnType<typeof rgb> } = {}) => {
    const f = o2.f ?? reg, tam = o2.tam ?? 10;
    pg.drawText(t(s), { x: xDir - f.widthOfTextAtSize(t(s), tam), y, size: tam, font: f, color: o2.cor ?? preto });
  };
  const traco = () => pg.drawLine({ start: { x: M, y: y + 12 }, end: { x: L - M, y: y + 12 }, thickness: 0.6, color: linha });

  // cabeçalho
  pg.drawText("tetto", { x: M, y, size: 24, font: ser, color: preto });
  pg.drawText(".", { x: M + ser.widthOfTextAtSize("tetto", 24), y, size: 24, font: ser, color: ouro });
  direita(o.aprovadoEm ? "APROVADO" : "RASCUNHO", L - M, { f: neg, tam: 10, cor: o.aprovadoEm ? rgb(0.18, 0.42, 0.24) : ouro });
  y -= 30;
  texto(`Relatório mensal · ${d.nomeMes}`, M, { f: neg, tam: 16 });
  y -= 18;
  texto(`${o.empresa}${o.documento ? ` · ${o.documento}` : ""}`, M, { tam: 10, cor: cinza });
  y -= 26;

  // resumo
  const resumo: [string, number, boolean?][] = [
    ["Entradas (aluguéis recebidos)", d.totais.entradas],
    ["Saídas (contas pagas)", -d.totais.saidas],
    ["PIS/COFINS a recolher (3,65%)", -d.totais.imposto],
    ["Resultado do mês", d.totais.resultado, true],
  ];
  pg.drawRectangle({ x: M, y: y - 4 * 18 - 2, width: W, height: 4 * 18 + 16, color: rgb(0.97, 0.96, 0.93) });
  y -= 4;
  for (const [rot, v, forte] of resumo) {
    texto(rot, M + 12, { f: forte ? neg : reg, tam: 11 });
    direita(brl(v), L - M - 12, { f: forte ? neg : reg, tam: 11 });
    y -= 18;
  }
  y -= 18;

  function tabela(titulo: string, cab: string[], cols: number[], linhas: string[][], total?: [string, string]) {
    precisa(60);
    texto(titulo, M, { f: neg, tam: 12 });
    y -= 18;
    const xs = cols.reduce<number[]>((acc, w, i) => [...acc, i === 0 ? M : acc[i - 1] + cols[i - 1]], []);
    const cabecalho = () => {
      cab.forEach((c, i) => (i === cab.length - 1 ? direita(c, L - M, { f: neg, tam: 9, cor: cinza }) : texto(c, xs[i], { f: neg, tam: 9, cor: cinza, dir: cols[i] - 6 })));
      y -= 16;
    };
    cabecalho();
    if (linhas.length === 0) {
      texto("Nada neste mês.", M, { tam: 10, cor: cinza });
      y -= 16;
    }
    for (const l of linhas) {
      if (y < 70) {
        nova();
        cabecalho();
      }
      traco();
      l.forEach((c, i) => (i === l.length - 1 ? direita(c, L - M) : texto(c, xs[i], { dir: cols[i] - 6 })));
      y -= 16;
    }
    if (total) {
      traco();
      texto(total[0], M, { f: neg });
      direita(total[1], L - M, { f: neg });
      y -= 16;
    }
    y -= 14;
  }

  tabela(
    "Entradas · aluguéis recebidos",
    ["Inquilino", "Aluguel de", "Pago em", "Recibo", "Valor"],
    [180, 120, 75, 70, W - 445],
    d.entradas.map((e) => [e.inquilino, e.referencia, dBR(e.pagamento), e.recibo ?? "", brl(e.valor)]),
    ["Total recebido", brl(d.totais.entradas)],
  );
  tabela(
    "Saídas · contas pagas",
    ["Conta", "Categoria", "Vencimento", "Pago em", "Valor"],
    [180, 100, 80, 80, W - 440],
    d.saidas.map((s) => [s.descricao, s.categoria ?? "", dBR(s.vencimento), dBR(s.pagamento), brl(s.valor)]),
    ["Total pago", brl(d.totais.saidas)],
  );
  tabela(
    "Impostos · guia de PIS/COFINS",
    ["Base", "Alíquota", "", "", "Valor"],
    [180, 120, 75, 70, W - 445],
    [
      [`Receita de locação ${brl(d.totais.entradas)}`, "PIS 0,65%", "", "", brl(d.totais.pis)],
      [`Receita de locação ${brl(d.totais.entradas)}`, "COFINS 3%", "", "", brl(d.totais.cofins)],
    ],
    [`Total da guia (vence ${dBR(d.vencimentoGuia)})`, brl(d.totais.imposto)],
  );
  tabela(
    "Em aberto no mês",
    ["Descrição", "Tipo", "Vencimento", "", "Valor"],
    [180, 120, 75, 70, W - 445],
    d.pendentes.map((p) => [p.descricao, p.tipo === "receber" ? "A receber" : "A pagar", dBR(p.vencimento), "", brl(p.valor)]),
  );

  precisa(80);
  texto("Conferência", M, { f: neg, tam: 12 });
  y -= 16;
  const obs = (o.obs ?? "").trim() || "Sem anotações.";
  for (const par of obs.split("\n")) {
    let atual = "";
    for (const p of par.split(" ")) {
      const teste = atual ? `${atual} ${p}` : p;
      if (reg.widthOfTextAtSize(t(teste), 10) > W && atual) {
        precisa(16);
        texto(atual, M);
        y -= 14;
        atual = p;
      } else atual = teste;
    }
    precisa(16);
    texto(atual, M);
    y -= 14;
  }
  y -= 8;
  texto(
    o.aprovadoEm
      ? `Conferido e aprovado em ${new Date(o.aprovadoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}.`
      : "Rascunho: ainda não conferido com a conta da empresa.",
    M,
    { tam: 9, cor: cinza },
  );

  return pdf.save();
}
