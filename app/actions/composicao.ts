"use server";

import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/db";
import { diasNoMes, hojeBR, iso } from "@/lib/formatar";

type R = { ok: true } | { erro: string };
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Composição do boleto na ficha do inquilino: reajuste já aplicado + condomínio e IPTU
 * que a empresa paga e o inquilino reembolsa junto com o aluguel.
 */
export async function salvarComposicao(contratoId: string, v: { reajuste: number | null; condominio: number | null; iptu: number | null }): Promise<R> {
  const { db, uid } = await contexto();
  const { data: ct } = await db.from("contratos").select("id, inquilino_id, imovel_id, dia_vencimento, imoveis(nome)").eq("id", contratoId).eq("owner_id", uid).maybeSingle();
  if (!ct) return { erro: "Contrato não encontrado." };
  for (const x of [v.reajuste, v.condominio, v.iptu]) if (x != null && !(x >= 0)) return { erro: "Confira os valores." };

  const { error: e1 } = await db.from("contratos").update({ reajuste_valor: v.reajuste ? r2(v.reajuste) : null }).eq("id", contratoId).eq("owner_id", uid);
  if (e1) return { erro: /reajuste_valor/.test(e1.message ?? "") ? "Rode a migração 018 no Supabase." : "Não foi possível salvar o reajuste." };

  const c: any = ct;
  const galpao = (Array.isArray(c.imoveis) ? c.imoveis[0] : c.imoveis)?.nome ?? "galpão";
  const { data: existentes, error: e2 } = await db.from("contas").select("id, categoria, reembolso").eq("owner_id", uid).eq("inquilino_id", c.inquilino_id).in("categoria", ["Condomínio", "IPTU"]);
  if (e2) return { erro: "Não foi possível ler as contas." };
  const h = hojeBR();
  for (const [categoria, valor] of [["Condomínio", v.condominio], ["IPTU", v.iptu]] as const) {
    const atual = ((existentes ?? []) as any[]).find((x) => x.categoria === categoria);
    if (valor && valor > 0) {
      if (atual) {
        const { error } = await db.from("contas").update({ valor: r2(valor), reembolso: true }).eq("id", atual.id).eq("owner_id", uid);
        if (error) return { erro: /reembolso/.test(error.message ?? "") ? "Rode a migração 017 no Supabase." : `Não foi possível salvar o ${categoria}.` };
      } else {
        const dia = Math.min(Number(c.dia_vencimento) || 10, diasNoMes(h.ano, h.mes));
        const { error } = await db.from("contas").insert({
          owner_id: uid,
          origem: "proprietaria",
          inquilino_id: c.inquilino_id,
          imovel_id: c.imovel_id,
          descricao: `${categoria} - ${galpao}`,
          categoria,
          valor: r2(valor),
          vencimento: iso(h.ano, h.mes, dia),
          repete_mensal: true,
          reembolso: true,
        });
        if (error) return { erro: /reembolso/.test(error.message ?? "") ? "Rode a migração 017 no Supabase." : `Não foi possível criar o ${categoria}.` };
      }
    } else if (atual?.reembolso) {
      // deixou em branco: o inquilino deixa de reembolsar (a conta continua nas contas a pagar)
      await db.from("contas").update({ reembolso: false }).eq("id", atual.id).eq("owner_id", uid);
    }
  }
  revalidatePath("/inquilinos/" + c.inquilino_id);
  revalidatePath("/financeiro");
  revalidatePath("/painel");
  return { ok: true };
}
