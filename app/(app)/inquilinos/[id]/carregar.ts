import "server-only";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function carregarInquilino(id: string) {
  const supabase = await createClient();
  const { data: inq } = await supabase
    .from("inquilinos")
    .select("id, nome, telefone, email, imoveis(*), contratos(*, contrato_documentos(*), laudos(*))")
    .eq("id", id)
    .maybeSingle();
  if (!inq) notFound();
  const contratos = ((inq as any).contratos ?? []) as any[];
  contratos.sort((a, b) => Number(b.ativo) - Number(a.ativo) || (b.inicio ?? "").localeCompare(a.inicio ?? ""));
  return { supabase, inq: inq as any, imovel: (inq as any).imoveis as any, contrato: contratos[0] as any };
}
