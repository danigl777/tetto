import { chaveMes, type Mes } from "@/lib/financeiro";
import { diasNoMes, iso } from "@/lib/formatar";

export type ContaBase = { vencimento: string; repete_mensal: boolean; fim?: string | null; vencimentos_mes?: Record<string, string> | null };

/** A conta aparece neste mês? Contas que repetem valem do 1º vencimento até a data final. */
export function contaNoMes(c: ContaBase, m: Mes) {
  const ini = iso(m.ano, m.mes, 1);
  const fimMes = iso(m.ano, m.mes, diasNoMes(m.ano, m.mes));
  if (!c.repete_mensal) return c.vencimento >= ini && c.vencimento <= fimMes;
  if (c.vencimento > fimMes) return false;
  if (c.fim && c.fim < ini) return false;
  return true;
}

export function vencimentoContaNoMes(c: ContaBase, m: Mes) {
  const ajuste = c.vencimentos_mes?.[chaveMes(m)];
  if (ajuste) return ajuste; // data mudada só neste mês
  if (!c.repete_mensal || c.vencimento.startsWith(chaveMes(m))) return c.vencimento;
  const dia = Number(c.vencimento.slice(8, 10));
  return iso(m.ano, m.mes, Math.min(dia, diasNoMes(m.ano, m.mes)));
}

export const CATEGORIAS = ["IPTU", "Condomínio", "Seguro", "Manutenção", "Imposto", "Taxa", "Outros"];
