import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { hojeBR, iso } from "@/lib/formatar";
import { idDoToken, tokenValido } from "@/lib/portal";

/** Tudo o que as telas do inquilino precisam: confere o link e carrega inquilino, contrato, imóvel e locador. */
export const carregarPortal = cache(async (token: string) => {
  const id = idDoToken(token);
  if (!id) notFound();
  const db = createAdminClient();
  const { data: inq } = await db.from("inquilinos").select("*, imoveis(*), contratos(*, contrato_documentos(*), laudos(*))").eq("id", id).maybeSingle();
  if (!inq || !tokenValido(token, id, (inq as any).portal_versao)) notFound();
  const i: any = inq;
  const contratos = ((i.contratos ?? []) as any[]).sort((a, b) => Number(b.ativo) - Number(a.ativo) || (b.inicio ?? "").localeCompare(a.inicio ?? ""));
  const { data: perfil } = await db.from("profiles").select("nome, razao_social, telefone, email_contato, cpf_cnpj").eq("id", i.owner_id).maybeSingle();
  const h = hojeBR();
  return {
    db,
    token,
    inq: i,
    dono: i.owner_id as string,
    contrato: contratos[0] as any,
    imovel: i.imoveis as any,
    perfil: (perfil ?? {}) as any,
    locadora: (perfil as any)?.razao_social || (perfil as any)?.nome || "Proprietário",
    hoje: iso(h.ano, h.mes, h.dia),
    mesAtual: { ano: h.ano, mes: h.mes },
  };
});

/** Para as ações do inquilino: confere o link sem derrubar a página. */
export async function donoPeloToken(token: string) {
  const id = idDoToken(token);
  if (!id) return null;
  const db = createAdminClient();
  const { data } = await db.from("inquilinos").select("id, owner_id, nome, email, portal_versao, contratos(id, ativo, inicio)").eq("id", id).maybeSingle();
  if (!data || !tokenValido(token, id, (data as any).portal_versao)) return null;
  const cts = (((data as any).contratos ?? []) as any[]).sort((a, b) => Number(b.ativo) - Number(a.ativo) || (b.inicio ?? "").localeCompare(a.inicio ?? ""));
  return { db, inq: data as any, dono: (data as any).owner_id as string, contratoId: cts[0]?.id as string | undefined };
}
