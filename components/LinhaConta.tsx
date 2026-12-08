"use client";

import { useRef, useState, useTransition } from "react";
import Janela from "@/components/Janela";
import Ver from "@/components/Ver";
import FormConta, { type Inq } from "@/components/FormConta";
import { subir } from "@/components/EnviarArquivo";
import { anexarArquivoConta, desfazerPagamento, encerrarConta, pagarConta, removerArquivoConta, type DadosConta } from "@/app/actions/contas";
import { brl, dataBR, nomeCurto } from "@/lib/formatar";

export type DadosLinhaConta = {
  mesRef?: string; // vencimento de outro mês, pago no mês que está na tela
  conta: DadosConta & { id: string };
  inquilino: string | null;
  reembolsoDe?: string | null; // inquilino que reembolsa no boleto
  parcela?: { k: number; n: number } | null;
  vencimento: string;
  situacao: "pago" | "atrasado" | "aberto";
  pago: { valor: number; em: string; comprovanteUrl: string | null } | null;
  arquivos: { id: string; nome: string; url: string | null }[];
};

const SELOS = { pago: ["ok", "Pago"], atrasado: ["atraso", "Atrasado"], aberto: ["aberto", "Em aberto"] } as const;

export default function LinhaConta({ d, mes, hoje, galpoes }: { d: DadosLinhaConta; mes: string; hoje: string; galpoes: Inq[] }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [pagando, setPagando] = useState(false);
  const [editando, setEditando] = useState(false);
  const c = d.conta;
  const [selo, rotulo] = SELOS[d.situacao];
  const doInquilino = c.origem === "inquilino";
  const [enviando, setEnviando] = useState(false);
  const seletor = useRef<HTMLInputElement>(null);

  async function anexar(e: React.ChangeEvent<HTMLInputElement>) {
    const lista = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!lista.length) return;
    setErro(null);
    setEnviando(true);
    try {
      for (const f of lista) {
        const path = await subir(f, "contas");
        const r = await anexarArquivoConta(c.id, mes, path, f.name);
        if ("erro" in r && r.erro) throw new Error(r.erro);
      }
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao enviar.");
    } finally {
      setEnviando(false);
    }
  }

  function tirarArquivo(id: string, nome: string) {
    if (!window.confirm(`Tirar o arquivo "${nome}"?`)) return;
    iniciar(async () => {
      await removerArquivoConta(id);
    });
  }

  function desfazer() {
    if (!window.confirm("Desfazer o pagamento deste mês?")) return;
    iniciar(async () => {
      const r = await desfazerPagamento(c.id, mes);
      if ("erro" in r && r.erro) setErro(r.erro);
    });
  }

  function encerrar() {
    const msg = c.repeteMensal || c.parcelas
      ? "Parar esta conta a partir deste mês? Os meses anteriores continuam no histórico."
      : "Apagar esta conta?";
    if (!window.confirm(msg)) return;
    iniciar(async () => {
      const r = await encerrarConta(c.id, mes);
      if ("erro" in r && r.erro) setErro(r.erro);
    });
  }

  return (
    <div className="vidro aluguel">
      <div className="aluguel-topo">
        <div className="aluguel-quem">
          <span className="aluguel-nome">{c.descricao}</span>
          <span className="sutil">
            {[c.categoria, d.inquilino, d.parcela ? null : c.repeteMensal ? "todo mês" : null].filter(Boolean).join(" · ") || "Conta"}
          </span>
        </div>
        <span className="selos-conta">
          {d.reembolsoDe && <span className="selo parcela" title={`${d.reembolsoDe} reembolsa no boleto do aluguel`}>reembolso</span>}
          {d.parcela && <span className="selo parcela">{d.parcela.k} de {d.parcela.n}</span>}
          <span className={`selo ${selo}`}>{rotulo}</span>
        </span>
      </div>
      <div className="aluguel-valores">
        <span><span className="sutil">Valor </span><b>{brl(c.valor)}</b></span>
        <span><span className="sutil">Vence </span><b>{dataBR(d.vencimento)}</b></span>
        {d.pago && (
          <span><span className="sutil">{doInquilino ? "Pago pelo inquilino em " : "Pago em "}</span><b>{dataBR(d.pago.em)}</b> · {brl(d.pago.valor)}</span>
        )}
      </div>
      {d.arquivos.length > 0 && (
        <div className="anexos-conta">
          {d.arquivos.map((a) => (
            <span key={a.id} className="anexo-chip">
              <Ver href={a.url ?? undefined} titulo={a.nome} className="link">{a.nome}</Ver>
              <button type="button" aria-label="Tirar arquivo" onClick={() => tirarArquivo(a.id, a.nome)} disabled={pendente}>×</button>
            </span>
          ))}
        </div>
      )}
      {c.obs && <p className="sutil" style={{ margin: "-4px 0 12px", fontSize: 14 }}>{c.obs}</p>}
      <div className="aluguel-acoes">
        {d.pago ? (
          <>
            {d.pago.comprovanteUrl && (
              <Ver href={d.pago.comprovanteUrl} titulo={`Comprovante - ${c.descricao}`} className="botao secundario pequeno">Comprovante</Ver>
            )}
            <button type="button" className="link-discreto" onClick={desfazer} disabled={pendente}>Desfazer pagamento</button>
          </>
        ) : (
          <button type="button" className="botao pequeno" onClick={() => setPagando(true)} disabled={pendente}>
            {doInquilino ? "Inquilino pagou" : "Marcar como paga"}
          </button>
        )}
        <input ref={seletor} type="file" accept="application/pdf,image/*" multiple hidden onChange={anexar} />
        <button type="button" className="botao secundario pequeno" onClick={() => seletor.current?.click()} disabled={pendente || enviando}>
          {enviando ? "Enviando…" : "Boleto/nota"}
        </button>
        <button type="button" className="botao secundario pequeno" onClick={() => setEditando(true)} disabled={pendente}>Editar</button>
        <button type="button" className="link-discreto" onClick={encerrar} disabled={pendente}>{c.parcelas ? "Encerrar parcelas" : c.repeteMensal ? "Parar de repetir" : "Apagar"}</button>
      </div>
      {erro && <div className="aviso erro" style={{ marginTop: 12, marginBottom: 0 }}>{erro}</div>}
      {pagando && <Pagar d={d} mes={mes} hoje={hoje} fechar={() => setPagando(false)} />}
      {editando && <FormConta inicial={c} galpoes={galpoes} hoje={hoje} mes={mes} fechar={() => setEditando(false)} />}
    </div>
  );
}

function Pagar({ d, mes, hoje, fechar }: { d: DadosLinhaConta; mes: string; hoje: string; fechar: () => void }) {
  const [valor, setValor] = useState(d.conta.valor.toFixed(2).replace(".", ","));
  const [data, setData] = useState(hoje);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  function confirmar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    const v = Number(valor.replace(/\./g, "").replace(",", "."));
    if (!(v > 0)) return setErro("Informe o valor pago.");
    iniciar(async () => {
      try {
        const path = arquivo ? await subir(arquivo, "contas") : null;
        const r = await pagarConta(d.conta.id, mes, v, data, path);
        if ("erro" in r && r.erro) return setErro(r.erro);
        fechar();
      } catch (err) {
        setErro(err instanceof Error ? err.message : "Erro ao enviar.");
      }
    });
  }

  return (
    <Janela titulo={d.conta.descricao} rotulo={d.conta.origem === "inquilino" ? "Inquilino pagou" : "Marcar como paga"} sub={`Vence ${dataBR(d.vencimento)} · ${brl(d.conta.valor)}`} fechar={fechar} travada={pendente}>
      <form onSubmit={confirmar}>
        <div className="duas-colunas">
          <div className="campo">
            <label htmlFor="pg-valor">Valor pago (R$)</label>
            <input id="pg-valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d,.]/g, ""))} />
          </div>
          <div className="campo">
            <label htmlFor="pg-data">Data do pagamento</label>
            <input id="pg-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </div>
        </div>
        <div className="campo">
          <label>Comprovante (opcional)</label>
          <input ref={input} type="file" accept="application/pdf,image/*" hidden onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <button type="button" className="botao secundario pequeno" onClick={() => input.current?.click()}>{arquivo ? "Trocar arquivo" : "Anexar comprovante"}</button>
            {arquivo && <span className="sutil" style={{ fontSize: 14 }}>{arquivo.name}</span>}
          </div>
        </div>
        {erro && <div className="aviso erro">{erro}</div>}
        <div className="janela-acoes">
          <button type="button" className="botao secundario pequeno" onClick={fechar} disabled={pendente}>Cancelar</button>
          <button className="botao pequeno" disabled={pendente}>{pendente ? "Salvando…" : "Confirmar"}</button>
        </div>
      </form>
    </Janela>
  );
}
