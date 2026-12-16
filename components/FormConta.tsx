"use client";

import { useRef, useState, useTransition } from "react";
import Janela from "@/components/Janela";
import { anexarArquivoConta, salvarConta, type DadosConta } from "@/app/actions/contas";
import { subir } from "@/components/EnviarArquivo";
import { nomeDoMes } from "@/lib/financeiro";
import { CATEGORIAS, sugerirGalpao, type GalpaoOpcao } from "@/lib/contas";

export type Inq = GalpaoOpcao;

const paraTexto = (v?: number) => (v ? v.toFixed(2).replace(".", ",") : "");
const paraNumero = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));

export default function FormConta({ inicial, galpoes, galpaoFixo, fechar, hoje, mes, titulo, rotuloJanela }: { inicial?: DadosConta; galpoes: Inq[]; galpaoFixo?: string; fechar: () => void; hoje: string; mes?: string; titulo?: string; rotuloJanela?: string }) {
  const origem = "proprietaria" as const;
  const inquilinoId = inicial?.inquilinoId ?? "";
  const [escolhido, setEscolhido] = useState<string | null>(inicial?.imovelId ?? galpaoFixo ?? null);
  const [descricao, setDescricao] = useState(inicial?.descricao ?? "");
  const [obs, setObs] = useState(inicial?.obs ?? "");
  // enquanto você não escolhe, o galpão é sugerido pelas palavras da descrição e da observação
  const sugerido = escolhido === null ? sugerirGalpao(`${descricao} ${obs}`, galpoes) : null;
  const imovelId = escolhido ?? sugerido ?? "";
  const [categoria, setCategoria] = useState(inicial?.categoria ?? "");
  const [reembolso, setReembolso] = useState(!!inicial?.reembolso);
  const inquilinoDoGalpao = galpoes.find((g) => g.id === imovelId)?.inquilino ?? null;
  const [valor, setValor] = useState(paraTexto(inicial?.valor));
  const [vencimento, setVencimento] = useState(inicial?.vencimento ?? hoje);
  const [modo, setModo] = useState<"uma" | "mensal" | "parcelado">(inicial?.parcelas ? "parcelado" : inicial?.repeteMensal ? "mensal" : "uma");
  const [parcelas, setParcelas] = useState(String(inicial?.parcelas ?? 3));
  const repete = modo !== "uma";
  const [fim, setFim] = useState(inicial?.fim ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const [arquivos, setArquivos] = useState<File[]>([]);
  // se a conta já foi criada e só o anexo falhou, salvar de novo atualiza em vez de duplicar
  const [idSalvo, setIdSalvo] = useState<string | undefined>(inicial?.id);
  const seletor = useRef<HTMLInputElement>(null);
  // conta nova: o arquivo fica no mês do vencimento; editando: no mês que está aberto na tela
  const mesArquivo = mes ?? vencimento.slice(0, 7);
  const nomeMesArquivo = /^\d{4}-\d{2}$/.test(mesArquivo) ? nomeDoMes({ ano: Number(mesArquivo.slice(0, 4)), mes: Number(mesArquivo.slice(5, 7)) }).toLowerCase() : "";

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await salvarConta({
        id: idSalvo,
        origem,
        inquilinoId: inquilinoId || null,
        imovelId: imovelId || null,
        descricao,
        categoria,
        valor: paraNumero(valor),
        vencimento,
        repeteMensal: modo === "mensal",
        fim: modo === "mensal" ? fim || null : null,
        parcelas: modo === "parcelado" ? Number(parcelas) : null,
        obs,
        reembolso: reembolso && !!inquilinoDoGalpao,
      });
      if ("erro" in r && r.erro) return setErro(r.erro);
      const id = r.ok ? r.id ?? idSalvo : undefined;
      if (id) setIdSalvo(id);
      try {
        for (const f of arquivos) {
          if (!id) break;
          const path = await subir(f, "contas");
          const a = await anexarArquivoConta(id, mesArquivo, path, f.name);
          if ("erro" in a && a.erro) throw new Error(a.erro);
          setArquivos((lista) => lista.filter((x) => x !== f));
        }
      } catch (err) {
        return setErro(`A conta foi salva, mas o arquivo não foi anexado: ${err instanceof Error ? err.message : "erro"}`);
      }
      fechar();
    });
  }

  return (
    <Janela titulo={titulo ?? (inicial?.id ? "Editar conta" : "Nova conta")} rotulo={rotuloJanela ?? "Contas"} fechar={fechar} travada={pendente}>
      <form onSubmit={salvar}>
        <div className="grade-form">
          <div className="campo g2">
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
          <div className="campo">
            <label htmlFor="ct-valor">Valor (R$)</label>
            <input id="ct-valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} required />
          </div>
          <div className="campo">
            <label htmlFor="ct-venc">{modo === "parcelado" ? "1ª parcela vence" : repete ? "1º vencimento" : "Vencimento"}</label>
            <input id="ct-venc" type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} required />
          </div>
          <div className="campo">
            <label htmlFor="ct-inq">De qual galpão é{sugerido ? <span className="sutil dica"> · sugerido</span> : null}</label>
            <select id="ct-inq" value={imovelId} onChange={(e) => setEscolhido(e.target.value)}>
              <option value="">Nenhum / geral</option>
              {galpoes.map((i) => (
                <option key={i.id} value={i.id}>{i.endereco && !i.endereco.startsWith(i.nome) ? `${i.nome} · ${i.endereco}` : i.nome}</option>
              ))}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="ct-modo">Repetição</label>
            <div className="modo-conta">
              <select id="ct-modo" value={modo} onChange={(e) => setModo(e.target.value as typeof modo)}>
                <option value="uma">Só uma vez</option>
                <option value="mensal">Todo mês</option>
                <option value="parcelado">Parcelado</option>
              </select>
              {modo === "mensal" && (
                <input id="ct-fim" type="date" value={fim} onChange={(e) => setFim(e.target.value)} aria-label="Repete até" title="Até quando (vazio = sem fim)" />
              )}
              {modo === "parcelado" && (
                <input id="ct-parc" type="number" min={2} max={120} value={parcelas} onChange={(e) => setParcelas(e.target.value)} aria-label="Número de parcelas" title="Número de parcelas" />
              )}
            </div>
            <span className="sutil dica">
              {modo === "mensal" ? "Até quando (vazio = sem fim)" : modo === "parcelado" ? `Em ${Number(parcelas) || 0}x: aparece "1 de ${Number(parcelas) || 0}", "2 de ${Number(parcelas) || 0}"…` : "IPTU e condomínio: escolha Todo mês"}
            </span>
          </div>
          {inquilinoDoGalpao && (
            <label className="campo g3 marcar reembolso-conta">
              <input type="checkbox" checked={reembolso} onChange={(e) => setReembolso(e.target.checked)} />
              <span>
                <b>{inquilinoDoGalpao.nome}</b> reembolsa esta conta junto com o aluguel
                <span className="sutil dica"> · nós pagamos e o valor entra no boleto dele (e no PIS/COFINS)</span>
              </span>
            </label>
          )}
          <div className="campo g2">
            <label htmlFor="ct-obs">Observação (opcional)</label>
            <input id="ct-obs" value={obs} onChange={(e) => setObs(e.target.value)} />
          </div>
          <div className="campo g3">
            <label>Boleto ou nota (opcional){nomeMesArquivo ? <span className="sutil dica"> · fica em {nomeMesArquivo}</span> : null}</label>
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
          </div>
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

export function NovaConta({ galpoes, hoje, galpaoFixo, rotulo = "+ Nova conta", classe = "botao pequeno", titulo, rotuloJanela }: { galpoes: Inq[]; hoje: string; galpaoFixo?: string; rotulo?: string; classe?: string; titulo?: string; rotuloJanela?: string }) {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <button type="button" className={classe} onClick={() => setAberta(true)}>{rotulo}</button>
      {aberta && <FormConta galpoes={galpoes} galpaoFixo={galpaoFixo} hoje={hoje} titulo={titulo} rotuloJanela={rotuloJanela} fechar={() => setAberta(false)} />}
    </>
  );
}
