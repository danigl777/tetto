import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { reaisPorExtenso } from "@/lib/extenso";

export type DadosRecibo = {
  numero: string;
  locadora: { nome: string; documento?: string | null; telefone?: string | null; email?: string | null };
  inquilino: { nome: string; documento?: string | null };
  imovel: string;
  referencia: string; // ex.: Dezembro de 2026
  vencimento: string; // dd/mm/aaaa
  pagamento: string; // dd/mm/aaaa
  valorAluguel: number;
  encargos?: { descricao: string; valor: number }[]; // IPTU, condomínio… reembolsados junto
  valorPago: number;
  assinatura: { nome: string; em: string; codigo: string };
};

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Recibo de aluguel em PDF (A4), gerado no servidor sem serviço pago. */
export async function gerarReciboPDF(d: DadosRecibo) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Recibo ${d.numero}`);
  const pg = pdf.addPage([595.28, 841.89]);
  const reg = await pdf.embedFont(StandardFonts.Helvetica);
  const neg = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ser = await pdf.embedFont(StandardFonts.TimesRoman);
  const preto = rgb(0.07, 0.07, 0.07), cinza = rgb(0.38, 0.38, 0.38), ouro = rgb(0.72, 0.57, 0.23);
  const M = 56, W = 595.28 - M * 2;
  let y = 841.89 - 64;

  // limpa caracteres fora do conjunto da fonte padrão
  const t = (s: string) => s.replace(/[^\x20-\x7E -ÿ]/g, "-");

  function quebra(texto: string, fonte = reg, tam = 11.5) {
    const linhas: string[] = [];
    for (const par of t(texto).split("\n")) {
      let atual = "";
      for (const p of par.split(" ")) {
        const teste = atual ? `${atual} ${p}` : p;
        if (fonte.widthOfTextAtSize(teste, tam) > W && atual) {
          linhas.push(atual);
          atual = p;
        } else atual = teste;
      }
      linhas.push(atual);
    }
    return linhas;
  }
  function escreve(texto: string, o: { fonte?: typeof reg; tam?: number; cor?: typeof preto; gap?: number } = {}) {
    const fonte = o.fonte ?? reg, tam = o.tam ?? 11.5;
    for (const l of quebra(texto, fonte, tam)) {
      pg.drawText(l, { x: M, y, size: tam, font: fonte, color: o.cor ?? preto });
      y -= tam * 1.5;
    }
    y -= o.gap ?? 0;
  }

  // cabeçalho
  pg.drawText("tetto", { x: M, y, size: 26, font: ser, color: preto });
  pg.drawCircle({ x: M + ser.widthOfTextAtSize("tetto", 26) + 4, y: y + 2.5, size: 2.6, color: ouro });
  const num = `Recibo nº ${d.numero}`;
  pg.drawText(num, { x: M + W - neg.widthOfTextAtSize(num, 12), y: y + 6, size: 12, font: neg, color: preto });
  y -= 22;
  pg.drawLine({ start: { x: M, y }, end: { x: M + W, y }, thickness: 0.8, color: ouro });
  y -= 34;

  escreve("RECIBO DE ALUGUEL", { fonte: neg, tam: 16, gap: 6 });
  pg.drawText(t(brl(d.valorPago)), { x: M, y, size: 22, font: neg, color: preto });
  y -= 36;

  const docInq = d.inquilino.documento ? `, inscrito(a) sob nº ${d.inquilino.documento}` : "";
  escreve(
    `Recebi de ${d.inquilino.nome}${docInq}, a importância de ${brl(d.valorPago)} (${reaisPorExtenso(d.valorPago)}), referente ao aluguel${d.encargos?.length ? ` e encargos (${d.encargos.map((e) => e.descricao).join(", ")})` : ""} de ${d.referencia} do imóvel situado em ${d.imovel}.`,
    { gap: 14 },
  );

  const linhas: [string, string][] = [
    ["Referência", d.referencia],
    ["Vencimento", d.vencimento],
    ["Data do pagamento", d.pagamento],
    ["Valor do aluguel", brl(d.valorAluguel)],
  ];
  for (const e of d.encargos ?? []) linhas.push([e.descricao, brl(e.valor)]);
  const devido = d.valorAluguel + (d.encargos ?? []).reduce((t, e) => t + e.valor, 0);
  if (Math.abs(d.valorPago - devido) >= 0.01) {
    linhas.push([d.valorPago > devido ? "Multa e juros" : "Diferença", brl(d.valorPago - devido)]);
  }
  linhas.push(["Valor pago", brl(d.valorPago)]);
  for (const [k, v] of linhas) {
    pg.drawText(t(k), { x: M, y, size: 11, font: reg, color: cinza });
    pg.drawText(t(v), { x: M + W - reg.widthOfTextAtSize(t(v), 11), y, size: 11, font: k === "Valor pago" ? neg : reg, color: preto });
    y -= 8;
    pg.drawLine({ start: { x: M, y }, end: { x: M + W, y }, thickness: 0.4, color: rgb(0.85, 0.85, 0.85) });
    y -= 16;
  }
  y -= 10;
  escreve("Para clareza, firmo o presente recibo, dando plena e geral quitação do valor acima.", { gap: 30 });

  // assinatura
  pg.drawLine({ start: { x: M, y }, end: { x: M + 260, y }, thickness: 0.8, color: preto });
  y -= 16;
  escreve(d.locadora.nome, { fonte: neg, tam: 11.5 });
  if (d.locadora.documento) escreve(`CPF/CNPJ ${d.locadora.documento}`, { tam: 10.5, cor: cinza });
  const contato = [d.locadora.telefone, d.locadora.email].filter(Boolean).join(" · ");
  if (contato) escreve(contato, { tam: 10.5, cor: cinza });
  y -= 16;

  // carimbo da assinatura eletrônica
  const h = 74;
  pg.drawRectangle({ x: M, y: y - h + 14, width: W, height: h, borderColor: ouro, borderWidth: 1, color: rgb(0.99, 0.97, 0.92) });
  y -= 4;
  pg.drawText("ASSINATURA ELETRÔNICA SIMPLES", { x: M + 14, y, size: 9.5, font: neg, color: ouro });
  y -= 17;
  pg.drawText(t(`Assinado por ${d.assinatura.nome} em ${d.assinatura.em}`), { x: M + 14, y, size: 10.5, font: reg, color: preto });
  y -= 16;
  pg.drawText(t(`Código de verificação: ${d.assinatura.codigo}`), { x: M + 14, y, size: 10.5, font: neg, color: preto });

  pg.drawText("Gerado pelo app tetto.", { x: M, y: 40, size: 8.5, font: reg, color: cinza });
  return pdf.save();
}
