// cálculos da venda de terreno (usados no servidor e na tela)
type P = { valor: number; valorPago: number | null; comissaoValor: number | null; impostoValor: number | null };

/** PIS/COFINS da parcela: o valor informado, ou a alíquota sobre o recebido */
export const impostoDa = (p: P, aliq: number | null) => p.impostoValor ?? (aliq != null ? Math.round((p.valorPago ?? p.valor) * aliq) / 100 : null);
/** comissão de cada corretor na parcela */
export const parteDe = (p: P, c: { pct: number }) => Math.round((p.comissaoValor ?? 0) * c.pct) / 100;
