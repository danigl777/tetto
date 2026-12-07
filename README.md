# tetto.

App para a proprietária administrar imóveis alugados: boletos, baixas, recibos, contas e processos judiciais.
Funciona no navegador do computador e pode ser instalado no celular (tela inicial), com o mesmo login.

**Tecnologia:** Next.js (App Router) · Supabase (login, banco e arquivos) · Vercel (hospedagem) · Resend (e-mails, fase 4).

## Fases

| Fase | O que entrega | Situação |
|---|---|---|
| 1. Base | Login com e-mail e senha de 4 números, bloqueio após 5 erros por 15 min, recuperar senha por e-mail, painel, menu (barra inferior no celular, lateral no computador), app instalável | ✅ pronta |
| 2. Inquilinos e contratos | Imóveis, inquilinos, contratos, aditivos, foto, laudo e observações | próxima |
| 3. Boletos e baixa | Anexar boleto, dar baixa em 3 passos, recibo em PDF | |
| 4. Lembretes | E-mail e push | |
| 5. Financeiro | Contas, lista, planilha, calendário | |
| 6. Reajuste e judiciais | IGP-M e parcelas | |
| 7. Idiomas | Português e inglês | |

## Como colocar no ar

### 1. Supabase (banco de dados e login)
1. Em [supabase.com](https://supabase.com), crie um projeto (região: São Paulo).
2. Abra **SQL Editor → New query**, cole todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique **Run**.
3. Em **Authentication → Sign In / Providers → Email**, desligue **Allow new users to sign up** (as contas são criadas só pelo app, para quem está em `OWNER_EMAILS`).
4. Em **Project Settings → API**, copie a **Project URL**, a chave **anon public** e a chave **service_role** (secreta).

### 2. Vercel (hospedagem)
1. Em [vercel.com](https://vercel.com), entre com o GitHub e clique **Add New → Project**, escolha este repositório.
2. Em **Environment Variables**, cadastre (veja `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = chave anon
   - `SUPABASE_SERVICE_ROLE_KEY` = chave service_role
   - `PIN_PEPPER` = um texto aleatório longo (pode gerar em https://www.random.org/strings ou com `openssl rand -hex 32`). **Não mude depois**, senão as senhas param de funcionar.
   - `OWNER_EMAILS` = o e-mail da proprietária
   - `NEXT_PUBLIC_SITE_URL` = o endereço que a Vercel der (ex.: `https://tetto.vercel.app`)
3. Clique **Deploy**.
4. De volta ao Supabase, em **Authentication → URL Configuration**, coloque o endereço da Vercel em **Site URL** e adicione `https://SEU-ENDERECO/auth/callback` em **Redirect URLs**.

### 3. Primeiro acesso
Abra o endereço, toque em **Criar minha conta** com o e-mail cadastrado em `OWNER_EMAILS` e escolha a senha de 4 números.

**No celular:** iPhone → Compartilhar → Adicionar à Tela de Início. Android → ⋮ → Instalar app.

## Rodar no computador (desenvolvimento)
```bash
cp .env.example .env.local   # preencha os valores
npm install
npm run dev                  # http://localhost:3000
```

## Segurança da senha de 4 números
Senhas de 4 números são fracas, então:
- o login passa sempre pelo servidor do app, que bloqueia por 15 min após 5 erros;
- o PIN é transformado numa senha longa com um segredo do servidor (`PIN_PEPPER`) antes de ir ao Supabase, então não dá para tentar senhas falando direto com o Supabase;
- o cadastro é fechado: só e-mails em `OWNER_EMAILS` criam conta;
- cada tabela tem regra de acesso (RLS): cada proprietária vê só os próprios dados.
