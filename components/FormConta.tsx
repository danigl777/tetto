"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Janela from "@/components/Janela";
import { anexarArquivoConta, salvarConta, type DadosConta } from "@/app/actions/contas";
import { subir } from "@/components/EnviarArquivo";
import { nomeDoMes } from "@/lib/financeiro";
import { CATEGORIAS } from "@/lib/contas";

export type Inq = { id: string; nome: string };

const paraTexto = (v?: number) => (v ? v.toFixed(2).replace(".", ",") : "");
const paraNumero = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));

export default function FormConta({ inicial, inquilinos, fechar, hoje, mes }: { inicial?: DadosConta; inquilinos: Inq[]; fechar: () => void; hoje: string; mes?: string }) {
  const router = useRouter();
  const [origem, setOrigem] = useState<DadosConta["origem"]>(inicial?.origem ?? "proprietaria");
  const [inquilinoId, setInquilinoId] = useState(inicial?.inquilinoId ?? "");
  const [descricao, setDescricao] = useState(inicial?.descricao ?? "");
  const [categoria, setCategoria] = useState(inicial?.categoria ?? "");
  const [valor, setValor] = useState(paraTexto(inicial?.valor));
  const [vencimento, setVencimento] = useState(inicial?.vencimento ?? hoje);
  const [repete, setRepete] = useState(inicial?.repeteMensal ?? false);
  const [fim, setFim] = useState(inicial?.fim ?? "");
  const [obs, setObs] = useState(inicial?.obs ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const [arquivos, setArquivos] = useState<File[]>([]);
  const seletor = useRef<HTMLInputElement>(null);
  // conta nova: o arquivo fica no mês do vencimento; editando: no mês que está aberto na tela
  const mesArquivo = mes ?? vencimento.slice(0, 7);
  const nomeMesArquivo = /^\d{4}-\d{2}$/.test(mesArquivo) ? nomeDoMes({ ano: Number(mesArquivo.slice(0, 4)), mes: Number(mesArquivo.slice(5, 7)) }).toLowerCase() : "";

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await salvarConta({
        id: inicial?.id,
        origem,
        inquilinoId: inquilinoId || null,
        descricao,
        categoria,
        valor: paraNumero(valor),
        vencimento,
        repeteMensal: repete,
        fim: fim || null,
        obs,
      });
      if ("erro" in r && r.erro) return setErro(r.erro);
      const id = r.ok ? r.id ?? inicial?.id : undefined;
      try {
        for (const f of arquivos) {
          if (!id) break;
          const path = await subir(f, "contas");
          const a = await anexarArquivoConta(id, mesArquivo, path, f.name);
          if ("erro" in a && a.erro) throw new Error(a.erro);
        }
      } catch (err) {
        router.refresh();
        return setErro(`A conta foi salva, mas o arquivo não foi anexado: ${err instanceof Error ? err.message : "erro"}`);
      }
      fechar();
      router.refresh();
    });
  }

  return (
    <Janela titulo={inicial?.id ? "Editar conta" : "Nova conta"} rotulo="Contas" fechar={fechar} travada={pendente}>
      <form onSubmit={salvar}>
        <div className="campo">
          <label>Quem paga</label>
          <div className="escolha-dupla">
            <button type="button" className={origem === "proprietaria" ? "ativo" : ""} onClick={() => setOrigem("proprietaria")}>Eu pago</button>
            <button type="button" className={origem === "inquilino" ? "ativo" : ""} onClick={() => setOrigem("inquilino")}>O inquilino paga</button>
          </div>
          {origem === "inquilino" && <span className="sutil" style={{ fontSize: 14 }}>Para acompanhar se o inquilino pagou (ex.: IPTU, condomínio, luz).</span>}
        </div>
        <div className="campo">
          <label htmlFor="ct-inq">Inquilino{origem === "proprietaria" ? " (opcional)" : ""}</label>
          <select id="ct-inq" value={inquilinoId} onChange={(e) => setInquilinoId(e.target.value)}>
            <option value="">{origem === "proprietaria" ? "Nenhum / geral" : "Escolha…"}</option>
            {inquilinos.map((i) => (
              <option key={i.id} value={i.id}>{i.nome}</option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="ct-desc">Descrição</label>
          <input id="ct-desc" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: IPTU do galpão" required />
        </div>
        <div className="campo">
          <label htmlFor="ct-cat">Categoria</label>
          <input id="ct-cat" list="ct-categorias" value={categoria} onChange={(e) => setCategoria(e.target.value)} placeholder="Escolha ou escreva" />
          <datalist id="ct-categorias">
            {CATEGORIAS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <div className="duas-colunas">
          <div className="campo">
            <label htmlFor="ct-valor">Valor (R$)</label>
            <input id="ct-valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} required />
          </div>
          <div className="campo">
            <label htmlFor="ct-venc">{repete ? "Primeiro vencimento" : "Vencimento"}</label>
            <input id="ct-venc" type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} required />
          </div>
        </div>
        <label className="marcar" style={{ marginBottom: 14 }}>
          <input type="checkbox" checked={repete} onChange={(e) => setRepete(e.target.checked)} /> Repete todo mês
        </label>
        {repete && (
          <div className="campo">
            <label htmlFor="ct-fim">Até quando (opcional)</label>
            <input id="ct-fim" type="date" value={fim} onChange={(e) => setFim(e.target.value)} />
            <span className="sutil" style={{ fontSize: 14 }}>Deixe vazio para repetir sem data para acabar. Se o valor variar (água, luz), informe o valor certo na hora de marcar como paga.</span>
          </div>
        )}
        <div className="campo">
          <label>Boleto ou nota (opcional)</label>
          <input
            ref={seletor}
            type="file"
            accept="application/pdf,image/*"
            multiple
            hidden
            onChange={(e) => {
              const novos = Array.from(e.target.files ?? []);
              e.target.value = "";
              setArquivos((a) => [...a, ...novos]);
            }}
          />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button type="button" className="botao secundario pequeno" onClick={() => seletor.current?.click()}>Anexar arquivo</button>
            {arquivos.map((f, i) => (
              <span key={i} className="anexo-chip">
                {f.name}
                <button type="button" aria-label="Tirar" onClick={() => setArquivos((a) => a.filter((_, k) => k !== i))}>×</button>
              </span>
            ))}
          </div>
          {nomeMesArquivo && <span className="sutil" style={{ fontSize: 14 }}>Fica guardado em {nomeMesArquivo}.{repete ? " Nos outros meses, anexe pelo botão no cartão da conta." : ""}</span>}
        </div>
        <div className="campo">
          <label htmlFor="ct-obs">Observação (opcional)</label>
          <input id="ct-obs" value={obs} onChange={(e) => setObs(e.target.value)} />
        </div>
        {erro && <div className="aviso erro">{erro}</div>}
        <div className="janela-acoes">
          <button type="button" className="botao secundario pequeno" onClick={fechar} disabled={pendente}>Cancelar</button>
          <button className="botao pequeno" disabled={pendente}>{pendente ? "Salvando…" : "Salvar"}</button>
        </div>
      </form>
    </Janela>
  );
}

export function NovaConta({ inquilinos, hoje }: { inquilinos: Inq[]; hoje: string }) {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <button type="button" className="botao pequeno" onClick={() => setAberta(true)}>+ Nova conta</button>
      {aberta && <FormConta inquilinos={inquilinos} hoje={hoje} fechar={() => setAberta(false)} />}
    </>
  );
}
