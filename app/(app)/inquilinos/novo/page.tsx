import Link from "next/link";
import NovoInquilino from "@/components/NovoInquilino";
import { contexto } from "@/lib/db";

// A leitura do contrato pela IA pode levar até um minuto.
export const maxDuration = 120;

export default async function Page() {
  const { db, uid } = await contexto();
  const { data } = await db.from("imoveis").select("id, nome, endereco").eq("owner_id", uid).order("endereco");
  const imoveis = (data ?? []).map((i: any) => ({ id: i.id, endereco: i.endereco || i.nome }));
  return (
    <>
      <p className="ficha-voltar voltar-cel"><Link href="/inquilinos" className="link">← Voltar</Link></p>
      <div className="saudacao"><h1>Novo inquilino</h1><p className="sutil so-celular">Preencha os dados e anexe os documentos. Tudo é salvo junto quando você clicar em Salvar.</p></div>
      <NovoInquilino iaAtiva={!!process.env.ANTHROPIC_API_KEY} imoveis={imoveis} />
    </>
  );
}
