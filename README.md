# Continental Saúde

Sistema Next.js de saúde ocupacional, usando PostgreSQL e armazenamento privado do Supabase. O login e as permissões continuam sendo controlados pela aplicação; não são contas do Supabase Auth.

## Preparação do Supabase

1. Crie um projeto Supabase. No **SQL Editor**, execute `database/supabase.sql` uma única vez em um projeto vazio. O schema `continental` é privado e não deve ser exposto pela Data API. O script não copia dados do MySQL.
2. Em **Storage**, crie dois buckets **privados**, `continental-private` e `medicamentos-equipamentos`, ambos com limite por arquivo de 20 MB (20971520 bytes). O segundo recebe novos certificados de equipamentos do Controle de medicamentos; certificados antigos continuam no primeiro. Não crie políticas públicas de acesso aos buckets. A aplicação recusará uploads se o bucket de destino for público ou seu limite for maior.
3. Em **Connect**, copie a conexão PostgreSQL do **Transaction pooler**, apropriada para Vercel. Substitua a senha e codifique caracteres especiais da senha na URL. Não acrescente parâmetros SSL à URL; a aplicação exige TLS com verificação de certificado. Se necessário, copie o certificado CA do projeto para `SUPABASE_DB_CA`, como texto PEM.
4. Em **Project Settings → API Keys**, obtenha a URL, a chave publicável/anon e a chave secreta/service role. A chave secreta e a URL do banco são exclusivas do servidor: nunca use o prefixo `NEXT_PUBLIC_` nem as publique. A chave anon é pública e é usada no navegador apenas para uploads autorizados por URL assinada.
5. Copie `.env.example` para `.env.local` e configure:

   - `SUPABASE_URL`: URL do projeto.
   - `SUPABASE_ANON_KEY`: chave publicável ou anon.
   - `SUPABASE_SERVICE_ROLE_KEY`: chave secreta ou service role.
   - `SUPABASE_DATABASE_URL`: URL PostgreSQL do transaction pooler.
   - `SUPABASE_DB_CA`: certificado CA PEM, se necessário.
   - `APP_SESSION_SECRET`: segredo com pelo menos 32 bytes. Gere um com `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`.
   - `APP_COOKIE_SECURE`: `false` para desenvolvimento HTTP local e `true` em produção.

6. Instale as dependências, crie o primeiro administrador e execute o projeto:

   ```powershell
   npm.cmd install
   npm.cmd run create-user
   npm.cmd run dev
   ```

   O comando cria uma conta local da aplicação; use-o apenas em um banco novo sem administrador.
7. Cadastre as mesmas variáveis no projeto Vercel, marque os segredos como Sensitive e faça um novo deploy. Use projetos Supabase separados para produção e preview.

## Dados existentes e reversão

Esta alteração não migra automaticamente os registros, contas nem arquivos existentes no MySQL/disco. Um banco novo começa vazio. Para preservar esses dados, é necessária uma migração separada e verificada de todas as tabelas, hashes de senha, permissões e arquivos, mantendo IDs e referências; não execute `create-user` no destino antes dessa migração. Faça backup consistente do banco e dos anexos, interrompa gravações durante a transferência e valide os dados antes de mudar a produção. Não descarte a instalação anterior até testar a restauração.

## Segurança e arquivos

- As consultas são feitas no servidor, com parâmetros e permissões da aplicação. O schema privado não concede acesso aos papéis `anon` e `authenticated`.
- O cookie de sessão é assinado, `HttpOnly`, `SameSite=Strict`, com validade de 8 horas. As senhas continuam armazenadas com scrypt.
- O navegador recebe uma URL de upload assinada para um único arquivo e envia o conteúdo diretamente ao Supabase; o servidor valida o arquivo e registra seus metadados. O acesso para leitura continua autenticado. Não exponha a chave service role.
- Uploads interrompidos ou recusados podem deixar objetos sem referência nos buckets. Eles devem ser removidos por procedimento administrativo seguro, somente após a expiração das URLs assinadas e verificando que nenhum registro em `continental.app_files` os referencia.
- No Controle de medicamentos, cadastros, transferências, descartes, calibrações e arquivamentos são transacionais. A transferência registra saída na origem e entrada no destino; itens arquivados e certificados antigos permanecem disponíveis no histórico. Equipamentos com calibração vencida ou ausente não podem ser enviados. Para devolvê-los, selecione a saída na frente e escolha um estoque da base. A atualização de calibração afeta apenas o registro/localização selecionado.
- Somente administradores podem arquivar medicamentos. Novas movimentações registram o usuário autenticado no momento da operação; movimentações antigas sem autoria são exibidas como “Não registrado” e não podem ser atribuídas retroativamente com segurança.
- Uma falha de comunicação após o envio pode deixar o resultado incerto. Tente novamente com os mesmos dados sem fechar o formulário: a operação será reconhecida e não duplicada. Confira o histórico antes de repetir uma operação após fechar a tela ou recarregar a página.
- Se a resposta falhar após um certificado ter sido carregado, ele pode ficar registrado em `continental.app_files` sem vínculo com um item. A remoção administrativa deve verificar referências tanto nos estoques quanto no histórico, inclusive certificados anteriores; não remova documentos vinculados ou com resultado de operação ainda incerto.
- Antes de usar dados médicos em produção, valide LGPD, contratos, controle de acesso, rate limiting, auditoria, retenção e backups. Configure HTTPS e não use dados reais para testes iniciais.

## Verificações

```powershell
npm.cmd run lint
npx.cmd tsc --noEmit
npm.cmd run test:supabase
npm.cmd run build
```
