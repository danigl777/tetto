import FormInquilino from "@/components/FormInquilino";
import { carregarInquilino } from "../carregar";

export default async function Editar({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, inq, imovel, contrato } = await carregarInquilino(id);
  // condomínio e IPTU reembolsados no boleto (sem a migração 017, vem vazio)
  const { data: reembRaw } = await supabase.from("contas").select("categoria, valor").eq("inquilino_id", inq.id).eq("owner_id", inq.owner_id).eq("reembolso", true);
  const reemb = (cat: string) => { const x = ((reembRaw ?? []) as any[]).find((r) => r.categoria === cat); return x ? Number(x.valor) : null; };
  return (
    <>
      <div className="saudacao"><h1>Editar {inq.nome}</h1></div>
      <FormInquilino
        d={{
          inquilino_id: inq.id,
          imovel_id: imovel?.id,
          contrato_id: contrato?.id,
          tipo_pessoa: inq.tipo_pessoa === "pj" ? "pj" : "pf",
          nome: inq.nome,
          documento: inq.documento,
          telefone: inq.telefone,
          email: inq.email,
          rep_nome: inq.rep_nome,
          rep_cpf: inq.rep_cpf,
          rep_endereco: inq.rep_endereco,
          endereco: imovel?.endereco ?? imovel?.nome,
          tipo: imovel?.tipo,
          iptu: imovel?.iptu,
          site_prefeitura: imovel?.site_prefeitura,
          em_condominio: !!imovel?.em_condominio || !!imovel?.site_condominio,
          site_condominio: imovel?.site_condominio,
          valor: contrato ? Number(contrato.valor) : undefined,
          reajuste_valor: contrato?.reajuste_valor != null ? Number(contrato.reajuste_valor) : null,
          condominio_reembolso: reemb("Condomínio"),
          iptu_reembolso: reemb("IPTU"),
          dia_vencimento: contrato?.dia_vencimento,
          inicio: contrato?.inicio,
          fim: contrato?.fim,
          indice_reajuste: contrato?.indice_reajuste,
          forma_pagamento: contrato?.forma_pagamento === "transferencia" ? "transferencia" : "boleto",
          dados_bancarios: contrato?.dados_bancarios,
          multa_percentual: contrato?.multa_percentual != null ? Number(contrato.multa_percentual) : null,
          juros_percentual_mes: contrato?.juros_percentual_mes != null ? Number(contrato.juros_percentual_mes) : null,
          protesto_dias: contrato?.protesto_dias,
          caucao_valor: contrato?.caucao_valor != null ? Number(contrato.caucao_valor) : null,
          caucao_data: contrato?.caucao_data,
          boleto_envio_dias: contrato?.boleto_envio_dias,
          primeiro_aluguel: contrato?.primeiro_aluguel,
          caucao_parcelada: !!contrato?.caucao_parcelada,
          caucao_parcelas: (contrato?.caucao_parcelas ?? []).map((p: any) => ({ valor: Number(p.valor), data: p.data ?? "", comprovante: p.comprovante ?? null })),
          caucao_comprovante_path: contrato?.caucao_comprovante_path,
        }}
      />
    </>
  );
}
