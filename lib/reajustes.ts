import "server-only";

/** Séries do Banco Central (SGS), públicas e gratuitas: variação mensal em %. */
const SERIES: Record<string, number> = { "IGP-M": 189, IPCA: 433 };
export const INDICES = Object.keys(SERIES);

export type Mensal = { mes: string; pct: number }; // mes = AAAA-MM

/** Variações mensais do índice (cache de 1 dia). Em caso de falha, devolve null. */
export async function variacoes(indice: string): Promise<Mensal[] | null> {
  const serie = SERIES[indice];
  if (!serie) return null;
  const ano = new Date().getFullYear() - 4;
  try {
    const r = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${serie}/dados?formato=json&dataInicial=01/01/${ano}`, {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return null;
    const dados = (await r.json()) as { data: string; valor: string }[];
    return dados.map((d) => {
      const [, m, a] = d.data.split("/");
      return { mes: `${a}-${m}`, pct: Number(d.valor) };
    });
  } catch {
    return null;
  }
}

const somaMes = (ano: number, mes: number, n: number) => {
  const t = ano * 12 + (mes - 1) + n;
  return { ano: Math.floor(t / 12), mes: (t % 12) + 1 };
};
const chave = (x: { ano: number; mes: number }) => `${x.ano}-${String(x.mes).padStart(2, "0")}`;

/**
 * Próxima data de reajuste. Com data base (último reajuste), é 12 meses depois dela.
 * Sem data base, o valor cadastrado já é o atual: o próximo é o primeiro aniversário do início depois do cadastro.
 */
export function proximoReajuste(base: string | null, inicio: string, cadastro?: string | null): string {
  const [a, m, d] = (base ?? inicio).split("-").map(Number);
  const data = (ano: number) => `${ano}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  if (base) return data(a + 1);
  const desde = cadastro && cadastro.slice(0, 10) > inicio ? cadastro.slice(0, 10) : inicio;
  let ano = a + 1;
  while (data(ano) <= desde) ano++;
  return data(ano);
}

/**
 * Acumulado dos 12 meses anteriores ao mês do reajuste (ex.: reajuste em mar/27 usa mar/26 a fev/27).
 * Se ainda faltam meses publicados, devolve o parcial com `meses` < 12.
 */
export function acumulado(serie: Mensal[] | null, data: string): { pct: number; meses: number; de: string; ate: string } | null {
  if (!serie) return null;
  const [a, m] = data.split("-").map(Number);
  const mapa = new Map(serie.map((s) => [s.mes, s.pct]));
  let fator = 1;
  let meses = 0;
  for (let i = -12; i <= -1; i++) {
    const v = mapa.get(chave(somaMes(a, m, i)));
    if (v == null) continue;
    fator *= 1 + v / 100;
    meses++;
  }
  if (!meses) return null;
  return { pct: Math.round((fator - 1) * 1e4) / 100, meses, de: chave(somaMes(a, m, -12)), ate: chave(somaMes(a, m, -1)) };
}

export type Estimativa = {
  proximo: string;
  faltam: number; // dias até o reajuste (negativo = já passou)
  indice: string;
  minimo: number | null;
  acumulado: ReturnType<typeof acumulado>;
  pct: number | null; // percentual que vale (índice, mínimo ou 0 se negativo)
  regra: "indice" | "minimo" | "negativo" | null;
  atual: number;
  novo: number | null;
};

/** Reajuste previsto de um contrato com o índice publicado até hoje. */
export function estimativa(c: any, series: Record<string, Mensal[] | null>, hoje: string): Estimativa {
  const proximo = proximoReajuste(c.reajuste_base ?? null, c.inicio, c.created_at);
  const indice = c.indice_reajuste || "IGP-M";
  const minimo = c.reajuste_minimo != null && Number(c.reajuste_minimo) > 0 ? Number(c.reajuste_minimo) : null;
  const ac = acumulado(series[indice] ?? null, proximo);
  const atual = Math.round((Number(c.valor) + Number(c.reajuste_valor ?? 0)) * 100) / 100;
  let pct: number | null = null;
  let regra: Estimativa["regra"] = null;
  if (ac) {
    if (minimo != null && ac.pct < minimo) [pct, regra] = [minimo, "minimo"];
    else if (ac.pct < 0) [pct, regra] = [0, "negativo"];
    else [pct, regra] = [ac.pct, "indice"];
  } else if (minimo != null) [pct, regra] = [minimo, "minimo"];
  const novo = pct != null ? Math.round(atual * (1 + pct / 100) * 100) / 100 : null;
  return { proximo, faltam: Math.round((Date.parse(proximo) - Date.parse(hoje)) / 86400000), indice, minimo, acumulado: ac, pct, regra, atual, novo };
}

const pctBR = (v: number) => `${String(Math.round(v * 100) / 100).replace(".", ",")}%`;
const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const mesCurto = (m: string) => {
  const [a, mm] = m.split("-");
  return `${["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][Number(mm) - 1]}/${a}`;
};

/** Frase curta da estimativa (Painel e notificação). */
export function resumoEstimativa(e: Estimativa) {
  const ac = e.acumulado ? `${e.indice} ${pctBR(e.acumulado.pct)}${e.acumulado.meses < 12 ? ` (${e.acumulado.meses} de 12 meses)` : ""}` : `${e.indice} ainda sem dados`;
  const vale = e.regra === "minimo" ? `vale o mínimo de ${pctBR(e.minimo!)}` : e.regra === "negativo" ? "negativo, aluguel mantido" : e.regra === "indice" ? `vale o ${e.indice}` : "";
  return `${ac}${vale ? `, ${vale}` : ""}${e.novo != null ? `: de ${reais(e.atual)} para cerca de ${reais(e.novo)}` : ""}`;
}

/** Mensagem para o inquilino (WhatsApp), 60 dias antes. */
export function mensagemInquilino(e: Estimativa, nome: string, galpao: string) {
  const primeiro = (nome || "").trim().split(/\s+/)[0] || "";
  const data = e.proximo.split("-").reverse().join("/");
  const regra = e.minimo != null ? `pelo ${e.indice} acumulado em 12 meses, com mínimo de ${pctBR(e.minimo)}` : `pelo ${e.indice} acumulado em 12 meses`;
  const previa = e.acumulado
    ? `Pela prévia de hoje (${e.indice} de ${mesCurto(e.acumulado.de)} a ${mesCurto(e.acumulado.ate)}${e.acumulado.meses < 12 ? `, ${e.acumulado.meses} meses publicados` : ""}: ${pctBR(e.acumulado.pct)}${e.regra === "minimo" ? `, abaixo do mínimo, então vale ${pctBR(e.minimo!)}` : ""}), o aluguel passará de ${reais(e.atual)} para aproximadamente ${reais(e.novo ?? e.atual)}.`
    : "";
  return `Olá${primeiro ? `, ${primeiro}` : ""}! Passando para informar que, conforme o contrato de locação${galpao ? ` (${galpao})` : ""}, o aluguel será reajustado em ${data}, ${regra}.${previa ? `\n\n${previa}` : ""}\n\nO valor final será confirmado quando o índice do último mês for publicado. Qualquer dúvida, estou à disposição.`;
}
