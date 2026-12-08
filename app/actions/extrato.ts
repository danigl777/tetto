"use server";

import { randomBytes } from "node:crypto";
import { dadosExtrato } from "@/lib/extratoDados";
import { gerarExtratoPDF } from "@/lib/extratoPdf";

/** Gera o PDF do extrato, guarda e devolve um link de 30 dias para mandar ao inquilino. */
export async function linkExtrato(inquilinoId: string, de: string, ate: string): Promise<{ url?: string; erro?: string }> {
  const { db, uid, extrato, locadora } = await dadosExtrato(inquilinoId, de, ate);
  if (!extrato) return { erro: "Este inquilino não tem contrato." };
  const pdf = await gerarExtratoPDF(extrato, locadora);
  const path = `${uid}/extratos/extrato-${inquilinoId.slice(0, 8)}-${Date.now()}-${randomBytes(3).toString("hex")}.pdf`;
  const up = await db.storage.from("arquivos").upload(path, pdf, { contentType: "application/pdf" });
  if (up.error) return { erro: "Não foi possível gerar o arquivo." };
  const { data } = await db.storage.from("arquivos").createSignedUrl(path, 60 * 60 * 24 * 30);
  return data?.signedUrl ? { url: data.signedUrl } : { erro: "Não foi possível gerar o link." };
}
