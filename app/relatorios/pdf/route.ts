import { contexto } from "@/lib/db";
import { lerMes } from "@/lib/financeiro";
import { calcularMes } from "@/lib/relatorio";
import { gerarRelatorioPDF } from "@/lib/relatorioPdf";

/** PDF do relatório em rascunho (calculado na hora). O aprovado é o arquivo guardado. */
export async function GET(req: Request) {
  const { db, uid } = await contexto();
  const mes = new URL(req.url).searchParams.get("mes") ?? "";
  const m = lerMes(mes, { ano: 0, mes: 0 });
  if (!m.ano) return new Response("Mês inválido", { status: 400 });
  const [dados, { data: perfil }, { data: rel }] = await Promise.all([
    calcularMes(db, uid, m),
    db.from("profiles").select("nome, razao_social, cpf_cnpj").eq("id", uid).maybeSingle(),
    db.from("relatorios").select("obs").eq("owner_id", uid).eq("referencia", `${mes}-01`).maybeSingle(),
  ]);
  const pdf = await gerarRelatorioPDF(dados, { empresa: perfil?.razao_social || perfil?.nome || "Proprietário", documento: perfil?.cpf_cnpj, obs: rel?.obs });
  return new Response(Buffer.from(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="relatorio-${dados.mes}-rascunho.pdf"`, "Cache-Control": "no-store" },
  });
}
