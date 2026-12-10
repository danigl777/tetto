import { antesDoApp, chaveMes, type Mes } from "@/lib/financeiro";
import { diasNoMes, iso } from "@/lib/formatar";

export type ContaBase = { vencimento: string; repete_mensal: boolean; fim?: string | null; vencimentos_mes?: Record<string, string> | null; parcelas?: number | null };

/** Conta parcelada: qual parcela cai neste mês ({ k: 2, n: 3 } = "2 de 3"). */
export function parcelaNoMes(c: ContaBase, m: Mes): { k: number; n: number } | null {
  const n = Number(c.parcelas ?? 0);
  if (!(n >= 2)) return null;
  const k = m.ano * 12 + m.mes - (Number(c.vencimento.slice(0, 4)) * 12 + Number(c.vencimento.slice(5, 7))) + 1;
  return k >= 1 && k <= n ? { k, n } : null;
}

/** Último dia do mês da última parcela. */
export function fimDasParcelas(vencimento: string, n: number) {
  const t = Number(vencimento.slice(0, 4)) * 12 + Number(vencimento.slice(5, 7)) - 1 + (n - 1);
  const ano = Math.floor(t / 12), mes = (t % 12) + 1;
  return iso(ano, mes, diasNoMes(ano, mes));
}

/** A conta aparece neste mês? Contas que repetem valem do 1º vencimento até a data final. */
export function contaNoMes(c: ContaBase, m: Mes) {
  if (antesDoApp(m)) return false;
  const ini = iso(m.ano, m.mes, 1);
  const fimMes = iso(m.ano, m.mes, diasNoMes(m.ano, m.mes));
  if (!c.repete_mensal) return c.vencimento >= ini && c.vencimento <= fimMes;
  if (c.vencimento > fimMes) return false;
  if (c.fim && c.fim < ini) return false;
  if (Number(c.parcelas ?? 0) >= 2 && !parcelaNoMes(c, m)) return false;
  return true;
}

export function vencimentoContaNoMes(c: ContaBase, m: Mes) {
  const ajuste = c.vencimentos_mes?.[chaveMes(m)];
  if (ajuste) return ajuste; // data mudada só neste mês
  if (!c.repete_mensal || c.vencimento.startsWith(chaveMes(m))) return c.vencimento;
  const dia = Number(c.vencimento.slice(8, 10));
  return iso(m.ano, m.mes, Math.min(dia, diasNoMes(m.ano, m.mes)));
}

/** Contas que o inquilino reembolsa (IPTU, condomínio…): entram no boleto dele no mês */
export type Encargo = { descricao: string; valor: number; reajuste?: boolean };
/** O que soma ao aluguel base no mês: o reajuste já aplicado (IGP-M/IPCA) e as contas que o inquilino reembolsa */
export function encargosNoMes(contas: any[], ct: { inquilino_id: string; reajuste_valor?: number | string | null; indice_reajuste?: string | null }, m: Mes): Encargo[] {
  const reaj = Number(ct.reajuste_valor ?? 0);
  return [
    ...(reaj > 0 ? [{ descricao: `Reajuste ${ct.indice_reajuste || "IGP-M"}`, valor: reaj, reajuste: true }] : []),
    ...(contas ?? [])
      .filter((c) => c.reembolso && c.inquilino_id === ct.inquilino_id && contaNoMes(c, m))
      .map((c) => ({ descricao: c.categoria || c.descricao, valor: Number(c.valor) })),
  ];
}
export const somaEncargos = (e: Encargo[]) => Math.round(e.reduce((t, x) => t + x.valor, 0) * 100) / 100;

/** Valor da locação no mês (o que vai no boleto): aluguel base + reajuste aplicado + condomínio/IPTU reembolsados. Use em todo lugar que mostra ou soma a locação. */
export function valorLocacao(ct: { valor: number | string; inquilino_id: string; reajuste_valor?: number | string | null; indice_reajuste?: string | null }, contas: any[], m: Mes, base?: number | string | null) {
  return Math.round((Number(base ?? ct.valor) + somaEncargos(encargosNoMes(contas, ct, m))) * 100) / 100;
}

/** Contas reembolsadas pelos inquilinos (sem a migração 017, nenhuma). */
export async function contasReembolsadas(db: any, uid: string): Promise<any[]> {
  const { data, error } = await db.from("contas").select("*").eq("owner_id", uid).eq("reembolso", true);
  return error ? [] : data ?? [];
}

export const CATEGORIAS = ["IPTU", "Condomínio", "Seguro", "Manutenção", "Imposto", "Taxa", "Outros"];

export type GalpaoOpcao = { id: string; nome: string; endereco?: string | null; inquilino?: { id: string; nome: string } | null };

const IGNORAR = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "rua", "r", "av", "avenida", "estrada", "rod", "rodovia", "galpao", "galpoes", "condominio", "cond", "iptu", "conta", "taxa", "luz", "agua", "gas", "seguro", "terreno", "n", "no", "sp", "centro", "bairro", "lote", "quadra"]);
const palavras = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/sta\b/g, "santa")
    .replace(/sto\b/g, "santo")
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !IGNORAR.has(w));

/** Sugere o galpão de uma conta pelas palavras da descrição e da observação (ex.: "San José II"). */
export function sugerirGalpao(texto: string, galpoes: GalpaoOpcao[]): string | null {
  const t = new Set(palavras(texto));
  if (t.size === 0) return null;
  const notas = galpoes
    .map((g) => {
      const ws = new Set(palavras(`${g.nome} ${g.endereco ?? ""}`));
      let n = 0;
      for (const w of ws) if (t.has(w)) n += /^\d+$/.test(w) ? 2 : 1;
      // "San José I" não pode casar com "San José II": algarismo romano diferente derruba a nota
      const romanos = (s: Set<string>) => [...s].filter((w) => /^(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/.test(w));
      const rg = romanos(ws), rt = romanos(t);
      if (rg.length && rt.length && !rg.some((r) => rt.includes(r))) n = 0;
      if (rg.length && !rt.length && galpoes.some((o) => o.id !== g.id && romanos(new Set(palavras(o.nome))).length)) n -= 0.5;
      return { id: g.id, n };
    })
    .sort((a, b) => b.n - a.n);
  if (!notas.length || notas[0].n < 1) return null;
  if (notas[1] && notas[1].n === notas[0].n) return null;
  return notas[0].id;
}
