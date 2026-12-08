/** Um lançamento do mês, para planilha e calendário. */
export type Item = {
  id: string;
  tipo: "receber" | "pagar";
  descricao: string;
  pessoa: string;
  detalhe?: string | null;
  vencimento: string;
  valor: number;
  valorPago: number | null;
  pagoEm: string | null;
  situacao: "pago" | "atrasado" | "aberto" | "enviado";
  repete?: boolean;
};

export const NOME_TIPO = { receber: "A receber", pagar: "A pagar" } as const;
export const NOME_SITUACAO = { pago: "Pago", atrasado: "Atrasado", aberto: "Em aberto", enviado: "Boleto enviado" } as const;
