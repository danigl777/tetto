"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** Abre PDF ou imagem dentro do app, numa janela por cima da página. */
export default function Ver({ href, titulo, children, className }: { href?: string; titulo?: string; children: React.ReactNode; className?: string }) {
  const [aberto, setAberto] = useState(false);
  const pdf = !!href && /\.pdf(\?|$)/i.test(href);

  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("keydown", fechar);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", fechar);
      document.body.style.overflow = "";
    };
  }, [aberto]);

  if (!href) return <>{children}</>;

  // o Supabase devolve o arquivo com o nome pedido no parâmetro "download"
  const ext = (href.split("?")[0].match(/\.([a-z0-9]+)$/i)?.[1] ?? "").toLowerCase();
  let nomeArquivo = (titulo ?? "documento").replace(/[\\/:*?"<>|]+/g, "-").trim();
  if (ext && !nomeArquivo.toLowerCase().endsWith(`.${ext}`)) nomeArquivo += `.${ext}`;
  const baixar = `${href}${href.includes("?") ? "&" : "?"}download=${encodeURIComponent(nomeArquivo)}`;

  return (
    <>
      <a
        href={href}
        className={className}
        onClick={(e) => {
          e.preventDefault();
          setAberto(true);
        }}
      >
        {children}
      </a>
      {aberto &&
        createPortal(
        <div className="visualizador" role="dialog" aria-modal="true" aria-label={titulo ?? "Documento"} onClick={() => setAberto(false)}>
          <div className="visualizador-topo" onClick={(e) => e.stopPropagation()}>
            <span>{titulo ?? "Documento"}</span>
            <span className="visualizador-acoes">
              <a href={baixar} download={nomeArquivo} className="link">Baixar</a>
              <button type="button" className="botao pequeno" onClick={() => setAberto(false)}>Fechar</button>
            </span>
          </div>
          <div className="visualizador-corpo" onClick={(e) => e.stopPropagation()}>
            {pdf ? (
              <iframe src={href} title={titulo ?? "Documento"} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={href} alt={titulo ?? "Imagem"} />
            )}
          </div>
        </div>,
          document.body,
        )}
    </>
  );
}
