import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

const Dados = z.object({
  inquilino_nome: z.string().describe("Nome completo ou razão social do LOCATÁRIO (inquilino). Vazio se não houver."),
  inquilino_documento: z.string().describe("CPF ou CNPJ do locatário, se constar. Vazio se não houver."),
  inquilino_telefone: z.string().describe("Telefone do locatário, se constar. Vazio se não houver."),
  inquilino_email: z.string().describe("E-mail do locatário, se constar. Vazio se não houver."),
  imovel_endereco: z.string().describe("Endereço completo do imóvel locado. Vazio se não houver."),
  imovel_tipo: z.enum(["Apartamento", "Casa", "Sala comercial", "Studio", "Galpão", "Loja", "Outro", ""]),
  imovel_nome_curto: z.string().describe("Nome curto para identificar o imóvel, ex.: 'Apto 302', 'Casa 2', 'Sala 04'. Derive da unidade/número do endereço."),
  iptu: z.string().describe("Inscrição imobiliária / IPTU do imóvel, se constar. Vazio se não houver."),
  valor_aluguel: z.number().describe("Valor mensal do aluguel em reais, só o número (ex.: 2480.00). 0 se não encontrar."),
  dia_vencimento: z.number().describe("Dia do mês do vencimento do aluguel (1 a 31). 0 se não encontrar."),
  inicio: z.string().describe("Data de início da locação no formato AAAA-MM-DD. Vazio se não encontrar."),
  fim: z.string().describe("Data de término da locação no formato AAAA-MM-DD. Se só houver prazo em meses, calcule a partir do início. Vazio se indeterminado."),
  indice_reajuste: z.enum(["IGP-M", "IPCA", "Outro", ""]),
  alertas: z
    .array(z.string())
    .describe(
      "Pontos para a proprietária conferir, em português simples e curto: dados ilegíveis ou ausentes, valores divergentes (ex.: valor por extenso diferente do numérico), datas inconsistentes, índice diferente de IGP-M/IPCA, multa ou juros previstos. Lista vazia se tudo estiver claro.",
    ),
});

export type DadosContrato = z.infer<typeof Dados>;

const INSTRUCOES = `Você lê contratos de locação brasileiros para uma proprietária que vai cadastrar o inquilino num app.
Extraia os dados pedidos do contrato anexado. O inquilino é o LOCATÁRIO, nunca o locador.
Não invente: se um dado não estiver no documento, deixe vazio (ou 0 para números) e diga em "alertas".
Confira a coerência do que extrair (valor por extenso x numérico, prazo x datas) e aponte qualquer divergência em "alertas".`;

export async function lerContrato(arquivo: ArrayBuffer, mime: string): Promise<DadosContrato> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("SEM_CHAVE");
  const client = new Anthropic();
  const data = Buffer.from(arquivo).toString("base64");

  const anexo: Anthropic.ContentBlockParam =
    mime === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
      : {
          type: "image",
          source: { type: "base64", media_type: mime as "image/jpeg" | "image/png" | "image/webp" | "image/gif", data },
        };

  const resposta = await client.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    output_config: { effort: "medium", format: zodOutputFormat(Dados) },
    system: INSTRUCOES,
    messages: [{ role: "user", content: [anexo, { type: "text", text: "Extraia os dados deste contrato de locação." }] }],
  });

  if (resposta.stop_reason === "refusal" || !resposta.parsed_output) throw new Error("NAO_LEU");
  return resposta.parsed_output;
}
