# Diagnóstico de Dependência Digital

LP e dashboard personalizados para o Grupo MR. Produção: https://diagnostico-dependencia-digital.maquinaderesultados.com.br

## Fluxo

1. A pessoa responde às oito perguntas e informa nome, e-mail, empresa e cargo.
2. O formulário requer consentimento para processar e enviar o diagnóstico. Marketing tem consentimento separado e opcional.
3. `api/submit.js` calcula o índice, grava o registro no Supabase, registra ou atualiza o contato no FluentCRM e envia o resultado via Postmark ao lead com cópia para o endereço proprietário.
4. O e-mail leva a `dashboard.html#id=…&t=…`. O fragmento não é enviado ao servidor na requisição da página. O navegador envia o token no corpo de POST a `api/report.js`; somente o hash fica guardado no banco.
5. 0–39 = Dependência digital alta; 40–69 = Autonomia em construção; 70–100 = Boa autonomia. Quanto menor o índice, maior a dependência.

O dashboard é um link privado portador de acesso. Compartilhe somente com pessoas autorizadas.

## Gerenciador administrativo

O painel fica em `/admin.html`. Ele valida a sessão pelo Supabase Auth e consulta os registros por uma função de servidor usando `SUPABASE_SECRET_KEY`; essa chave nunca é enviada ao navegador. O endpoint retorna somente os dados de contato, respostas e resultado, sem o hash do link privado.

O acesso é restrito ao e-mail `maquinaderesultados@proton.me`. Para ativar a conta, no Supabase abra **Authentication → Users → Add user → Send invitation**, informe esse e-mail e configure a URL de redirecionamento para `https://diagnostico-dependencia-digital.maquinaderesultados.com.br/admin.html`. Ao abrir o convite, o painel pede para criar uma senha exclusiva de pelo menos 12 caracteres. Depois do primeiro acesso, é possível alterá-la dentro do painel. A senha `123456` não é aceita.

As sessões usam cookies `HttpOnly`, `Secure` e `SameSite=Strict`; a tabela continua bloqueada para `anon` e `authenticated` no Supabase e só é consultada pelo servidor após validar o e-mail autorizado.

## E-mails de autenticação via Postmark

Os resultados do diagnóstico já são enviados por `api/submit.js` pela API do Postmark ao participante, com cópia para `OWNER_EMAIL`. Para enviar também convites e redefinições de senha do Supabase pelo Postmark, o endpoint preparado é `https://diagnostico-dependencia-digital.maquinaderesultados.com.br/api/supabase-auth-email`. No Supabase, configure Authentication → Auth Hooks → Add hook → Send Email → HTTPS, informe essa URL e habilite o hook. O segredo deve ser o mesmo valor gerado no Supabase e armazenado como `SUPABASE_AUTH_HOOK_SECRET` no ambiente Production do Vercel. O hook não deve ser habilitado até confirmar que a função de produção está pronta.

## Variáveis no Vercel

Configurar em Project Settings → Environment Variables, nos ambientes utilizados:

- `SUPABASE_URL`: URL do projeto Supabase.
- `SUPABASE_SECRET_KEY`: chave secreta do projeto; nunca colocar no navegador.
- `POSTMARK_SERVER_TOKEN`: token do servidor Postmark.
- `SUPABASE_AUTH_HOOK_SECRET`: segredo assinado gerado na configuração do Send Email Hook do Supabase; manter como variável sensível.
- `POSTMARK_FROM`: remetente verificado, por exemplo `Alex Almeida <alex@maquinaderesultados.com.br>`.
- `OWNER_EMAIL`: endereço para receber cópia interna.
- `FLUENTCRM_BASE_URL`: API REST FluentCRM no WordPress.
- `FLUENTCRM_USERNAME` e `FLUENTCRM_APP_PASSWORD`: usuário WordPress e senha de aplicação revogável.
- `PUBLIC_ORIGIN`: domínio público de produção.
- `VERCEL_PREVIEW_ORIGIN`: origem de Preview, se habilitada.

O código aplica as tags FluentCRM 16 (`Diagnóstico`) e 169 (`Diagnóstico Dependência Digital`) e preenche `empresa_nome` e `cargo`. Contatos sem opt-in entram como transacionais. Em contatos existentes, o status é preservado, inclusive quando já cancelaram a inscrição ou foram marcados como bounce.

## Banco de dados

A migração está em `supabase/migrations/202611300001_digital_dependence_diagnostics.sql`. O acesso público e de usuários autenticados é revogado; apenas a chave secreta do servidor consulta e grava diagnósticos.

## Identidade visual

Logotipos aprovados, paleta e proveniência estão em `assets/BRAND.md`. Anton e Manrope são distribuídas com licença SIL Open Font License 1.1 em `assets/fonts/OFL-Anton.txt` e `assets/fonts/OFL-Manrope.txt`.

## Deploy

A Vercel serve os arquivos HTML e as funções Node.js da pasta `api/`. Dados persistentes ficam no Supabase. Nunca incluir chaves, senhas ou registros pessoais no Git.

