"use client";

import { useState } from "react";
import { linkExtrato } from "@/app/actions/extrato";
import { numeroWhatsApp } from "@/lib/financeiro";

export default function EnviarExtrato({ inquilinoId, de, ate, telefone, email, resumo, nome }: { inquilinoId: string; de: string; ate: string; telefone: string | null; email: string | null; resumo: string; nome: string }) {
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  async function enviar(canal: "whats" | "email") {
    setErro(null);
    if (canal === "whats" && !numeroWhatsApp(telefone)) return setErro("Cadastre o WhatsApp do inquilino.");
    const janela = canal === "whats" ? window.open("", "_blank") : null;
    setCarregando(true);
    const r = await linkExtrato(inquilinoId, de, ate);
    setCarregando(false);
    if (!r.url) {
      janela?.close();
      return setErro(r.erro ?? "Erro ao gerar o extrato.");
    }
    const primeiro = nome.trim().split(/\s+/)[0];
    const texto = `Olá, ${primeiro}! Segue o extrato de locação para conferência.\n\n${resumo}\n\nExtrato completo (PDF): ${r.url}`;
    if (canal === "whats") {
      const url = `https://wa.me/${numeroWhatsApp(telefone)}?text=${encodeURIComponent(texto)}`;
      if (janela) janela.location.href = url;
      else window.location.href = url;
    } else {
      window.location.href = `mailto:${email ?? ""}?subject=${encodeURIComponent("Extrato de locação")}&body=${encodeURIComponent(texto)}`;
    }
  }

  return (
    <>
      <button type="button" className="botao secundario pequeno" onClick={() => enviar("whats")} disabled={carregando}>{carregando ? "Gerando…" : "Enviar no WhatsApp"}</button>
      <button type="button" className="botao secundario pequeno" onClick={() => enviar("email")} disabled={carregando}>Enviar por e-mail</button>
      {erro && <span className="aviso erro aviso-fino" style={{ margin: 0 }}>{erro}</span>}
    </>
  );
}
