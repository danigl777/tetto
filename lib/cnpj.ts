import "server-only";

export type DadosCnpj = { razao: string; fantasia: string | null; situacao: string | null; endereco: string | null };

/** Consulta pública e gratuita (BrasilAPI, com a ReceitaWS de reserva). Guarda por 1 dia. */
export async function consultarCnpj(doc: string): Promise<DadosCnpj | "nao-encontrado" | null> {
  const d = doc.replace(/\D/g, "");
  if (d.length !== 14) return null;
  try {
    const r = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${d}`, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) });
    if (r.status === 404) return "nao-encontrado";
    if (r.ok) {
      const j: any = await r.json();
      return {
        razao: j.razao_social ?? "",
        fantasia: j.nome_fantasia || null,
        situacao: j.descricao_situacao_cadastral ?? null,
        endereco: [j.descricao_tipo_de_logradouro, j.logradouro, j.numero, j.bairro, j.municipio && `${j.municipio}/${j.uf}`].filter(Boolean).join(", ") || null,
      };
    }
  } catch {}
  try {
    const r = await fetch(`https://receitaws.com.br/v1/cnpj/${d}`, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) });
    if (r.ok) {
      const j: any = await r.json();
      if (j.status === "ERROR") return "nao-encontrado";
      return { razao: j.nome ?? "", fantasia: j.fantasia || null, situacao: j.situacao ?? null, endereco: [j.logradouro, j.numero, j.bairro, j.municipio && `${j.municipio}/${j.uf}`].filter(Boolean).join(", ") || null };
    }
  } catch {}
  return null;
}

const SUFIXOS = /\b(LTDA|ME|EPP|EIRELI|S\/?A|SA|LIMITADA|SOCIEDADE|EMPRESARIA|UNIPESSOAL|DE|DA|DO|DOS|DAS|E)\b/g;
const limpar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9/ ]/g, " ").replace(SUFIXOS, " ").replace(/\s+/g, " ").trim();

/** O nome informado bate com a razão social (ou o nome fantasia) da Receita? */
export function nomeConfere(informado: string, d: DadosCnpj) {
  const a = limpar(informado);
  if (!a) return false;
  for (const ref of [d.razao, d.fantasia ?? ""]) {
    const b = limpar(ref);
    if (!b) continue;
    if (a === b || b.includes(a) || a.includes(b)) return true;
    const ta = new Set(a.split(" ")), tb = b.split(" ");
    const comuns = tb.filter((t) => ta.has(t)).length;
    if (comuns / Math.max(ta.size, tb.length) >= 0.6) return true;
  }
  return false;
}
