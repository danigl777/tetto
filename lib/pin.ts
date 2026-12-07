import "server-only";
import { createHmac } from "node:crypto";

/**
 * A regra do app é senha de 4 números, mas o Supabase exige senhas mais longas.
 * Transformamos o PIN numa senha longa usando um segredo que só o servidor conhece
 * (PIN_PEPPER). Assim ninguém consegue entrar falando direto com o Supabase:
 * todo login passa pelo app, que aplica o bloqueio de 5 tentativas.
 */
export function pinToPassword(email: string, pin: string) {
  const pepper = process.env.PIN_PEPPER;
  if (!pepper || pepper.length < 16) throw new Error("PIN_PEPPER ausente ou curto demais");
  return "tt1-" + createHmac("sha256", pepper).update(`${email.trim().toLowerCase()}:${pin}`).digest("hex");
}

export function isValidPin(pin: unknown): pin is string {
  return typeof pin === "string" && /^\d{4}$/.test(pin);
}

export function normalizeEmail(email: unknown) {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

export function isOwnerEmailAllowed(email: string) {
  const list = (process.env.OWNER_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email);
}
