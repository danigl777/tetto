"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { registrarArquivo } from "@/app/actions/inquilinos";

const LIMITE_MB = 20;

export function nomeSeguro(nome: string) {
  const ext = (nome.split(".").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext ? "." + ext : ""}`;
}

export async function subir(arquivo: File, pasta: string) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sessão expirada. Entre de novo.");
  if (arquivo.size > LIMITE_MB * 1024 * 1024) throw new Error(`Arquivo maior que ${LIMITE_MB} MB.`);
  const path = `${user.id}/${pasta}/${nomeSeguro(arquivo.name)}`;
  const { error } = await supabase.storage.from("arquivos").upload(path, arquivo, { contentType: arquivo.type || undefined });
  if (error) throw new Error("Não foi possível enviar o arquivo.");
  return path;
}

export default function EnviarArquivo({
  tipo,
  alvoId,
  rotulo,
  aceita,
}: {
  tipo: "foto_imovel" | "planta_imovel" | "habite_se" | "alvara" | "contrato" | "aditivo";
  alvoId: string;
  rotulo: string;
  aceita: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [alerta, setAlerta] = useState<string | null>(null);
  const router = useRouter();

  async function aoEscolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo) return;
    setErro(null);
    setAlerta(null);
    setEnviando(true);
    try {
      if (tipo === "foto_imovel" && typeof createImageBitmap === "function") {
        try {
          const bmp = await createImageBitmap(arquivo);
          if (Math.max(bmp.width, bmp.height) < 1600) {
            setAlerta(
              `Esta foto é pequena (${bmp.width} × ${bmp.height} pixels) e pode ficar sem nitidez na capa. Para melhor qualidade, envie a foto original da câmera (não a que veio pelo WhatsApp).`,
            );
          }
          bmp.close();
        } catch {}
      }
      const pasta = tipo === "contrato" || tipo === "aditivo" ? "contratos" : "imoveis";
      const path = await subir(arquivo, pasta);
      const r = await registrarArquivo({ tipo, alvoId, path, nome: arquivo.name });
      if (r && "erro" in r && r.erro) throw new Error(r.erro);
      router.refresh();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao enviar.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div>
      <input ref={input} type="file" accept={aceita} hidden onChange={aoEscolher} />
      <button type="button" className="botao secundario pequeno" onClick={() => input.current?.click()} disabled={enviando}>
        {enviando ? "Enviando…" : rotulo}
      </button>
      {erro && <div className="aviso erro" style={{ marginTop: 10 }}>{erro}</div>}
      {alerta && <div className="aviso erro" style={{ marginTop: 10, maxWidth: 420 }}>{alerta}</div>}
    </div>
  );
}
