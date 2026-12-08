const U = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const D = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const C = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function ate999(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cem";
  const c = Math.floor(n / 100), r = n % 100;
  const partes: string[] = [];
  if (c) partes.push(C[c]);
  if (r) partes.push(r < 20 ? U[r] : D[Math.floor(r / 10)] + (r % 10 ? " e " + U[r % 10] : ""));
  return partes.join(" e ");
}

function inteiro(n: number): string {
  if (n === 0) return "zero";
  const grupos: [number, string, string][] = [
    [1e9, "bilhão", "bilhões"],
    [1e6, "milhão", "milhões"],
    [1e3, "mil", "mil"],
  ];
  const partes: string[] = [];
  let resto = n;
  for (const [base, sing, plur] of grupos) {
    const q = Math.floor(resto / base);
    if (q) {
      partes.push(base === 1e3 && q === 1 ? "mil" : `${ate999(q)} ${q === 1 ? sing : plur}`);
      resto %= base;
    }
  }
  if (resto) partes.push(ate999(resto));
  if (partes.length > 1) {
    const ult = resto;
    const junta = ult && (ult < 100 || ult % 100 === 0) ? " e " : " ";
    return partes.slice(0, resto ? -1 : undefined).join(" ") + (resto ? junta + partes[partes.length - 1] : "");
  }
  return partes[0];
}

/** Valor em reais por extenso, ex.: 2480.5 → "dois mil, quatrocentos e oitenta reais e cinquenta centavos". */
export function reaisPorExtenso(valor: number) {
  const total = Math.round(valor * 100);
  const reais = Math.floor(total / 100), cent = total % 100;
  const partes: string[] = [];
  if (reais) {
    const mi = reais % 1e6 === 0 && reais >= 1e6;
    partes.push(`${inteiro(reais)}${mi ? " de" : ""} ${reais === 1 ? "real" : "reais"}`);
  }
  if (cent) partes.push(`${inteiro(cent)} ${cent === 1 ? "centavo" : "centavos"}`);
  return partes.length ? partes.join(" e ") : "zero reais";
}
