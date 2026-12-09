import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { SignPdf } from "@signpdf/signpdf";
import { P12Signer } from "@signpdf/signer-p12";
import { pdflibAddPlaceholder } from "@signpdf/placeholder-pdf-lib";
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
  encargos?: { descricao: string; valor: number; reajuste?: boolean }[]; // reajuste aplicado, IPTU, condomínio… cobrados junto
  valorPago: number;
  assinatura: { nome: string; em: string; codigo: string };
  /** certificado A1: o PDF sai assinado digitalmente (ICP-Brasil) */
  certificado?: { p12: Buffer; senha: string; titular: string; documento?: string | null };
  /** será assinado fora do app (Adobe, com o certificado instalado no computador) */
  assinaturaExterna?: boolean;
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

  // limpa caracteres fora do conjunto da fonte padrão
  const t = (s: string) => s.replace(/[^\x20-\x7E\xA0-\xFF]/g, "-");
  const TAM = 11.5, LH = TAM * 1.55;

  function quebra(texto: string, fonte = reg, tam = TAM, largura = W) {
    const linhas: string[] = [];
    for (const par of t(texto).split("\n")) {
      let atual = "";
      for (const p of par.split(" ")) {
        const teste = atual ? `${atual} ${p}` : p;
        if (fonte.widthOfTextAtSize(teste, tam) > largura && atual) {
          linhas.push(atual);
          atual = p;
        } else atual = teste;
      }
      linhas.push(atual);
    }
    return linhas;
  }
  const centro = (s: string, yy: number, fonte = reg, tam = TAM, cor = preto) =>
    pg.drawText(t(s), { x: M + (W - fonte.widthOfTextAtSize(t(s), tam)) / 2, y: yy, size: tam, font: fonte, color: cor });

  // ---- conteúdo
  const docInq = d.inquilino.documento ? `, inscrito(a) sob nº ${d.inquilino.documento}` : "";
  const texto = `Recebi de ${d.inquilino.nome}${docInq}, a importância de ${brl(d.valorPago)} (${reaisPorExtenso(d.valorPago)}), referente ao aluguel${d.encargos?.some((e) => e.reajuste) ? " reajustado" : ""}${d.encargos?.some((e) => !e.reajuste) ? ` e encargos (${d.encargos.filter((e) => !e.reajuste).map((e) => e.descricao).join(", ")})` : ""} de ${d.referencia} do imóvel situado em ${d.imovel}.`;
  const paragrafo = quebra(texto);
  const linhas: [string, string][] = [
    ["Referência", d.referencia],
    ["Vencimento", d.vencimento],
    ["Data do pagamento", d.pagamento],
    ["Valor do aluguel", brl(d.valorAluguel)],
  ];
  for (const e of d.encargos ?? []) linhas.push([e.descricao, brl(e.valor)]);
  const devido = d.valorAluguel + (d.encargos ?? []).reduce((a, e) => a + e.valor, 0);
  if (Math.abs(d.valorPago - devido) >= 0.01) linhas.push([d.valorPago > devido ? "Multa e juros" : "Diferença", brl(d.valorPago - devido)]);
  linhas.push(["Valor pago", brl(d.valorPago)]);
  const quitacao = quebra("Para clareza, firmo o presente recibo, dando plena e geral quitação do valor acima.");
  const contato = [d.locadora.telefone, d.locadora.email].filter(Boolean).join(" · ");
  const dadosAssin = [d.locadora.documento ? `CPF/CNPJ ${d.locadora.documento}` : null, contato || null].filter(Boolean) as string[];

  // ---- alturas fixas, e o espaço que sobra é distribuído para a folha ficar cheia
  const TOPO = 841.89 - 52, BASE = 58;
  const hCab = 30, hTitulo = 20, hPar = paragrafo.length * LH, hQuit = quitacao.length * LH;
  const hAssin = 40 + 18 + dadosAssin.length * 15, hCarimbo = 70;
  const linhaMin = 30, linhaMax = 44;
  const fixo = hCab + hTitulo + hPar + hQuit + hAssin + hCarimbo;
  const livre = TOPO - BASE - fixo;
  // as linhas da tabela crescem até um limite; o resto vira espaço entre os blocos
  const alturaLinha = Math.max(linhaMin, Math.min(linhaMax, (livre * 0.45) / linhas.length));
  const gap = Math.max(14, (livre - alturaLinha * linhas.length) / 6);

  let y = TOPO;
  // cabeçalho: logo menor e translúcida, número à direita
  pg.drawText("tetto", { x: M, y, size: 17, font: ser, color: preto, opacity: 0.45 });
  pg.drawCircle({ x: M + ser.widthOfTextAtSize("tetto", 17) + 3, y: y + 1.8, size: 1.8, color: ouro, opacity: 0.6 });
  const num = `Recibo nº ${d.numero}`;
  pg.drawText(num, { x: M + W - neg.widthOfTextAtSize(num, 11), y: y + 2, size: 11, font: neg, color: preto });
  y -= 14;
  pg.drawLine({ start: { x: M, y }, end: { x: M + W, y }, thickness: 0.6, color: ouro, opacity: 0.7 });
  y -= hCab - 14 + gap;

  // título centralizado
  centro("RECIBO DE ALUGUEL", y - 4, neg, 16);
  y -= hTitulo + gap;

  // texto justificado
  paragrafo.forEach((l, i) => {
    const palavras = l.split(" ");
    const ultima = i === paragrafo.length - 1;
    if (ultima || palavras.length < 2) pg.drawText(l, { x: M, y, size: TAM, font: reg, color: preto });
    else {
      const larguraPalavras = palavras.reduce((a, p) => a + reg.widthOfTextAtSize(p, TAM), 0);
      const esp = (W - larguraPalavras) / (palavras.length - 1);
      let x = M;
      for (const p of palavras) {
        pg.drawText(p, { x, y, size: TAM, font: reg, color: preto });
        x += reg.widthOfTextAtSize(p, TAM) + esp;
      }
    }
    y -= LH;
  });
  y -= gap;

  // tabela
  pg.drawLine({ start: { x: M, y: y + alturaLinha * 0.35 }, end: { x: M + W, y: y + alturaLinha * 0.35 }, thickness: 0.4, color: rgb(0.85, 0.85, 0.85) });
  for (const [k, v] of linhas) {
    const meio = y - alturaLinha / 2 + 4;
    const forte = k === "Valor pago";
    pg.drawText(t(k), { x: M, y: meio, size: 11, font: forte ? neg : reg, color: forte ? preto : cinza });
    pg.drawText(t(v), { x: M + W - (forte ? neg : reg).widthOfTextAtSize(t(v), 11), y: meio, size: 11, font: forte ? neg : reg, color: preto });
    y -= alturaLinha;
    pg.drawLine({ start: { x: M, y: y + alturaLinha * 0.35 }, end: { x: M + W, y: y + alturaLinha * 0.35 }, thickness: 0.4, color: rgb(0.85, 0.85, 0.85) });
  }
  y -= gap;

  // daqui para baixo, tudo centralizado
  for (const l of quitacao) {
    centro(l, y);
    y -= LH;
  }
  y -= gap;

  y -= 40; // espaço para assinar
  pg.drawLine({ start: { x: M + W / 2 - 140, y }, end: { x: M + W / 2 + 140, y }, thickness: 0.8, color: preto });
  y -= 18;
  centro(d.locadora.nome, y, neg);
  for (const l of dadosAssin) {
    y -= 15;
    centro(l, y, reg, 10.5, cinza);
  }
  y -= gap;

  // carimbo da assinatura eletrônica
  const larg = 360, x0 = M + (W - larg) / 2;
  pg.drawRectangle({ x: x0, y: y - hCarimbo + 16, width: larg, height: hCarimbo, borderColor: ouro, borderWidth: 1, color: rgb(0.99, 0.97, 0.92) });
  const cert = d.certificado;
  const externa = !cert && d.assinaturaExterna;
  centro(cert || externa ? "ASSINADO DIGITALMENTE COM CERTIFICADO ICP-BRASIL" : "ASSINATURA ELETRÔNICA SIMPLES", y, neg, 9.5, ouro);
  y -= 18;
  centro(cert ? `${cert.titular} · ${d.assinatura.em}` : externa ? `${d.locadora.nome} · assinatura no próprio documento` : `Assinado por ${d.assinatura.nome} em ${d.assinatura.em}`, y, reg, 10.5);
  y -= 16;
  centro(`Código de verificação: ${d.assinatura.codigo}`, y, neg, 10.5);

  centro(cert || externa ? "Gerado pelo app tetto. · Confira a assinatura no Adobe Reader ou em validar.iti.gov.br" : "Gerado pelo app tetto.", 36, reg, 8.5, cinza);
  if (!cert) return pdf.save();

  pdflibAddPlaceholder({
    pdfDoc: pdf,
    reason: `Recibo de aluguel nº ${d.numero}`,
    contactInfo: d.locadora.email ?? "",
    name: cert.titular,
    location: "Brasil",
    signatureLength: 16384,
    subFilter: "ETSI.CAdES.detached",
    appName: "tetto.",
  });
  const semAssinatura = Buffer.from(await pdf.save({ useObjectStreams: false }));
  return new SignPdf().sign(semAssinatura, new P12Signer(cert.p12, { passphrase: cert.senha }));
}
