import FormInquilino from "@/components/FormInquilino";
import { carregarInquilino } from "../carregar";

export default async function Editar({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { inq, imovel, contrato } = await carregarInquilino(id);
  return (
    <>
      <div className="saudacao"><h1>Editar {inq.nome}</h1></div>
      <FormInquilino
        d={{
          inquilino_id: inq.id,
          imovel_id: imovel?.id,
          contrato_id: contrato?.id,
          nome: inq.nome,
          telefone: inq.telefone,
          email: inq.email,
          imovel_nome: imovel?.nome,
          tipo: imovel?.tipo,
          endereco: imovel?.endereco,
          iptu: imovel?.iptu,
          site_condominio: imovel?.site_condominio,
          valor: contrato ? Number(contrato.valor) : undefined,
          dia_vencimento: contrato?.dia_vencimento,
          inicio: contrato?.inicio,
          fim: contrato?.fim,
          indice_reajuste: contrato?.indice_reajuste,
        }}
      />
    </>
  );
}
