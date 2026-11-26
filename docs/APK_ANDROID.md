# APK Android — Matuto-Lanches

## Compilação local

A ferramenta prepara Java 21 e o SDK Android de forma portátil em `.tools`, sem alterar JAVA_HOME ou PATH permanentemente no Windows. Os arquivos baixados inicialmente são conferidos por SHA-256. Dependências e caches do Gradle ficam em `.gradle`.

1. Preparar ferramentas: executar `scripts/prepare-android.ps1` em PowerShell com permissão para scripts locais.
2. Instalar no SDK: platform-tools, plataforma Android 37.0, build-tools 37.0.0, NDK 27.1.12297006 e CMake 3.22.1, aceitando as licenças necessárias.
3. Na pasta mobile: `npx expo prebuild --platform android --no-install`.
4. Na raiz: executar `scripts/build-apk.ps1`. O script configura a assinatura interna e executa assembleRelease, incluindo JavaScript/Hermes no pacote.

Saída esperada após sucesso: `artifacts/apk/Matuto-Lanches-0.1.0.apk`. O perfil contempla celulares ARM de 32 e 64 bits; não é uma compilação para emuladores x86. O APK usa build release sem depender de Expo Go ou Metro, mas é destinado à validação interna desta primeira versão.

## Assinatura

A chave própria e sua configuração ficam em `.tools/signing`, ignoradas no versionamento. Nenhuma senha é inserida no código Android. Preserve uma cópia segura da pasta de assinatura: atualizações instaladas por cima do aplicativo precisam da mesma chave. Não compartilhar esses arquivos junto do APK. Publicação em loja e custódia definitiva da chave exigem preparação específica.

## Conectar à loja

- Inicie a API/painel no computador com `npm run dev` ou `npm start` após o build.
- Celular e computador devem estar no mesmo Wi-Fi.
- No campo Servidor do aplicativo, informe `http://IP-DO-COMPUTADOR:3333`. `localhost` no celular aponta para o próprio telefone.
- Entre com a conta cadastrada pelo gerente. O instalador não inclui senhas do sistema.
- Na primeira entrada é preciso alcançar o servidor. Depois, pedidos podem ser guardados em modo isolado, conforme as regras documentadas.

O plugin nativo permite HTTP para a rede local nesta versão de teste, desabilita backup automático do aplicativo e remove permissões de sobreposição/armazenamento externo que não são necessárias. Antes de uso operacional, provisionar a rede segura prevista na arquitetura.

## Impressora

Pareie uma impressora Bluetooth SPP compatível nas configurações do Android e selecione-a em Ajustes do aplicativo. O pacote inclui o módulo nativo de Bluetooth; isso não substitui a homologação com a impressora real. Conferir papel e preparo antes de reimprimir.

## Verificação do artefato

Após a compilação: verificar assinatura com apksigner, identificação/SDK/arquiteturas com aapt e presença do bundle JavaScript. Registrar SHA-256 ao lado do arquivo. A verificação estrutural não equivale a teste de execução em celular físico.

## Compatibilidade da compilação Windows

O plugin `mobile/plugins/withMatutoAndroid.cjs` mantém ajustes nativos no prebuild. `android-compat.gradle` habilita BuildConfig no módulo Bluetooth, que utiliza BuildConfig.DEBUG e não recebe mais essa classe por padrão no AGP atual. No Windows, configura o CMake do Expo Modules Core para não entrar no ciclo de regeneração do Ninja observado com arquivos prefab opcionais; o Gradle continua responsável pela configuração nativa.

O script de assinatura reaplica esses ajustes ao projeto nativo existente sem apagar caches. O empacotador Metro acompanha apenas o aplicativo, o pacote core e as dependências necessárias, sem percorrer SDK/JDK e caches do Gradle.
