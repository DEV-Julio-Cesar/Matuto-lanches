import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const projectGradle = path.join(root, 'mobile/android/build.gradle');
const projectContents = readFileSync(projectGradle, 'utf8');
if (!projectContents.includes('MATUTO_ANDROID_COMPAT'))
  writeFileSync(
    projectGradle,
    projectContents +
      '\n' +
      readFileSync(path.join(root, 'mobile/plugins/android-compat.gradle'), 'utf8'),
  );
const folder = path.join(root, '.tools/signing');
mkdirSync(folder, { recursive: true });
const keystore = path.join(folder, 'matuto-internal.jks');
if (!existsSync(keystore)) {
  const password = randomBytes(24).toString('hex');
  execFileSync(
    path.join(root, '.tools/jdk/bin/keytool.exe'),
    [
      '-genkeypair',
      '-noprompt',
      '-keystore',
      keystore,
      '-storetype',
      'JKS',
      '-alias',
      'matuto-internal',
      '-keyalg',
      'RSA',
      '-keysize',
      '3072',
      '-validity',
      '10000',
      '-dname',
      'CN=Matuto-Lanches Testes, OU=Atendimento, O=Matuto-Lanches, C=BR',
      '-storepass:env',
      'MATUTO_APK_PASSWORD',
      '-keypass:env',
      'MATUTO_APK_PASSWORD',
    ],
    { env: { ...process.env, MATUTO_APK_PASSWORD: password }, stdio: 'pipe' },
  );
  writeFileSync(
    path.join(folder, 'signing.properties'),
    `storeFile=matuto-internal.jks\nstorePassword=${password}\nkeyAlias=matuto-internal\nkeyPassword=${password}\n`,
    { flag: 'wx' },
  );
}
const file = path.join(root, 'mobile/android/app/build.gradle');
let gradle = readFileSync(file, 'utf8');
if (!gradle.includes('MATUTO_INTERNAL_SIGNING')) {
  gradle = gradle.replace(
    '    signingConfigs {',
    `    signingConfigs {
        // MATUTO_INTERNAL_SIGNING: chave local preservada fora do código versionado.
        release {
            def propsFile = rootProject.file('../../.tools/signing/signing.properties')
            def props = new Properties()
            propsFile.withInputStream { props.load(it) }
            storeFile new File(propsFile.parentFile, props.getProperty('storeFile'))
            storePassword props.getProperty('storePassword')
            keyAlias props.getProperty('keyAlias')
            keyPassword props.getProperty('keyPassword')
        }`,
  );
  gradle = gradle.replace(
    /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?signingConfig signingConfigs\.)debug/,
    '$1release',
  );
  writeFileSync(file, gradle);
}
console.log(
  'Assinatura interna configurada. Chave preservada em .tools/signing; nenhum segredo exibido.',
);
