import "server-only";
import { notFound } from "next/navigation";
import { contexto } from "@/lib/db";
import { lerMes, somarMes, type Mes } from "@/lib/financeiro";
import { hojeBR, iso } from "@/lib/formatar";
import { formatarDoc } from "@/lib/mascaras";
import { calcularExtrato } from "@/lib/extrato";

/** Carrega inquilino + contrato e calcula o extrato do período (padrão: últimos 12 meses). */
export async function dadosExtrato(inquilinoId: string, deTxt?: string | null, ateTxt?: string | null) {
  const { db, uid } = await contexto();
  const { data: inq } = await db.from("inquilinos").select("*, imoveis(*), contratos(*)").eq("id", inquilinoId).eq("owner_id", uid).maybeSingle();
  if (!inq) notFound();
  const contratos = (((inq as any).contratos ?? []) as any[]).sort((a, b) => Number(b.ativo) - Number(a.ativo) || (b.inicio ?? "").localeCompare(a.inicio ?? ""));
  const contrato = contratos[0];
  const hoje = hojeBR();
  const atual: Mes = { ano: hoje.ano, mes: hoje.mes };
  const ate = lerMes(ateTxt ?? undefined, atual);
  let de = lerMes(deTxt ?? undefined, somarMes(ate, -11));
  if (de.ano * 12 + de.mes > ate.ano * 12 + ate.mes) de = ate;
  const doc = (inq as any).documento ? formatarDoc((inq as any).documento, (inq as any).tipo_pessoa === "pj" ? "cnpj" : "cpf") : null;
  const extrato = contrato ? await calcularExtrato(db, uid, contrato, { ...(inq as any), documento: doc }, (inq as any).imoveis, de, ate, iso(hoje.ano, hoje.mes, hoje.dia)) : null;
  const { data: perfil } = await db.from("profiles").select("nome, razao_social, cpf_cnpj, telefone").eq("id", uid).maybeSingle();
  const locadora = { nome: perfil?.razao_social || perfil?.nome || "Locadora", documento: perfil?.cpf_cnpj ? formatarDoc(perfil.cpf_cnpj) : null, telefone: perfil?.telefone };
  return { db, uid, inq: inq as any, extrato, de, ate, locadora };
}
