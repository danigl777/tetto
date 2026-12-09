"use client";

import Link from "next/link";
import { EscolherContas, type ContaOpcao } from "@/components/ComposicaoBoleto";
import { startTransition, useActionState, useState } from "react";
import { salvarInquilino } from "@/app/actions/inquilinos";
import { subir } from "@/components/EnviarArquivo";
import { formatarDoc } from "@/lib/mascaras";
import ConferirCnpj from "@/components/ConferirCnpj";

export type DadosInquilino = {
  contrato_path?: string;
  inquilino_id?: string;
  imovel_id?: string;
  contrato_id?: string;
  // inquilino
  tipo_pessoa?: "pf" | "pj";
  nome?: string;
  documento?: string | null;
  telefone?: string | null;
  email?: string | null;
  rep_nome?: string | null;
  rep_cpf?: string | null;
  rep_endereco?: string | null;
  // imóvel
  endereco?: string | null;
  tipo?: string | null;
  iptu?: string | null;
  site_prefeitura?: string | null;
  em_condominio?: boolean;
  site_condominio?: string | null;
  // contrato
  valor?: number;
  dia_vencimento?: number;
  inicio?: string;
  fim?: string | null;
  indice_reajuste?: string;
  reajuste_valor?: number | null;
  contas_reembolso?: ContaOpcao[];
  forma_pagamento?: "boleto" | "transferencia";
  dados_bancarios?: string | null;
  multa_percentual?: number | null;
  juros_percentual_mes?: number | null;
  protesto_dias?: number | null;
  caucao_valor?: number | null;
  caucao_data?: string | null;
  boleto_envio_dias?: number | null;
  primeiro_aluguel?: string | null;
  caucao_parcelada?: boolean;
  caucao_parcelas?: { valor: number; data: string; comprovante?: string | null }[];
  caucao_comprovante_path?: string | null;
};

type Parcela = { valor: string; data: string; comprovante?: string; comprovanteNome?: string };

function EnviarComprovante({ atual, nome, aoEnviar }: { atual?: string | null; nome?: string; aoEnviar: (path: string, nome: string) => void }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <span className="comprovante">
      <label className="link">
        {enviando ? "Enviando…" : atual ? "Trocar comprovante" : "+ Comprovante"}
        <input
          type="file"
          accept="application/pdf,image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setErro(null);
            setEnviando(true);
            try {
              aoEnviar(await subir(f, "caucao"), f.name);
            } catch (err) {
              setErro(err instanceof Error ? err.message : "Erro ao enviar.");
            } finally {
              setEnviando(false);
            }
          }}
        />
      </label>
      {atual && <span className="sutil"> {nome ?? "anexado"}</span>}
      {erro && <span className="aviso erro" style={{ display: "block", marginTop: 6 }}>{erro}</span>}
    </span>
  );
}

const TIPOS = ["Apartamento", "Casa", "Sala comercial", "Studio", "Galpão", "Loja", "Outro"];

const num = (v?: number | null) => (v != null ? v.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "");
const pct = (v?: number | null) => (v != null ? String(v).replace(".", ",") : "");

type CampoProps = {
  nome: string;
  rotulo: string;
  valor?: string | number | null;
  tipo?: string;
  obrigatorio?: boolean;
  dica?: string;
  inputMode?: "numeric" | "decimal" | "tel" | "email" | "url";
  ia?: boolean;
  onChange?: (v: string) => void;
  mascara?: "cpf" | "cnpj";
};

function Campo(p: CampoProps) {
  return (
    <div className={p.ia ? "campo ia" : "campo"}>
      <label htmlFor={p.nome}>{p.rotulo}{p.obrigatorio ? " *" : ""}</label>
      <input
        id={p.nome}
        name={p.nome}
        type={p.tipo ?? "text"}
        defaultValue={p.mascara ? formatarDoc(String(p.valor ?? ""), p.mascara) : p.valor ?? ""}
        maxLength={p.mascara === "cpf" ? 14 : p.mascara === "cnpj" ? 18 : undefined}
        onInput={p.mascara ? (e) => { e.currentTarget.value = formatarDoc(e.currentTarget.value, p.mascara); } : undefined}
        required={p.obrigatorio}
        placeholder={p.dica}
        inputMode={p.inputMode}
        onChange={p.onChange ? (e) => p.onChange!(e.target.value) : undefined}
      />
    </div>
  );
}

function Escolha<T extends string>({ nome, valor, opcoes, mudar }: { nome: string; valor: T; opcoes: [T, string][]; mudar: (v: T) => void }) {
  return (
    <div className="segmentos" role="radiogroup">
      <input type="hidden" name={nome} value={valor} />
      {opcoes.map(([v, r]) => (
        <button key={v} type="button" role="radio" aria-checked={valor === v} className={valor === v ? "ativo" : ""} onClick={() => mudar(v)}>
          {r}
        </button>
      ))}
    </div>
  );
}

export function instrucoesBoleto(multa: string, juros: string, protesto: string) {
  const partes: string[] = [];
  const m = multa.trim(), j = juros.trim(), p = protesto.trim();
  if (m && Number(m.replace(",", ".")) > 0) partes.push(`multa de ${m}%`);
  if (j && Number(j.replace(",", ".")) > 0) partes.push(`juros de ${j}% ao mês (pro rata die)`);
  const linhas: string[] = [];
  if (partes.length) linhas.push(`Após o vencimento, cobrar ${partes.join(" e ")}.`);
  if (p && Number(p) > 0) linhas.push(`Sujeito a protesto após ${p} dias corridos do vencimento.`);
  linhas.push("Não receber após 60 dias do vencimento.");
  return linhas.join(" ");
}

export default function FormInquilino({ d = {}, preenchidosIA = [], children, imoveis = [] }: { d?: DadosInquilino; preenchidosIA?: string[]; children?: React.ReactNode; imoveis?: { id: string; endereco: string }[] }) {
  const [estado, acao, pendente] = useActionState(salvarInquilino, undefined);
  const ia = (campo: string) => preenchidosIA.includes(campo);
  const [reembolsos, setReembolsos] = useState<string[]>((d.contas_reembolso ?? []).filter((c) => c.marcada).map((c) => c.id));
  const voltar = d.inquilino_id ? `/inquilinos/${d.inquilino_id}` : "/inquilinos";

  const [pessoa, setPessoa] = useState<"pf" | "pj">(d.tipo_pessoa ?? "pf");
  const [condominio, setCondominio] = useState<"sim" | "nao">(d.em_condominio ? "sim" : "nao");
  const [forma, setForma] = useState<"boleto" | "transferencia">(d.forma_pagamento ?? "boleto");
  const [multa, setMulta] = useState(pct(d.multa_percentual));
  const [juros, setJuros] = useState(pct(d.juros_percentual_mes));
  const [protesto, setProtesto] = useState(d.protesto_dias != null ? String(d.protesto_dias) : "");
  const [copiado, setCopiado] = useState(false);
  const podeCompartilhar = !d.inquilino_id && imoveis.length > 0;
  const [qualImovel, setQualImovel] = useState<"novo" | "existente">("novo");
  const existente = podeCompartilhar && qualImovel === "existente";
  const [envioDias, setEnvioDias] = useState(String(d.boleto_envio_dias ?? 10));
  const [parcelada, setParcelada] = useState<"sim" | "nao">(d.caucao_parcelada ? "sim" : "nao");
  const [parcelas, setParcelas] = useState<Parcela[]>(
    d.caucao_parcelas?.length ? d.caucao_parcelas.map((p) => ({ valor: num(p.valor), data: p.data, comprovante: p.comprovante ?? undefined })) : [{ valor: "", data: "" }, { valor: "", data: "" }],
  );
  const [comprovante, setComprovante] = useState<{ path: string; nome?: string } | null>(d.caucao_comprovante_path ? { path: d.caucao_comprovante_path } : null);
  const mudarParcela = (i: number, campo: keyof Parcela, v: string) => setParcelas((ps) => ps.map((p, j) => (j === i ? { ...p, [campo]: v } : p)));
  const totalParcelas = parcelas.reduce((t, p) => {
    const n = Number(p.valor.replace(/\./g, "").replace(",", "."));
    return t + (Number.isFinite(n) ? n : 0);
  }, 0);
  const instrucoes = instrucoesBoleto(multa, juros, protesto);
  // no computador o formulário fica em duas partes para caber na tela sem rolar
  const [parte, setParte] = useState<1 | 2>(1);

  return (
    <form
      className="form-grade"
      data-parte={parte}
      onInvalidCapture={(e) => {
        // campo obrigatório escondido na outra parte: mostra a parte certa
        const alvo = e.target as HTMLElement;
        if (alvo.closest(".parte-1")) setParte(1);
        else if (alvo.closest(".parte-2")) setParte(2);
      }}
      onSubmit={(e) => {
        // envia sem limpar o formulário: se der erro, nada do que foi digitado se perde
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        startTransition(() => acao(dados));
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
    >
      <input type="hidden" name="inquilino_id" value={d.inquilino_id ?? ""} />
      <input type="hidden" name="imovel_id" value={d.imovel_id ?? ""} />
      <input type="hidden" name="contrato_id" value={d.contrato_id ?? ""} />
      <input type="hidden" name="contrato_path" value={d.contrato_path ?? ""} />

      {estado?.erro && <div className="aviso erro" role="alert">{estado.erro}</div>}

      <div className="partes-form" role="tablist">
        <button type="button" className={parte === 1 ? "ativo" : ""} onClick={() => setParte(1)}>1. Inquilino, imóvel e contrato</button>
        <button type="button" className={parte === 2 ? "ativo" : ""} onClick={() => setParte(2)}>2. Pagamento, caução e documentos</button>
      </div>

      <section className="vidro bloco parte-1 bloco-pessoa">
        <h2 className="rotulo legenda">Inquilino</h2>
        <Escolha nome="tipo_pessoa" valor={pessoa} mudar={setPessoa} opcoes={[["pf", "Pessoa física"], ["pj", "Pessoa jurídica"]]} />
        <Campo nome="nome" rotulo={pessoa === "pj" ? "Razão social" : "Nome completo"} valor={d.nome} obrigatorio ia={ia("nome")} />
        <Campo key={pessoa} nome="documento" rotulo={pessoa === "pj" ? "CNPJ" : "CPF"} valor={d.documento} mascara={pessoa === "pj" ? "cnpj" : "cpf"} dica={pessoa === "pj" ? "00.000.000/0000-00" : "000.000.000-00"} inputMode="numeric" ia={ia("documento")} />
        {pessoa === "pj" && <ConferirCnpj docId="documento" nomeId="nome" />}
        <Campo nome="telefone" rotulo="Telefone com WhatsApp" valor={d.telefone} tipo="tel" dica="(11) 99999-9999" inputMode="tel" ia={ia("telefone")} />
        <Campo nome="email" rotulo="E-mail" valor={d.email} tipo="email" dica="inquilino@email.com" ia={ia("email")} />
        {pessoa === "pj" && (
          <div className="subbloco">
            <h3 className="rotulo legenda">Representante legal</h3>
            <Campo nome="rep_nome" rotulo="Nome completo" valor={d.rep_nome} />
            <Campo nome="rep_cpf" rotulo="CPF" valor={d.rep_cpf} mascara="cpf" dica="000.000.000-00" inputMode="numeric" />
            <Campo nome="rep_endereco" rotulo="Endereço residencial" valor={d.rep_endereco} />
          </div>
        )}
      </section>

      <section className="vidro bloco parte-1">
        <h2 className="rotulo legenda">Imóvel</h2>
        {podeCompartilhar && (
          <div className="campo">
            <label>Este imóvel já está cadastrado?</label>
            <Escolha nome="qual_imovel" valor={qualImovel} mudar={setQualImovel} opcoes={[["novo", "Não, é um imóvel novo"], ["existente", "Sim, dividido com outro inquilino"]]} />
          </div>
        )}
        {existente ? (
          <>
            <div className="campo">
              <label htmlFor="imovel_existente">Imóvel</label>
              <select id="imovel_existente" name="imovel_existente" required defaultValue="">
                <option value="" disabled>Escolha o imóvel</option>
                {imoveis.map((i) => <option key={i.id} value={i.id}>{i.endereco}</option>)}
              </select>
            </div>
            <p className="sutil" style={{ margin: "-6px 0 0", fontSize: 14 }}>
              Os dois inquilinos ficam no mesmo imóvel, cada um com o próprio contrato, boleto e recibo. No valor do aluguel, coloque só a parte deste inquilino (ex.: 50%).
            </p>
          </>
        ) : (
        <>
        <Campo nome="endereco" rotulo="Endereço completo" valor={d.endereco} obrigatorio dica="Rua, número, complemento, bairro, cidade" ia={ia("endereco")} />
        <div className={ia("tipo") ? "campo ia" : "campo"}>
          <label htmlFor="tipo">Tipo</label>
          <select id="tipo" name="tipo" defaultValue={d.tipo ?? ""}>
            <option value="">Escolha</option>
            {TIPOS.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        <Campo nome="iptu" rotulo="Inscrição do IPTU" valor={d.iptu} ia={ia("iptu")} />
        <Campo nome="site_prefeitura" rotulo="Site da prefeitura (IPTU)" valor={d.site_prefeitura} tipo="url" dica="https://" />
        <div className="campo">
          <label>Está em condomínio?</label>
          <Escolha nome="em_condominio" valor={condominio} mudar={setCondominio} opcoes={[["sim", "Sim"], ["nao", "Não"]]} />
        </div>
        {condominio === "sim" && <Campo nome="site_condominio" rotulo="Site do condomínio" valor={d.site_condominio} tipo="url" dica="https://" />}
        </>
        )}
      </section>

      <section className="vidro bloco parte-1">
        <h2 className="rotulo legenda">Contrato</h2>
        <Campo nome="valor" rotulo={existente ? "Valor do aluguel deste inquilino (R$)" : "Valor do aluguel (R$)"} valor={num(d.valor)} obrigatorio dica="2.480,00" inputMode="decimal" ia={ia("valor")} />
        <Campo nome="dia_vencimento" rotulo="Dia do vencimento" valor={d.dia_vencimento} tipo="number" obrigatorio dica="10" inputMode="numeric" ia={ia("dia_vencimento")} />
        <Campo nome="inicio" rotulo="Início" valor={d.inicio} tipo="date" obrigatorio ia={ia("inicio")} />
        <Campo nome="fim" rotulo="Fim" valor={d.fim} tipo="date" ia={ia("fim")} />
        <Campo nome="primeiro_aluguel" rotulo="Vencimento do primeiro aluguel" valor={d.primeiro_aluguel} tipo="date" />
        <p className="sutil" style={{ margin: "-6px 0 14px", fontSize: 14 }}>
          Use se houver carência. Antes dessa data, o app não cobra aluguel nem marca atraso.
        </p>
        <div className={ia("indice_reajuste") ? "campo ia" : "campo"}>
          <label htmlFor="indice_reajuste">Índice de reajuste</label>
          <select id="indice_reajuste" name="indice_reajuste" defaultValue={d.indice_reajuste ?? "IGP-M"}>
            <option>IGP-M</option>
            <option>IPCA</option>
          </select>
        </div>
        <Campo nome="reajuste_valor" rotulo="Reajuste já aplicado (R$ por mês)" valor={num(d.reajuste_valor)} dica="ex.: 1.250,00" inputMode="decimal" />
        <p className="sutil" style={{ margin: "-6px 0 14px", fontSize: 14 }}>
          Correção que já entrou no aluguel. Fica separada do valor base e soma no boleto e no recibo.
        </p>
        {d.contas_reembolso && (
          <div className="campo">
            <label>Condomínio e IPTU reembolsados no boleto</label>
            <input type="hidden" name="reembolso_presente" value="1" />
            <EscolherContas contas={d.contas_reembolso} marcadas={reembolsos} mudar={setReembolsos} nome="reembolso_contas" />
            <span className="sutil dica">Nós pagamos a conta e o valor dela entra no boleto do aluguel.</span>
          </div>
        )}
      </section>

      <section className="vidro bloco parte-2">
        <h2 className="rotulo legenda">Pagamento e atraso</h2>
        <div className="campo">
          <label>Forma de pagamento</label>
          <Escolha nome="forma_pagamento" valor={forma} mudar={setForma} opcoes={[["boleto", "Boleto"], ["transferencia", "Transferência bancária"]]} />
        </div>
        {forma === "transferencia" && (
          <div className="campo">
            <label htmlFor="dados_bancarios">Dados para depósito</label>
            <textarea id="dados_bancarios" name="dados_bancarios" rows={3} defaultValue={d.dados_bancarios ?? ""} placeholder="Banco, agência, conta, titular, CPF/CNPJ ou chave Pix" />
          </div>
        )}
        <div className="tres-campos">
          <Campo nome="multa_percentual" rotulo="Multa (%)" valor={multa} dica="2" inputMode="decimal" onChange={setMulta} />
          <Campo nome="juros_percentual_mes" rotulo="Juros ao mês (%)" valor={juros} dica="1" inputMode="decimal" onChange={setJuros} />
          <Campo nome="protesto_dias" rotulo="Protesto após (dias)" valor={protesto} dica="30" inputMode="numeric" onChange={setProtesto} />
        </div>
        {forma === "boleto" && (
          <div className="campo">
            <label htmlFor="boleto_envio_dias">Encaminhar o boleto quantos dias antes do vencimento?</label>
            <input id="boleto_envio_dias" name="boleto_envio_dias" type="number" min={1} max={30} inputMode="numeric" value={envioDias} onChange={(e) => setEnvioDias(e.target.value)} style={{ maxWidth: 140 }} />
            <span className="sutil" style={{ fontSize: 14 }}>
              O Painel avisa você a partir de {Number(envioDias) > 0 ? envioDias : "—"} dias antes de cada vencimento, até você marcar o boleto como enviado.
            </span>
          </div>
        )}
        {forma === "boleto" && (
          <div className="instrucoes">
            <span className="rotulo">Instruções para o boleto</span>
            <p>{instrucoes}</p>
            <button
              type="button"
              className="link"
              onClick={() => navigator.clipboard?.writeText(instrucoes).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 2000); })}
            >
              {copiado ? "Copiado!" : "Copiar texto"}
            </button>
          </div>
        )}
      </section>

      <section className="vidro bloco parte-2">
        <h2 className="rotulo legenda">Caução</h2>
        <div className="campo">
          <label>Foi parcelada?</label>
          <Escolha nome="caucao_parcelada" valor={parcelada} mudar={setParcelada} opcoes={[["nao", "Não"], ["sim", "Sim"]]} />
        </div>
        {parcelada === "nao" ? (
          <>
            <Campo nome="caucao_valor" rotulo="Valor da caução (R$)" valor={num(d.caucao_valor)} dica="7.440,00" inputMode="decimal" />
            <Campo nome="caucao_data" rotulo="Data do pagamento" valor={d.caucao_data} tipo="date" />
            <input type="hidden" name="caucao_comprovante_path" value={comprovante?.path ?? ""} />
            <EnviarComprovante atual={comprovante?.path} nome={comprovante?.nome} aoEnviar={(path, nome) => setComprovante({ path, nome })} />
          </>
        ) : (
          <>
            <input type="hidden" name="caucao_parcelas" value={JSON.stringify(parcelas)} />
            {parcelas.map((p, i) => (
              <div key={i} className="parcela-linha">
                <span className="rotulo">{i + 1}ª</span>
                <div className="campo">
                  <label htmlFor={`parc-v-${i}`}>Valor (R$)</label>
                  <input id={`parc-v-${i}`} inputMode="decimal" placeholder="2.480,00" value={p.valor} onChange={(e) => mudarParcela(i, "valor", e.target.value)} />
                </div>
                <div className="campo">
                  <label htmlFor={`parc-d-${i}`}>Data do pagamento</label>
                  <input id={`parc-d-${i}`} type="date" value={p.data} onChange={(e) => mudarParcela(i, "data", e.target.value)} />
                </div>
                <div className="parcela-comprovante">
                  <EnviarComprovante
                    atual={p.comprovante}
                    nome={p.comprovanteNome}
                    aoEnviar={(path, nome) => setParcelas((ps) => ps.map((x, j) => (j === i ? { ...x, comprovante: path, comprovanteNome: nome } : x)))}
                  />
                </div>
                {parcelas.length > 1 && (
                  <button type="button" className="link sutil" onClick={() => setParcelas((ps) => ps.filter((_, j) => j !== i))} aria-label={`Remover parcela ${i + 1}`}>remover</button>
                )}
              </div>
            ))}
            <div className="topo-acoes">
              <button type="button" className="botao secundario pequeno" onClick={() => setParcelas((ps) => [...ps, { valor: "", data: "" }])}>+ Parcela</button>
              <b>Total: {totalParcelas.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</b>
            </div>
          </>
        )}
      </section>

      {children && <div className="parte-2 parte-anexos">{children}</div>}

      <div className="acoes-form">
        {parte === 1 ? (
          <button type="button" className="botao secundario so-computador" onClick={() => setParte(2)}>Continuar ›</button>
        ) : (
          <button type="button" className="botao secundario so-computador" onClick={() => setParte(1)}>‹ Voltar</button>
        )}
        <Link href={voltar} className="botao secundario">Cancelar</Link>
        <button className="botao" disabled={pendente}>{pendente ? "Salvando…" : "Salvar"}</button>
      </div>
    </form>
  );
}
