"use client";

import { useEffect, useState, useTransition } from "react";
import { chavePublica, enviarTeste, removerInscricao, salvarInscricao } from "@/app/actions/notificacoes";

type Estado = "carregando" | "sem-suporte" | "instalar-iphone" | "bloqueado" | "desligado" | "ligado";

const paraBytes = (b64: string) => {
  const p = "=".repeat((4 - (b64.length % 4)) % 4);
  const s = atob((b64 + p).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...s].map((c) => c.charCodeAt(0)));
};

export default function AtivarNotificacoes() {
  const [estado, setEstado] = useState<Estado>("carregando");
  const [msg, setMsg] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  useEffect(() => {
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const instalado = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setEstado(ios && !instalado ? "instalar-iphone" : "sem-suporte");
      if (Notification.permission === "denied") return setEstado("bloqueado");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setEstado(sub ? "ligado" : "desligado");
    })().catch(() => setEstado("sem-suporte"));
  }, []);

  function ativar() {
    setMsg(null);
    iniciar(async () => {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") return setEstado(perm === "denied" ? "bloqueado" : "desligado");
        const k = await chavePublica();
        if ("erro" in k) return setMsg(k.erro);
        const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
        await navigator.serviceWorker.ready;
        const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: paraBytes(k.chave) }));
        const j = sub.toJSON() as any;
        const aparelho = /iphone|ipad/i.test(navigator.userAgent) ? "iPhone" : /android/i.test(navigator.userAgent) ? "Android" : "Computador";
        const r = await salvarInscricao({ endpoint: j.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth, aparelho });
        if ("erro" in r) return setMsg(r.erro);
        setEstado("ligado");
        const t = await enviarTeste();
        setMsg("erro" in t ? t.erro : "Pronto! Mandei uma notificação de teste.");
      } catch {
        setMsg("Não foi possível ativar neste aparelho.");
      }
    });
  }

  function desativar() {
    setMsg(null);
    iniciar(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removerInscricao(sub.endpoint);
        await sub.unsubscribe();
      }
      setEstado("desligado");
    });
  }

  function testar() {
    setMsg(null);
    iniciar(async () => {
      const t = await enviarTeste();
      setMsg("erro" in t ? t.erro : "Notificação de teste enviada.");
    });
  }

  return (
    <div className="notif">
      {estado === "carregando" && <p className="sutil">Verificando…</p>}
      {estado === "sem-suporte" && <p className="sutil">Este navegador não recebe notificações. No celular, abra o tetto. instalado na tela inicial.</p>}
      {estado === "instalar-iphone" && <p className="sutil">No iPhone, primeiro instale o app: toque em Compartilhar (□↑) e depois em “Adicionar à Tela de Início”. Abra o tetto. pelo ícone e volte aqui.</p>}
      {estado === "bloqueado" && <p className="sutil">As notificações estão bloqueadas para o tetto. neste aparelho. Libere nas configurações do celular (Notificações) e volte aqui.</p>}
      {estado === "desligado" && <button type="button" className="botao" onClick={ativar} disabled={pendente}>{pendente ? "Ativando…" : "Ativar neste aparelho"}</button>}
      {estado === "ligado" && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span className="selo ok">Ativado neste aparelho</span>
          <button type="button" className="botao secundario pequeno" onClick={testar} disabled={pendente}>Testar</button>
          <button type="button" className="link-discreto" onClick={desativar} disabled={pendente}>desativar</button>
        </div>
      )}
      {msg && <p className="sutil" style={{ fontSize: 13, marginTop: 6 }}>{msg}</p>}
    </div>
  );
}
