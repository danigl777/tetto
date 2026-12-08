import { redirect } from "next/navigation";

// os dados do proprietário agora ficam em Ajustes
export default function Proprietario() {
  redirect("/ajustes");
}
