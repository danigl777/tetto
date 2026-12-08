"use client";

import { useRef, useState } from "react";
import FormInquilino, { type DadosInquilino } from "@/components/FormInquilino";
import { lerContratoComIA } from "@/app/actions/inquilinos";
import { subir } from "@/components/EnviarArquivo";
import AnexosNovos, { anexosVazios, type Anexos } from "@/components/AnexosNovos";

export default function NovoInquilino({ iaAtiva, imoveis = [] }: { iaAtiva: boolean; imoveis?: { id: string; endereco: string }[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [dados, setDados] = useState<DadosInquilino>({});
  const [preenchidos, setPreenchidos] = useState<string[]>([]);
  const [alertas, setAlertas] = useState<string[]>([]);
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null);
  const [etapa, setEtapa] = useState<"inicio" | "enviando" | "lendo" | "pronto">("inicio");
  const [erro, setErro] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  const [anexos, setAnexos] = useState<Anexos>(anexosVazios);

  async function aoEscolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo) return;
    setErro(null);
    setAlertas([]);
    setNomeArquivo(arquivo.name);
    try {
      setEtapa("enviando");
      const path = await subir(arquivo, "contratos");
      if (!iaAtiva) {
        setDados((d) => ({ ...d, contrato_path: path }));
        setEtapa("pronto");
        return;
      }
      setEtapa("lendo");
      const r = await lerContratoComIA(path);
      if (!r.ok) {
        // mesmo sem IA, o arquivo fica anexado ao contrato ao salvar
        setDados((d) => ({ ...d, contrato_path: path }));
        setVersao((v) => v + 1);
        setErro(r.erro);
        setEtapa("pronto");
        return;
      }
      const x = r.dados;
      const novo: DadosInquilino = {
        contrato_path: path,
        nome: x.inquilino_nome || undefined,
        telefone: x.inquilino_telefone || undefined,
        email: x.inquilino_email || undefined,
        documento: x.inquilino_documento || undefined,
        tipo_pessoa: x.inquilino_documento.replace(/\D/g, "").length === 14 ? "pj" : undefined,
        tipo: x.imovel_tipo || undefined,
        endereco: x.imovel_endereco || undefined,
        iptu: x.iptu || undefined,
        valor: x.valor_aluguel > 0 ? x.valor_aluguel : undefined,
        dia_vencimento: x.dia_vencimento >= 1 && x.dia_vencimento <= 31 ? x.dia_vencimento : undefined,
        inicio: /^\d{4}-\d{2}-\d{2}$/.test(x.inicio) ? x.inicio : undefined,
        fim: /^\d{4}-\d{2}-\d{2}$/.test(x.fim) ? x.fim : undefined,
        indice_reajuste: x.indice_reajuste === "IPCA" ? "IPCA" : x.indice_reajuste === "IGP-M" ? "IGP-M" : undefined,
      };
      const campos = Object.entries(novo)
        .filter(([k, v]) => k !== "contrato_path" && v !== undefined)
        .map(([k]) => k);
      const avisos = [...x.alertas];
      setDados(novo);
      setPreenchidos(campos);
      setAlertas(avisos);
      setVersao((v) => v + 1);
      setEtapa("pronto");
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao enviar o contrato.");
      setEtapa("inicio");
    }
  }

  const ocupado = etapa === "enviando" || etapa === "lendo";

  return (
    <>
      <section className="vidro importar" style={{ marginTop: 24 }}>
        <h2>Contrato de locação</h2>
        <p className="sutil" style={{ margin: 0 }}>
          {iaAtiva
            ? "Envie o contrato em PDF ou foto. A IA lê o documento, preenche os campos abaixo e aponta o que você precisa conferir. Nada é salvo antes de você revisar e clicar em Salvar."
            : "Envie o contrato em PDF ou foto. Ele fica anexado ao cadastro quando você clicar em Salvar."}
        </p>
        <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" hidden onChange={aoEscolher} />
        <div style={{ marginTop: 14, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" className="botao ouro pequeno" onClick={() => input.current?.click()} disabled={ocupado}>
            {etapa === "enviando" ? "Enviando…" : etapa === "lendo" ? "A IA está lendo o contrato…" : nomeArquivo ? "Trocar contrato" : "Enviar contrato"}
          </button>
          {nomeArquivo && !ocupado && <span className="sutil">{nomeArquivo}</span>}
        </div>
        {erro && <div className="aviso erro" style={{ marginTop: 14, marginBottom: 0 }}>{erro}</div>}
        {etapa === "pronto" && !erro && !iaAtiva && (
          <div className="aviso ok" style={{ marginTop: 14, marginBottom: 0 }}>Contrato enviado. Agora preencha os campos abaixo e clique em Salvar.</div>
        )}
        {etapa === "pronto" && !erro && iaAtiva && (
          <div className="aviso ok" style={{ marginTop: 14, marginBottom: 0 }}>
            Pronto. Os campos marcados em dourado foram lidos pela IA: confira cada um antes de salvar.
            {alertas.length > 0 && (
              <>
                <br /><b>Pontos para conferir:</b>
                <ul>{alertas.map((a, i) => <li key={i}>{a}</li>)}</ul>
              </>
            )}
          </div>
        )}
      </section>
      <FormInquilino key={versao} d={dados} preenchidosIA={preenchidos} imoveis={imoveis}>
        <AnexosNovos valor={anexos} mudar={setAnexos} />
      </FormInquilino>
    </>
  );
}
