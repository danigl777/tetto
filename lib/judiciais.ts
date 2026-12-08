import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { diasNoMes, iso } from "@/lib/formatar";
import type { Mes } from "@/lib/financeiro";

export type ParcelaMes = {
  id: string;
  processoId: string;
  numero: number;
  total: number;
  vencimento: string;
  valor: number;
  recebidaEm: string | null;
  valorPago: number | null;
  inquilino: string;
  processo: string;
};

const um = <T,>(x: T | T[] | null | undefined) => (Array.isArray(x) ? x[0] : x) ?? null;

/** Parcelas de acordos judiciais que vencem no mês ou que foram recebidas nele (entram como valores a receber). */
export async function parcelasDoMes(db: SupabaseClient, uid: string, m: Mes): Promise<ParcelaMes[]> {
  const { data } = await db
    .from("parcelas_judiciais")
    .select("*, processos(numero, num_parcelas, inquilinos(nome))")
    .eq("owner_id", uid)
    .or(`and(vencimento.gte.${iso(m.ano, m.mes, 1)},vencimento.lte.${iso(m.ano, m.mes, diasNoMes(m.ano, m.mes))}),and(recebida_em.gte.${iso(m.ano, m.mes, 1)},recebida_em.lte.${iso(m.ano, m.mes, diasNoMes(m.ano, m.mes))})`)
    .order("vencimento");
  return ((data ?? []) as any[]).map((p) => {
    const pr: any = um(p.processos);
    return {
      id: p.id,
      processoId: p.processo_id,
      numero: p.numero,
      total: Number(pr?.num_parcelas ?? p.numero),
      vencimento: p.vencimento,
      valor: Number(p.valor),
      recebidaEm: p.recebida_em ?? null,
      valorPago: p.valor_pago != null ? Number(p.valor_pago) : p.recebida_em ? Number(p.valor) : null,
      inquilino: um<any>(pr?.inquilinos)?.nome ?? "Inquilino",
      processo: pr?.numero ?? "",
    };
  });
}
