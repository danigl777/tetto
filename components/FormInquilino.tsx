"use client";

import Link from "next/link";
import { useActionState } from "react";
import { salvarInquilino } from "@/app/actions/inquilinos";

export type DadosInquilino = {
  inquilino_id?: string;
  imovel_id?: string;
  contrato_id?: string;
  nome?: string;
  telefone?: string | null;
  email?: string | null;
  imovel_nome?: string;
  tipo?: string | null;
  endereco?: string | null;
  iptu?: string | null;
  site_condominio?: string | null;
  valor?: number;
  dia_vencimento?: number;
  inicio?: string;
  fim?: string | null;
  indice_reajuste?: string;
};

const TIPOS = ["Apartamento", "Casa", "Sala comercial", "Studio", "Galpão", "Loja", "Outro"];

function Campo(props: { nome: string; rotulo: string; valor?: string | number | null; tipo?: string; obrigatorio?: boolean; dica?: string; inputMode?: "numeric" | "decimal" | "tel" | "email" }) {
  return (
    <div className="campo">
      <label htmlFor={props.nome}>{props.rotulo}{props.obrigatorio ? " *" : ""}</label>
      <input
        id={props.nome}
        name={props.nome}
        type={props.tipo ?? "text"}
        defaultValue={props.valor ?? ""}
        required={props.obrigatorio}
        placeholder={props.dica}
        inputMode={props.inputMode}
      />
    </div>
  );
}

export default function FormInquilino({ d = {} }: { d?: DadosInquilino }) {
  const [estado, acao, pendente] = useActionState(salvarInquilino, undefined);
  const valorBR = d.valor != null ? d.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "";
  const voltar = d.inquilino_id ? `/inquilinos/${d.inquilino_id}` : "/inquilinos";

  return (
    <form action={acao} className="form-grade">
      <input type="hidden" name="inquilino_id" value={d.inquilino_id ?? ""} />
      <input type="hidden" name="imovel_id" value={d.imovel_id ?? ""} />
      <input type="hidden" name="contrato_id" value={d.contrato_id ?? ""} />

      {estado?.erro && <div className="aviso erro" role="alert" style={{ gridColumn: "1 / -1" }}>{estado.erro}</div>}

      <fieldset className="vidro bloco">
        <legend className="rotulo">Inquilino</legend>
        <Campo nome="nome" rotulo="Nome ou razão social" valor={d.nome} obrigatorio />
        <Campo nome="telefone" rotulo="Telefone com WhatsApp" valor={d.telefone} tipo="tel" dica="(11) 99999-9999" inputMode="tel" />
        <Campo nome="email" rotulo="E-mail" valor={d.email} tipo="email" dica="inquilino@email.com" />
      </fieldset>

      <fieldset className="vidro bloco">
        <legend className="rotulo">Imóvel</legend>
        <Campo nome="imovel_nome" rotulo="Nome do imóvel" valor={d.imovel_nome} obrigatorio dica="Ex.: Apto 302" />
        <div className="campo">
          <label htmlFor="tipo">Tipo</label>
          <select id="tipo" name="tipo" defaultValue={d.tipo ?? ""}>
            <option value="">Escolha</option>
            {TIPOS.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        <Campo nome="endereco" rotulo="Endereço" valor={d.endereco} />
        <Campo nome="iptu" rotulo="Inscrição do IPTU" valor={d.iptu} />
        <Campo nome="site_condominio" rotulo="Site do condomínio" valor={d.site_condominio} tipo="url" dica="https://" />
      </fieldset>

      <fieldset className="vidro bloco">
        <legend className="rotulo">Contrato</legend>
        <Campo nome="valor" rotulo="Valor do aluguel (R$)" valor={valorBR} obrigatorio dica="2.480,00" inputMode="decimal" />
        <Campo nome="dia_vencimento" rotulo="Dia do vencimento" valor={d.dia_vencimento} tipo="number" obrigatorio dica="10" inputMode="numeric" />
        <Campo nome="inicio" rotulo="Início" valor={d.inicio} tipo="date" obrigatorio />
        <Campo nome="fim" rotulo="Fim" valor={d.fim} tipo="date" />
        <div className="campo">
          <label htmlFor="indice_reajuste">Índice de reajuste</label>
          <select id="indice_reajuste" name="indice_reajuste" defaultValue={d.indice_reajuste ?? "IGP-M"}>
            <option>IGP-M</option>
            <option>IPCA</option>
          </select>
        </div>
      </fieldset>

      <div className="acoes-form">
        <Link href={voltar} className="botao secundario">Cancelar</Link>
        <button className="botao" disabled={pendente}>{pendente ? "Salvando…" : "Salvar"}</button>
      </div>
    </form>
  );
}
