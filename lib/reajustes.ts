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
