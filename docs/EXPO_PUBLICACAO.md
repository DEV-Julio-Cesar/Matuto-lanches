# Publicação no Expo — Matuto-Lanches

## APK hospedado para instalação

O usuário também solicitou baixar o APK pelo Expo. O binário local já assinado foi enviado com `eas upload` e registrado como **FINISHED / ANDROID / INTERNAL**, sem recompilar ou trocar sua assinatura.

- [Página de instalação no Expo](https://expo.dev/accounts/dev-julio-cesar/projects/matuto-lanches/builds/46f992c5-ab4c-46d0-90bb-87bc0fe7eb7a).
- [Download direto do APK](https://expo.dev/artifacts/eas/54ZlQr-ZZWu6gaPW85QftUKOtk7NEbNAWTUEJL1GTt4.apk).
- ID do registro: `46f992c5-ab4c-46d0-90bb-87bc0fe7eb7a`.
- Download conferido: HTTP 200, 40.192.480 bytes, mesmo tamanho do APK local.
- Expiração informada pelo serviço: `2027-02-14T00:02:35.954Z`; se o arquivo expirar, reenviar o APK e atualizar os links.
- QR de instalação em `artifacts/apk/Instalar-APK-Expo.png`. Esse QR abre o download no navegador Android; o QR de prévia abaixo abre no Expo Go.

## Prévia Expo Go

Prévia Android publicada em 15/11/2026 às 19:03, horário de São Paulo.

- Conta proprietária: **dev-julio-cesar**.
- [Projeto no painel Expo](https://expo.dev/accounts/dev-julio-cesar/projects/matuto-lanches).
- Project ID: `df782bdb-8aed-4ee0-bd22-c5e601e6dd56`.
- Branch: `expo-go`. Ambiente de publicação: `preview`.
- Runtime de prévia: `exposdk:58.0.0`, para Expo Go compatível com SDK 58.
- Grupo: `3b3adf68-72fd-49b7-88a3-6e95d5af90bb`.
- Atualização Android: `01a1e13c-e044-796d-9702-51b8f36defa0`.
- [QR Code oficial da publicação](https://qr.expo.dev/eas-update?projectId=df782bdb-8aed-4ee0-bd22-c5e601e6dd56&groupId=3b3adf68-72fd-49b7-88a3-6e95d5af90bb).
- Link retornado pelo gerador oficial: `exp://u.expo.dev/df782bdb-8aed-4ee0-bd22-c5e601e6dd56/group/3b3adf68-72fd-49b7-88a3-6e95d5af90bb`.

## Abrir

Entre no Expo Go Android com a conta proprietária **dev-julio-cesar**, compatível com SDK 58. No painel, entre no projeto e abra a atualização da branch expo-go, ou escaneie o QR oficial. A publicação foi consultada novamente por `eas update:view` após o upload.

A prévia vem do serviço Expo, sem depender do Metro local. Login e sincronização dos pedidos ainda usam o servidor da loja: celular e computador precisam se alcançar pela rede local. Nesta máquina, endereço observado: `http://192.168.1.109:3333`, sujeito a mudança pelo roteador.

Bluetooth personalizado exige o APK próprio e não está disponível no Expo Go. Não houve homologação física de celular ou impressora.

## O que foi enviado

Publicação via EAS Update: bundle Android e metadados necessários da aplicação. Não foi enviado o banco do servidor, backup, arquivo de ambiente ou chave privada de assinatura. Não houve build APK na nuvem nesta etapa; o APK entregue anteriormente foi compilado e assinado localmente.

O EAS instalou `expo-updates` na preparação da publicação. O APK local 0.1.0 já distribuído não foi recompilado com essa biblioteca nem recebe essas atualizações automaticamente. Para habilitar OTA em um aplicativo nativo futuro, configurar runtime compatível com seus módulos nativos, prebuild e novo APK assinado com a chave preservada. O runtime de SDK desta publicação destina-se à prévia Expo Go; não usar como política genérica para todas as futuras versões nativas.

## Repetir uma publicação de prévia

Com a mesma conta autenticada, na pasta mobile:

```powershell
$env:EAS_NO_VCS='1'
$env:CI='1'
npx.cmd --yes eas-cli@latest update --branch expo-go --platform android --environment preview --message 'Descrição da atualização' --non-interactive --emit-metadata
```

O projeto ainda não possui repositório Git inicializado. Este comando exporta e publica bundle/assets; não é uma instrução para enviar o monorepo completo ao EAS Build. Configure a raiz e a inclusão de packages/core antes de um build remoto. Mantenha .easignore e .gitignore protegendo dados/segredos.
