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

export type AcordoInquilino = {
  id: string;
  processo: string;
  parcelas: { numero: number; vencimento: string; valor: number; recebidaEm: string | null; valorPago: number | null }[];
  total: number;
  pagas: number;
  proxima: { numero: number; vencimento: string; valor: number } | null;
  atrasadas: { numero: number; vencimento: string; valor: number }[];
};

/** Acordos judiciais (parcelamentos) de um inquilino, com parcelas pagas, próxima e atrasadas. */
export async function acordosDoInquilino(db: SupabaseClient, dono: string, inquilinoId: string, hoje: string): Promise<AcordoInquilino[]> {
  const { data, error } = await db.from("processos").select("id, numero, num_parcelas, parcelas_judiciais(*)").eq("owner_id", dono).eq("inquilino_id", inquilinoId);
  if (error) return [];
  return ((data ?? []) as any[])
    .map((pr) => {
      const parcelas = ((pr.parcelas_judiciais ?? []) as any[])
        .map((p) => ({ numero: p.numero, vencimento: p.vencimento, valor: Number(p.valor), recebidaEm: p.recebida_em ?? null, valorPago: p.valor_pago != null ? Number(p.valor_pago) : null }))
        .sort((a, b) => a.numero - b.numero);
      const abertas = parcelas.filter((p) => !p.recebidaEm);
      return {
        id: pr.id,
        processo: pr.numero ?? "",
        parcelas,
        total: Number(pr.num_parcelas ?? parcelas.length),
        pagas: parcelas.length - abertas.length,
        proxima: abertas.find((p) => p.vencimento >= hoje) ?? null,
        atrasadas: abertas.filter((p) => p.vencimento < hoje),
      };
    })
    .filter((a) => a.parcelas.length > 0);
}
