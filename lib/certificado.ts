import "server-only";
import forge from "node-forge";

/** Lê o certificado A1 (.pfx/.p12): confere a senha e a validade e devolve o titular. */
export function lerCertificado(p12: Buffer, senha: string) {
  let pk: forge.pkcs12.Pkcs12Pfx;
  try {
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(p12.toString("binary")));
    pk = forge.pkcs12.pkcs12FromAsn1(asn1, false, senha);
  } catch {
    throw new Error("Senha do certificado incorreta, ou o arquivo não é um certificado A1 (.pfx).");
  }
  const certs = (pk.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? []).map((b) => b.cert).filter(Boolean) as forge.pki.Certificate[];
  const cert = certs.find((c) => !(c.getExtension("basicConstraints") as { cA?: boolean } | undefined)?.cA) ?? certs[0];
  if (!cert) throw new Error("Não encontrei o certificado dentro do arquivo.");
  const validade = cert.validity.notAfter;
  if (validade.getTime() < Date.now()) throw new Error(`Este certificado venceu em ${validade.toLocaleDateString("pt-BR")}.`);
  const cn = String(cert.subject.getField("CN")?.value ?? "Titular do certificado");
  const [nome, doc] = cn.split(":");
  return { nome: nome.trim(), documento: doc?.trim() || null, validade };
}
