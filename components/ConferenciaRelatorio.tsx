"use client";

import { useState, useTransition } from "react";
import { aprovarRelatorio, reabrirRelatorio, salvarObsRelatorio } from "@/app/actions/relatorios";

export default function ConferenciaRelatorio({ mes, obsInicial, aprovado, podeAprovar }: { mes: string; obsInicial: string; aprovado: boolean; podeAprovar: boolean }) {
  const [obs, setObs] = useState(obsInicial);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [pendente, iniciar] = useTransition();

  const [aviso, setAviso] = useState<string | null>(null);
  const rodar = (f: () => Promise<{ ok?: boolean; erro?: string; aviso?: string }>, depois?: () => void) => {
    setErro(null);
    setSalvo(false);
    setAviso(null);
    iniciar(async () => {
      const r = await f();
      if (r && "erro" in r && r.erro) setErro(r.erro);
      else {
        if (r && "aviso" in r && r.aviso) setAviso(r.aviso);
        depois?.();
      }
    });
  };

  return (
    <div className="conferencia">
      <label htmlFor="rel-obs" className="rotulo">Conferência com a conta da empresa</label>
      <textarea
        id="rel-obs"
        value={obs}
        onChange={(e) => setObs(e.target.value)}
        disabled={aprovado || pendente}
        rows={3}
        placeholder="Ex.: extrato conferido, entradas e saídas batem. Guia paga em…"
      />
      {erro && <div className="aviso erro aviso-fino">{erro}</div>}
      {salvo && <div className="aviso ok aviso-fino">Anotações salvas.</div>}
      {aviso && <div className="aviso ok aviso-fino">{aviso}</div>}
      <div className="janela-acoes" style={{ justifyContent: "flex-start", flexWrap: "wrap" }}>
        {aprovado ? (
          <button type="button" className="botao secundario pequeno" onClick={() => window.confirm("Reabrir o relatório? Ele volta a ser rascunho até você aprovar de novo.") && rodar(() => reabrirRelatorio(mes))} disabled={pendente}>
            Reabrir para ajustar
          </button>
        ) : (
          <>
            <button type="button" className="botao secundario pequeno" onClick={() => rodar(() => salvarObsRelatorio(mes, obs), () => setSalvo(true))} disabled={pendente}>Salvar anotações</button>
            <button
              type="button"
              className="botao pequeno"
              disabled={pendente || !podeAprovar}
              title={podeAprovar ? undefined : "Dá para aprovar depois que o mês terminar"}
              onClick={() => window.confirm("Confirma que conferiu com a conta da empresa? O relatório será finalizado e guardado.") && rodar(() => aprovarRelatorio(mes, obs))}
            >
              {pendente ? "Gerando…" : "Conferido, aprovar relatório"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
