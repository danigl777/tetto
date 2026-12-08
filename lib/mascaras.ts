/** Formata CPF (000.000.000-00) ou CNPJ (00.000.000/0000-00), inclusive enquanto a pessoa digita. */
export function formatarDoc(valor: string | null | undefined, tipo?: "cpf" | "cnpj") {
  const d = String(valor ?? "").replace(/\D/g, "");
  const cnpj = tipo ? tipo === "cnpj" : d.length > 11;
  if (cnpj) {
    const n = d.slice(0, 14);
    return n
      .replace(/^(\d{2})(\d)/, "$1.$2")
      .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1/$2")
      .replace(/(\d{4})(\d)/, "$1-$2");
  }
  const n = d.slice(0, 11);
  return n
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
}
