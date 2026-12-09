/** @type {import('next').NextConfig} */
const nextConfig = {
  // assinatura digital do recibo (certificado A1): carregados direto do Node, sem empacotar
  serverExternalPackages: ["web-push", "nodemailer", "@signpdf/signpdf", "@signpdf/signer-p12", "@signpdf/placeholder-pdf-lib", "@signpdf/utils", "node-forge"],
};
export default nextConfig;
