import "server-only";
import { createHmac } from "crypto";

const segredo = () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? "tetto";
const assinatura = (id: string, versao: number) => createHmac("sha256", segredo()).update(`portal:${id}:${versao}`).digest("base64url").slice(0, 22);

/** Link exclusivo do inquilino (sem senha). Muda quando a versão sobe ("trocar link"). */
export const tokenPortal = (id: string, versao?: number | null) => `${id}.${assinatura(id, Number(versao ?? 1))}`;
export const urlPortal = (id: string, versao?: number | null) => `https://tetto-rho.vercel.app/i/${tokenPortal(id, versao)}`;

/** Separa o id do token; a conferência da assinatura é feita depois de ler a versão no banco. */
export function idDoToken(token: string): string | null {
  const id = token.split(".")[0];
  return /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}
export const tokenValido = (token: string, id: string, versao?: number | null) => token === tokenPortal(id, versao);
