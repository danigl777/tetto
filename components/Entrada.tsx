"use client";

import Link from "next/link";
import { useState } from "react";
import Logo from "@/components/Logo";
import { FormEntrar } from "@/components/AuthForms";
import { Icones } from "@/components/Icones";

type Perfil = "proprietario" | "inquilino";

export default function Entrada() {
  const [perfil, setPerfil] = useState<Perfil | null>(null);

  return (
    <main className="acesso">
      <Logo grande />

      {!perfil ? (
        <>
          <h1>Olá.</h1>
          <p>Como você quer entrar?</p>
          <div className="escolha-perfil">
            <button type="button" className="vidro" onClick={() => setPerfil("proprietario")}>
              <span className="icone-perfil">{Icones.painel}</span>
              <span><b>Proprietário</b><small>Administrar imóveis e inquilinos</small></span>
            </button>
            <button type="button" className="vidro" onClick={() => setPerfil("inquilino")}>
              <span className="icone-perfil">{Icones.inquilinos}</span>
              <span><b>Inquilino</b><small>Ver boletos, recibos e contrato</small></span>
            </button>
          </div>
        </>
      ) : perfil === "inquilino" ? (
        <>
          <div className="topo-entrar">
            <h1>Inquilino</h1>
            <button type="button" className="link" onClick={() => setPerfil(null)}>trocar</button>
          </div>
          <div className="vidro cartao">
            <p style={{ marginTop: 0 }}>O inquilino não precisa de senha: você entra pelo <b>link exclusivo</b> que o proprietário manda pelo WhatsApp.</p>
            <p className="sutil" style={{ marginBottom: 0 }}>Abra esse link para ver seus boletos, recibos e o contrato. Se perdeu o link, peça um novo ao proprietário.</p>
          </div>
        </>
      ) : (
        <>
          <div className="topo-entrar">
            <h1>Entrar</h1>
            <button type="button" className="link" onClick={() => setPerfil(null)}>
              {perfil === "proprietario" ? "Proprietário" : "Inquilino"} · trocar
            </button>
          </div>
          <p>Use seu e-mail e sua senha de 4 números.</p>
          <div className="vidro cartao"><FormEntrar perfil={perfil} /></div>
          <div className="rodape">
            {perfil === "proprietario" && (
              <span>Primeiro acesso? <Link href="/criar-conta" className="link">Criar minha conta</Link></span>
            )}
            <small className="sutil">Depois de 5 tentativas erradas, o acesso fica bloqueado por 15 minutos.</small>
          </div>
        </>
      )}
    </main>
  );
}
