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

const PARTICULAS = new Set(["da", "de", "do", "das", "dos", "e", "d'"]);
const SUFIXOS = new Set(["ltda", "ltda.", "me", "epp", "eireli", "sa", "s.a.", "s/a", "mei", "slu"]);

/**
 * Nome curto para caber em cartões e tabelas: primeiro nome inteiro, os do meio como iniciais
 * e o último inteiro. Ex.: "Maria Aparecida dos Santos Silva" → "Maria A. S. Silva".
 * Nomes curtos ficam como estão.
 */
export function nomeCurto(nome: string | null | undefined, limite = 22) {
  const n = (nome ?? "").trim().replace(/\s+/g, " ");
  if (n.length <= limite) return n;
  const p = n.split(" ");
  if (p.length < 3) return n;
  // empresas: mantém o sufixo (LTDA, ME…) junto com a palavra final
  let fim = [p[p.length - 1]];
  let meio = p.slice(1, -1);
  if (SUFIXOS.has(fim[0].toLowerCase()) && meio.length > 0) {
    fim = [meio[meio.length - 1], ...fim];
    meio = meio.slice(0, -1);
  }
  const ini = meio.filter((w) => !PARTICULAS.has(w.toLowerCase())).map((w) => `${w[0].toUpperCase()}.`);
  return [p[0], ...ini, ...fim].join(" ");
}

/** Parcela de acordo: a de número 0 é a entrada. */
export function rotuloParcela(k: number, n: number) {
  return k === 0 ? "Entrada" : `${k} de ${n}`;
}
