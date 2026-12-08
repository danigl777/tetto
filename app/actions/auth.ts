"use server";

import { redirect } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { isOwnerEmailAllowed, isValidPin, normalizeEmail, pinToPassword } from "@/lib/pin";
import { checarBloqueio, limparFalhas, registrarFalha, BLOQUEIO_MIN } from "@/lib/lockout";

export type FormState = { erro?: string; ok?: string } | undefined;

export async function entrar(_: FormState, form: FormData): Promise<FormState> {
  const email = normalizeEmail(form.get("email"));
  const pin = form.get("pin");
  if (form.get("perfil") === "inquilino") {
    return { erro: "A área do inquilino ainda está em construção. Em breve você vai poder entrar por aqui." };
  }
  if (!email || !isValidPin(pin)) return { erro: "Informe seu e-mail e uma senha de 4 números." };

  const bloqueio = await checarBloqueio(email);
  if (bloqueio.bloqueado) {
    return { erro: `Acesso bloqueado por excesso de tentativas. Tente de novo em ${bloqueio.minutos} min.` };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: pinToPassword(email, pin) });
  if (error) {
    const restam = await registrarFalha(email);
    if (restam === 0) return { erro: `Muitas tentativas erradas. O acesso ficou bloqueado por ${BLOQUEIO_MIN} minutos.` };
    return { erro: `E-mail ou senha incorretos. ${restam === 1 ? "Resta 1 tentativa" : `Restam ${restam} tentativas`}.` };
  }

  await limparFalhas(email);
  redirect("/painel");
}

export async function criarConta(_: FormState, form: FormData): Promise<FormState> {
  const nome = String(form.get("nome") ?? "").trim();
  const email = normalizeEmail(form.get("email"));
  const pin = form.get("pin");
  const pin2 = form.get("pin2");
  if (!nome || !email) return { erro: "Preencha seu nome e e-mail." };
  if (!isValidPin(pin)) return { erro: "A senha deve ter exatamente 4 números." };
  if (pin !== pin2) return { erro: "As duas senhas não são iguais." };
  if (!isOwnerEmailAllowed(email)) {
    return { erro: "Este e-mail não está liberado para criar conta. Fale com quem administra o app." };
  }

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.createUser({
    email,
    password: pinToPassword(email, pin),
    email_confirm: true,
    user_metadata: { nome },
  });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) return { erro: "Já existe uma conta com este e-mail. Use Entrar." };
    return { erro: "Não foi possível criar a conta agora. Tente de novo em instantes." };
  }

  const supabase = await createClient();
  await supabase.auth.signInWithPassword({ email, password: pinToPassword(email, pin) });
  redirect("/painel");
}

export async function esqueci(_: FormState, form: FormData): Promise<FormState> {
  const email = normalizeEmail(form.get("email"));
  if (!email) return { erro: "Informe seu e-mail." };
  const supabase = await createClient();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${site}/auth/callback?next=/nova-senha` });
  // mesma resposta exista ou não a conta, para não revelar quem usa o app
  return { ok: "Se este e-mail tiver conta, você vai receber um link para criar uma nova senha." };
}

export async function novaSenha(_: FormState, form: FormData): Promise<FormState> {
  const pin = form.get("pin");
  const pin2 = form.get("pin2");
  if (!isValidPin(pin)) return { erro: "A senha deve ter exatamente 4 números." };
  if (pin !== pin2) return { erro: "As duas senhas não são iguais." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return { erro: "O link expirou. Peça um novo em Esqueci minha senha." };

  const { error } = await supabase.auth.updateUser({ password: pinToPassword(user.email, pin) });
  if (error) return { erro: "Não foi possível salvar a nova senha. Tente de novo." };
  await limparFalhas(user.email.toLowerCase());
  redirect("/painel");
}

export async function sair() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/entrar");
}
