# Continental Saúde

Sistema Next.js para gestão de saúde ocupacional, usando MySQL no servidor e armazenamento privado de arquivos no disco do servidor.

## Requisitos

- Node.js 20.9 ou superior.
- MySQL 8.0 ou superior.
- Diretório local persistente e gravável para arquivos (`storage/private` por padrão).

## Preparar o MySQL

1. Importe o schema com uma conta administrativa do MySQL:

   ```powershell
   Get-Content .\database\schema.sql | & 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe' -u root -p
   ```

2. Crie uma conta exclusiva para a aplicação. Substitua a senha de exemplo por uma senha longa e única:

   ```sql
   CREATE USER 'continental_app'@'localhost' IDENTIFIED BY 'SUBSTITUA_POR_UMA_SENHA_FORTE';
   GRANT SELECT, INSERT, UPDATE, DELETE ON continental_saude.* TO 'continental_app'@'localhost';
   FLUSH PRIVILEGES;
   ```

3. Crie `.env.local` a partir do modelo:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   Configure `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER` e `MYSQL_PASSWORD`. O MySQL remoto exige TLS: defina `MYSQL_SSL=true` e `MYSQL_SSL_CA` para o caminho do certificado CA confiável fornecido pelo host (a validação do certificado permanece habilitada). Gere um segredo de sessão com:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
   ```

   Cole o resultado em `APP_SESSION_SECRET`. Em produção, use `APP_COOKIE_SECURE=true` (cookies ficam sempre `Secure` em produção). Para desenvolvimento local via HTTP, `APP_COOKIE_SECURE=false`.

4. Se estiver atualizando um banco já existente, aplique a migração de vínculo com a conta administrativa do MySQL:

   ```powershell
   Get-Content .\database\migrations\003_user_employee_link.sql | & 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe' -u root -p
   ```

   Em uma instalação nova, `database/schema.sql` já inclui essa alteração.

5. Instale as dependências, crie a primeira conta de administrador e execute:

   ```powershell
   npm.cmd install
   npm.cmd run create-user
   npm.cmd run dev
   ```

   O comando `create-user` solicita usuário, nome exibido e senha (mínimo 12 caracteres) sem salvar a senha em texto simples. Entre em `http://localhost:3000` com as credenciais criadas.

## Schema e consultas

- `database/schema.sql`: tabelas InnoDB, migrações iniciais, índices de criação, vínculo de contas com colaboradores e metadados de arquivos privados.
- `database/migrations/`: alterações incrementais para bancos que já foram inicializados.
- `database/queries.sql`: exemplos das operações usadas pela API.
- Os módulos enviam operações tipadas para `/api/data/{tabela}`. Tabelas e campos são validados no servidor e valores são enviados como parâmetros; a conexão MySQL não é exposta ao navegador.
- Cada tabela de domínio armazena o conteúdo do módulo em uma coluna JSON `payload`, mantendo `id`, `created_at` e `updated_at` relacionais. Isso preserva os campos existentes dos módulos e permite que o schema evolua sem descartar dados. Índices adicionais ou colunas normalizadas devem ser criados conforme consultas e relatórios forem estabilizados.
- Para adicionar campos a um módulo, atualize o payload enviado pelo módulo; para adicionar uma tabela, inclua-a no schema e na lista permitida em `app/api/data/[table]/route.ts`.

## Acesso e arquivos

- Em produção, configure TLS e certificado válido no provedor de hospedagem ou proxy reverso, redirecione HTTP para HTTPS e encaminhe `X-Forwarded-Proto` e `X-Forwarded-Host` com os valores reais, substituindo quaisquer valores enviados pelo cliente. O app também redireciona requisições HTTP em produção e envia HSTS. A emissão e renovação do certificado dependem do domínio e do provedor de hospedagem.
- Cada pessoa entra com usuário e senha próprios. As senhas são armazenadas com scrypt; a sessão assinada fica em cookie `HttpOnly`, `SameSite=Strict`, com validade de 8 horas.
- O primeiro administrador é criado pelo comando `npm.cmd run create-user`. Administradores podem criar contas comuns, liberar módulos e ativar ou desativar usuários pela opção **Usuários** na barra superior. Para liberar **Controle de refeição**, vincule a conta a um colaborador cadastrado; contas restritas a esse módulo ficam limitadas aos próprios registros.
- As permissões de leitura e gravação são verificadas separadamente no servidor para dados e arquivos. Alterações de permissão e desativação de contas passam a valer nas requisições seguintes.
- Os arquivos de atestados, certificados, exames, avaliações Pré-MER e refeições ficam fora da pasta pública, em `FILE_STORAGE_DIR`, e são servidos apenas a uma sessão autenticada.
- O limite de upload é 20 MB por arquivo. Backups do MySQL e do diretório de arquivos devem ser feitos juntos.
- O armazenamento local em disco requer um servidor persistente e compartilhado entre instâncias. Para hospedagem serverless ou múltiplas máquinas, configure um volume durável ou migre o adaptador de arquivos para armazenamento privado compatível.
- Antes de disponibilizar dados médicos fora de uma rede confiável, configure HTTPS, rate limiting, auditoria e políticas de retenção adequadas.

## Verificações

```powershell
npm.cmd run lint
npx.cmd tsc --noEmit
npm.cmd run build
npm.cmd audit
```
