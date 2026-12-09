"use server";

import { contexto } from "@/lib/db";
import { consultarCnpj, nomeConfere } from "@/lib/cnpj";

export type ResultadoCnpj =
  | { tipo: "ok"; razao: string; situacao: string | null }
  | { tipo: "diferente"; razao: string; fantasia: string | null; situacao: string | null; endereco: string | null }
  | { tipo: "nao-encontrado" }
  | { tipo: "indisponivel" };

export async function conferirCnpj(doc: string, nome: string): Promise<ResultadoCnpj> {
  await contexto(); // só para quem está logado
  const r = await consultarCnpj(doc);
  if (r === null) return { tipo: "indisponivel" };
  if (r === "nao-encontrado") return { tipo: "nao-encontrado" };
  if (nomeConfere(nome, r)) return { tipo: "ok", razao: r.razao, situacao: r.situacao };
  return { tipo: "diferente", razao: r.razao, fantasia: r.fantasia, situacao: r.situacao, endereco: r.endereco };
}
