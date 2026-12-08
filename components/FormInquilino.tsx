"use client";

import Link from "next/link";
import { useActionState } from "react";
import { salvarInquilino } from "@/app/actions/inquilinos";

export type DadosInquilino = {
  contrato_path?: string;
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

function Campo(props: { nome: string; rotulo: string; valor?: string | number | null; tipo?: string; obrigatorio?: boolean; dica?: string; inputMode?: "numeric" | "decimal" | "tel" | "email"; ia?: boolean }) {
  return (
    <div className={props.ia ? "campo ia" : "campo"}>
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

export default function FormInquilino({ d = {}, preenchidosIA = [], children }: { d?: DadosInquilino; preenchidosIA?: string[]; children?: React.ReactNode }) {
  const ia = (campo: string) => preenchidosIA.includes(campo);
  const [estado, acao, pendente] = useActionState(salvarInquilino, undefined);
  const valorBR = d.valor != null ? d.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "";
  const voltar = d.inquilino_id ? `/inquilinos/${d.inquilino_id}` : "/inquilinos";

  return (
    <form action={acao} className="form-grade">
      <input type="hidden" name="inquilino_id" value={d.inquilino_id ?? ""} />
      <input type="hidden" name="imovel_id" value={d.imovel_id ?? ""} />
      <input type="hidden" name="contrato_id" value={d.contrato_id ?? ""} />
      <input type="hidden" name="contrato_path" value={d.contrato_path ?? ""} />

      {estado?.erro && <div className="aviso erro" role="alert" style={{ gridColumn: "1 / -1" }}>{estado.erro}</div>}

      <section className="vidro bloco">
        <h2 className="rotulo legenda">Inquilino</h2>
        <Campo nome="nome" rotulo="Nome ou razão social" valor={d.nome} obrigatorio ia={ia("nome")} />
        <Campo nome="telefone" rotulo="Telefone com WhatsApp" valor={d.telefone} tipo="tel" dica="(11) 99999-9999" inputMode="tel" ia={ia("telefone")} />
        <Campo nome="email" rotulo="E-mail" valor={d.email} tipo="email" dica="inquilino@email.com" ia={ia("email")} />
      </section>

      <section className="vidro bloco">
        <h2 className="rotulo legenda">Imóvel</h2>
        <Campo nome="imovel_nome" rotulo="Nome do imóvel" valor={d.imovel_nome} obrigatorio dica="Ex.: Apto 302" ia={ia("imovel_nome")} />
        <div className={ia("tipo") ? "campo ia" : "campo"}>
          <label htmlFor="tipo">Tipo</label>
          <select id="tipo" name="tipo" defaultValue={d.tipo ?? ""}>
            <option value="">Escolha</option>
            {TIPOS.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        <Campo nome="endereco" rotulo="Endereço" valor={d.endereco} ia={ia("endereco")} />
        <Campo nome="iptu" rotulo="Inscrição do IPTU" valor={d.iptu} ia={ia("iptu")} />
        <Campo nome="site_condominio" rotulo="Site do condomínio" valor={d.site_condominio} tipo="url" dica="https://" ia={ia("site_condominio")} />
      </section>

      <section className="vidro bloco">
        <h2 className="rotulo legenda">Contrato</h2>
        <Campo nome="valor" rotulo="Valor do aluguel (R$)" valor={valorBR} obrigatorio dica="2.480,00" inputMode="decimal" ia={ia("valor")} />
        <Campo nome="dia_vencimento" rotulo="Dia do vencimento" valor={d.dia_vencimento} tipo="number" obrigatorio dica="10" inputMode="numeric" ia={ia("dia_vencimento")} />
        <Campo nome="inicio" rotulo="Início" valor={d.inicio} tipo="date" obrigatorio ia={ia("inicio")} />
        <Campo nome="fim" rotulo="Fim" valor={d.fim} tipo="date" ia={ia("fim")} />
        <div className={ia("indice_reajuste") ? "campo ia" : "campo"}>
          <label htmlFor="indice_reajuste">Índice de reajuste</label>
          <select id="indice_reajuste" name="indice_reajuste" defaultValue={d.indice_reajuste ?? "IGP-M"}>
            <option>IGP-M</option>
            <option>IPCA</option>
          </select>
        </div>
      </section>

      {children}

      <div className="acoes-form">
        <Link href={voltar} className="botao secundario">Cancelar</Link>
        <button className="botao" disabled={pendente}>{pendente ? "Salvando…" : "Salvar"}</button>
      </div>
    </form>
  );
}
