# Matuto-Lanches

Primeira implementação do sistema web + Android, com API local e réplica de consulta preparada para Render/Neon. Requisitos confirmados estão no [Cérebro do Projeto](c_rebro_do_projeto_gastromobile_os.md).

## Executar no computador Windows

Requer Node.js 24 LTS e npm. No diretório do projeto:

```powershell
npm.cmd install
node scripts/init.mjs
npm.cmd run setup
npm.cmd run dev
```

Painel de desenvolvimento: **http://localhost:5173**. API: **http://localhost:3333/api/health**.

O preparo cria `backend/.env` com segredos aleatórios, sem sobrescrever arquivo existente. Consulte **ADMIN_EMAIL e ADMIN_PASSWORD** nele para entrar. Não compartilhe nem versione esse arquivo. O seed preserva usuário existente e só insere produtos demonstrativos em banco vazio. Alterar ADMIN_PASSWORD depois do seed não troca a senha já gravada.

Para servir tudo em uma única porta:

```powershell
npm.cmd run build
npm.cmd start
```

Acesse **http://localhost:3333**. Alternativamente execute `scripts/start-local.ps1`. Esse script prepara a aplicação e inicia no terminal; não instala serviço Windows nem altera firewall.

## Android

APK de teste gerado: `artifacts/apk/Matuto-Lanches-0.1.0.apk`. Assinatura e conteúdo verificados; ainda sem teste em aparelho físico. Instruções de compilação e conexão em [APK_ANDROID.md](docs/APK_ANDROID.md).

Para a prévia Expo Go: na pasta mobile, execute `npx expo start --go --lan`, abra o Expo Go compatível com SDK 58 no Android e leia o QR do terminal. Celular e computador devem estar na mesma rede. No aplicativo, use o IP do computador com porta 3333 como servidor da loja. Expo Go não gera instalador e não inclui a biblioteca Bluetooth personalizada; esse recurso usa o APK nativo.

Também há [prévia publicada na conta Expo](docs/EXPO_PUBLICACAO.md), na branch expo-go de [@dev-julio-cesar/matuto-lanches](https://expo.dev/accounts/dev-julio-cesar/projects/matuto-lanches). Entre no Expo Go com essa conta e use o QR da publicação. O servidor da loja continua local; o APK anterior não recebe essa atualização automaticamente.

```powershell
cd mobile
npm.cmd install
npm.cmd run start
```

Informe no aplicativo `http://IP-DO-COMPUTADOR:3333`, nunca localhost do celular. Computador e celulares precisam estar na mesma rede. Para Bluetooth, instale Android Studio/JDK/SDK e execute `npm.cmd run android`, ou gere APK com o perfil preview do EAS após configurar sua conta. **Expo Go não contém o módulo de impressão Bluetooth.** O modelo de impressora ainda depende de aquisição e validação.

O app salva sessão em SecureStore e pedidos em SQLite. Filas de sincronização e impressão são independentes; conflitos ficam visíveis. Não desinstale nem limpe dados de um celular com pedidos pendentes. Os dados locais precisam de proteção do aparelho; SQLCipher ainda não está configurado. No EAS, o arquivo enviado precisa incluir também `packages/core` e o lockfile da raiz; configure o repositório como monorepo antes do build remoto.

## Render + Neon

`render.yaml` prepara um serviço gratuito de **consulta**. Configure DATABASE_URL do Neon com TLS, SYNC_TOKEN forte (mínimo 32 caracteres), WEB_ORIGIN com a URL HTTPS do serviço e STORE_ID. JWT_SECRET é gerado pelo Render. O build gera Prisma para PostgreSQL e o início aplica migrations versionadas com `db:migrate`. Não houve teste em uma conta Neon real.

Na loja, mantenha DB_PROVIDER=sqlite e configure em `backend/.env`:

```dotenv
INSTANCE_ROLE=local
STORE_ID=matuto-principal
CLOUD_SYNC_URL=https://SEU-SERVICO.onrender.com
SYNC_TOKEN=MESMO-SEGREDO-CONFIGURADO-NA-REPLICA
```

Não use os placeholders como segredo. Reinicie a API. Snapshots enviados a cada 30 segundos quando houver alteração; heartbeat de até cinco minutos. A loja continua operando sem internet. A nuvem recebe registros pessoais/financeiros e hashes de senha; use contas da empresa e configure os segredos somente nos ambientes apropriados. Não houve publicação nem conexão ao Neon nesta entrega: essas contas não foram fornecidas.

## Backup local

Execute `node scripts/backup.mjs` dentro de `backend`. O script usa backup consistente do SQLite e grava um arquivo criptografado em `backups/`. BACKUP_KEY fica no .env; guarde uma cópia fora deste computador. Sem essa chave não será possível restaurar.

Para testar restauração, ainda em backend: `node scripts/backup.mjs restore CAMINHO.matuto NOVO_ARQUIVO.db`. O destino precisa ser novo; o script não sobrescreve banco ativo. Confira os dados e a versão da réplica antes de promover um backup restaurado. Agendamento, cópia externa e retenção devem ser configurados na implantação.

## Verificar

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run build
cd mobile
npm.cmd run check
npm.cmd run export:android
```

Documentação: [arquitetura e limitações](docs/ARQUITETURA.md), [API](docs/API.md), [homologação](docs/HOMOLOGACAO.md). Não usar o cadastro demonstrativo para vendas reais. Esta versão ainda exige homologação de equipamentos, rede e recuperação antes de operar.
