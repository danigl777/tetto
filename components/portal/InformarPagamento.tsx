"use client";

import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { informarPagamento, urlEnvioPortal } from "@/app/actions/portal-inquilino";
import Janela from "@/components/Janela";

export default function InformarPagamento({ token, referencia, valor, hoje, mes }: { token: string; referencia: string; valor: number; hoje: string; mes: string }) {
  const [aberto, setAberto] = useState(false);
  const [data, setData] = useState(hoje);
  const [v, setV] = useState(valor.toFixed(2).replace(".", ","));
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [obs, setObs] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pendente, iniciar] = useTransition();

  const enviar = () =>
    iniciar(async () => {
      setMsg(null);
      let comprovante: string | null = null;
      if (arquivo) {
        if (arquivo.size > 15 * 1024 * 1024) return setMsg({ ok: false, t: "Arquivo muito grande (máx. 15 MB)." });
        const u = await urlEnvioPortal(token, arquivo.name);
        if ("erro" in u) return setMsg({ ok: false, t: u.erro ?? "Erro ao enviar." });
        const { error } = await createClient().storage.from("arquivos").uploadToSignedUrl(u.path, u.token, arquivo, { contentType: arquivo.type || undefined });
        if (error) return setMsg({ ok: false, t: "Não foi possível enviar o comprovante." });
        comprovante = u.path;
      }
      const r = await informarPagamento(token, { referencia, pagoEm: data, valor: Number(v.replace(/\./g, "").replace(",", ".")), comprovante, obs });
      if ("erro" in r && r.erro) return setMsg({ ok: false, t: r.erro });
      setMsg({ ok: true, t: "Pagamento informado. O locador vai conferir e emitir o recibo." });
      setAberto(false);
    });

  if (!aberto)
    return (
      <>
        <button type="button" className="botao secundario pequeno" onClick={() => setAberto(true)}>Informar pagamento</button>
        {msg?.ok && <span className="portal-ok">{msg.t}</span>}
      </>
    );
  return (
    <Janela titulo="Informar pagamento" sub={`Aluguel de ${mes}. O locador confere e depois emite o recibo.`} fechar={() => setAberto(false)} travada={pendente}>
      <div className="campo"><label htmlFor="pg-data">Data do pagamento</label><input id="pg-data" type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value)} /></div>
      <div className="campo"><label htmlFor="pg-valor">Valor pago (R$)</label><input id="pg-valor" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value.replace(/[^\d,.]/g, ""))} /></div>
      <div className="campo"><label htmlFor="pg-arq">Comprovante (PDF ou foto)</label><input id="pg-arq" type="file" accept="application/pdf,image/*" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} /></div>
      <div className="campo"><label htmlFor="pg-obs">Observação (opcional)</label><input id="pg-obs" value={obs} maxLength={500} onChange={(e) => setObs(e.target.value)} /></div>
      {msg && !msg.ok && <div className="aviso erro">{msg.t}</div>}
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button type="button" className="botao secundario" disabled={pendente} onClick={() => setAberto(false)}>Cancelar</button>
        <button type="button" className="botao" disabled={pendente} onClick={enviar}>{pendente ? "Enviando…" : "Enviar"}</button>
      </div>
    </Janela>
  );
}
