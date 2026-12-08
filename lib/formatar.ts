export const TZ = "America/Sao_Paulo";

export function brl(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Data de hoje no fuso de Brasília, como {ano, mes (1-12), dia}. */
export function hojeBR() {
  const partes = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date())
    .split("-")
    .map(Number);
  return { ano: partes[0], mes: partes[1], dia: partes[2] };
}

export function iso(ano: number, mes: number, dia: number) {
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

export function diasNoMes(ano: number, mes: number) {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

export function saudacao() {
  const h = Number(new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  if (h < 12) return "Bom dia.";
  if (h < 18) return "Boa tarde.";
  return "Boa noite.";
}

export function dataLonga() {
  const s = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function mesAno() {
  const s = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, month: "long", year: "numeric" }).format(new Date());
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function nomeMes() {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, month: "long" }).format(new Date());
}

export function iniciais(nome: string) {
  const p = nome.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

export function dataBR(isoData: string | null | undefined) {
  if (!isoData) return "—";
  const [a, m, d] = isoData.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}
