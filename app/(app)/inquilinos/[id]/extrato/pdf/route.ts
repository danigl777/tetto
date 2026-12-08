import { dadosExtrato } from "@/lib/extratoDados";
import { gerarExtratoPDF } from "@/lib/extratoPdf";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = new URL(req.url).searchParams;
  const { extrato, locadora, inq } = await dadosExtrato(id, u.get("de"), u.get("ate"));
  if (!extrato) return new Response("Sem contrato", { status: 404 });
  const pdf = await gerarExtratoPDF(extrato, locadora);
  const nome = `extrato-${String(inq.nome).normalize("NFD").replace(/[^\w]+/g, "-").toLowerCase()}.pdf`;
  return new Response(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${nome}"`, "Cache-Control": "no-store" } });
}
