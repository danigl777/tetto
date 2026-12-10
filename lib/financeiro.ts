import { diasNoMes, iso } from "@/lib/formatar";

export type Mes = { ano: number; mes: number };

export function lerMes(param: string | undefined, padrao: Mes): Mes {
  const m = /^(\d{4})-(\d{2})$/.exec(param ?? "");
  if (!m) return padrao;
  const mes = Number(m[2]);
  return mes >= 1 && mes <= 12 ? { ano: Number(m[1]), mes } : padrao;
}

/** Primeiro mês de uso do app: antes disso nada é cobrado, nem aparece. */
export const INICIO_APP: Mes = { ano: 2026, mes: 12 };
export const antesDoApp = (m: Mes) => m.ano * 12 + m.mes < INICIO_APP.ano * 12 + INICIO_APP.mes;
/** Para as telas: não deixa abrir mês anterior ao início do app. */
export const noApp = (m: Mes): Mes => (antesDoApp(m) ? INICIO_APP : m);

export const chaveMes = (m: Mes) => `${m.ano}-${String(m.mes).padStart(2, "0")}`;
export const somarMes = (m: Mes, n: number): Mes => {
  const t = m.ano * 12 + (m.mes - 1) + n;
  return { ano: Math.floor(t / 12), mes: (t % 12) + 1 };
};
export const referencia = (m: Mes) => iso(m.ano, m.mes, 1);

export function nomeDoMes(m: Mes) {
  const s = new Date(Date.UTC(m.ano, m.mes - 1, 15)).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

type ContratoBase = { inicio?: string | null; fim?: string | null; primeiro_aluguel?: string | null; dia_vencimento: number };

/** O contrato tem aluguel a cobrar neste mês? (respeita carência, início e fim) */
export function cobraNoMes(c: ContratoBase, m: Mes) {
  if (antesDoApp(m)) return false;
  const ini = iso(m.ano, m.mes, 1);
  const fim = iso(m.ano, m.mes, diasNoMes(m.ano, m.mes));
  const primeiro = c.primeiro_aluguel ?? c.inicio;
  if (primeiro && primeiro > fim) return false;
  if (c.fim && c.fim < ini) return false;
  return true;
}

/** Data de vencimento do aluguel do mês (no mês do primeiro aluguel, vale a data informada). */
export function vencimentoNoMes(c: ContratoBase, m: Mes) {
  if (c.primeiro_aluguel && c.primeiro_aluguel.startsWith(chaveMes(m))) return c.primeiro_aluguel;
  return iso(m.ano, m.mes, Math.min(c.dia_vencimento, diasNoMes(m.ano, m.mes)));
}

/** Multa + juros pro rata pelo contrato, para sugerir o valor atualizado. */
export function valorComAtraso(valor: number, vencimento: string, pagamento: string, multaPct?: number | null, jurosMesPct?: number | null) {
  const dias = Math.round((Date.parse(pagamento) - Date.parse(vencimento)) / 86400000);
  if (!(dias > 0)) return { total: valor, multa: 0, juros: 0, dias: 0 };
  const multa = valor * ((multaPct ?? 0) / 100);
  const juros = valor * ((jurosMesPct ?? 0) / 100) * (dias / 30);
  const r = (n: number) => Math.round(n * 100) / 100;
  return { total: r(valor + multa + juros), multa: r(multa), juros: r(juros), dias };
}

/** Número de WhatsApp no formato internacional (Brasil). */
export function numeroWhatsApp(telefone?: string | null) {
  const d = String(telefone ?? "").replace(/\D/g, "");
  if (!d) return null;
  if (d.length >= 12 && d.startsWith("55")) return d;
  if (d.length === 10 || d.length === 11) return "55" + d;
  return d;
}
