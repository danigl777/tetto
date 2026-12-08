import "server-only";
import { notFound } from "next/navigation";
import { contexto } from "@/lib/db";

export async function carregarInquilino(id: string) {
  const { db: supabase, uid } = await contexto();
  const { data: inq } = await supabase
    .from("inquilinos")
    .select("*, imoveis(*), contratos(*, contrato_documentos(*), laudos(*))")
    .eq("id", id)
    .eq("owner_id", uid)
    .maybeSingle();
  if (!inq) notFound();
  const contratos = ((inq as any).contratos ?? []) as any[];
  contratos.sort((a, b) => Number(b.ativo) - Number(a.ativo) || (b.inicio ?? "").localeCompare(a.inicio ?? ""));
  return { supabase, inq: inq as any, imovel: (inq as any).imoveis as any, contrato: contratos[0] as any };
}
