# Gestão de Vendas — PWA

Aplicativo web instalável para gestão de metas, registro de vendas e ranking diário de uma equipe comercial.

## O que está incluído

- Login e cadastro com e-mail e senha (Supabase Auth).
- Dois perfis: gerente e vendedor.
- Painel do gerente com meta da loja, vendas, saldo da meta e evolução individual.
- Registro de vendas com valor, quantidade de itens e observação.
- Cálculo de ticket médio (valor vendido ÷ quantidade de itens informada).
- Ranking diário por valor vendido.
- Definição de metas individuais por mês.
- Histórico de vendas filtrado por mês.
- Interface responsiva e manifest PWA para instalação.
- Políticas RLS no banco: vendedores só leem/inserem suas próprias vendas; gerente acompanha a equipe.

## 1. Criar o banco de dados

1. Crie uma conta em https://supabase.com e crie um projeto.
2. Abra **SQL Editor** no projeto.
3. Copie e execute todo o conteúdo de `supabase/schema.sql`.
4. Em **Project Settings → API**, copie a Project URL e a chave pública `anon` (publishable/anon key). Nunca coloque a `service_role` no navegador.

## 2. Criar o gerente e os vendedores

1. Inicie o aplicativo e crie a primeira conta pela tela **Criar conta**.
2. No Supabase, abra **Authentication → Users** e confirme o cadastro, se a confirmação de e-mail estiver habilitada.
3. No SQL Editor, transforme a conta do gerente. Substitua o e-mail:

```sql
update public.profiles
set role = 'manager'
where email = 'gerente@seudominio.com';
```

4. Cadastre os vendedores pelo próprio aplicativo. Novos cadastros recebem automaticamente o perfil `seller`.
5. Entre novamente como gerente. Abra **Equipe e metas** e informe a meta de cada vendedor. A soma recomendada para a loja é R$ 240.000.

> Segurança: não existe botão de promoção de usuário no navegador. A função de gerente deve ser concedida somente pelo administrador no Supabase.

## 3. Executar localmente

Requer Node.js 20 ou superior.

```bash
npm install
cp .env.example .env
```

Edite `.env` e informe os dados do seu projeto:

```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=SUA_CHAVE_PUBLICA_ANON
```

Depois execute:

```bash
npm run dev
```

O Vite mostrará o endereço local. Para gerar a versão de produção:

```bash
npm run build
```

Os arquivos finais serão gerados na pasta `dist/`.

## 4. Publicar online

Pode publicar gratuitamente em Vercel ou Netlify:

1. Envie este projeto para um repositório GitHub.
2. Importe o repositório na Vercel ou Netlify.
3. Configure as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` nas configurações do projeto.
4. Use `npm run build` como comando de build e `dist` como diretório de publicação.
5. Configure o domínio publicado em **Supabase → Authentication → URL Configuration** (Site URL e Redirect URLs).
6. Acesse pelo endereço HTTPS no celular. No Android/Chrome, use **Instalar aplicativo** ou **Adicionar à tela inicial**.

## Parâmetros iniciais

- Meta mensal da loja: R$ 240.000 (gravada em `store_settings`).
- Dias de venda: 26.
- Quantidade inicial de vendedores: livre; cadastre os usuários da equipe.
- Metas individuais: devem ser configuradas após o cadastro dos vendedores.
- Vendas atuais: os R$ 70.000 informados precisam ser lançados como vendas reais no histórico para aparecerem nos relatórios. Não foram inseridos automaticamente para evitar atribuir vendas fictícias a vendedores.

## Observações importantes da versão 1

- Esta é uma primeira versão funcional de referência, não um serviço já hospedado. A conexão ao Supabase e a publicação precisam ser feitas com as contas do proprietário.
- O ranking diário é agregado por vendedor e usa o fuso `America/Sao_Paulo` no banco.
- O campo “quantidade” representa itens/unidades para o cálculo de ticket médio. Se preferir ticket médio por atendimento/pedido, registre 1 por venda ou evolua o modelo para separar pedidos e itens.
- A aplicação consulta os dados ao entrar e ao usar o botão de atualizar. Atualização automática em tempo real, notificações push, exportação Excel/PDF e edição de lançamentos podem ser adicionadas em versões futuras.
- Antes de uso comercial, valide os fluxos, políticas e configurações de autenticação no seu projeto Supabase.
