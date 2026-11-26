import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const apk = path.join(root, 'artifacts/apk/Matuto-Lanches-0.1.0.apk');
if (!existsSync(apk)) throw Error('APK ainda não gerado.');
const tools = path.join(root, '.tools/android-sdk/build-tools/37.0.0');
const signature = execFileSync(
  path.join(root, '.tools/jdk/bin/java.exe'),
  ['-jar', path.join(tools, 'lib/apksigner.jar'), 'verify', '--verbose', '--print-certs', apk],
  { encoding: 'utf8' },
);
const badging = execFileSync(path.join(tools, 'aapt.exe'), ['dump', 'badging', apk], {
  encoding: 'utf8',
});
const contents = execFileSync(path.join(tools, 'aapt.exe'), ['list', apk], { encoding: 'utf8' });
if (!badging.includes("name='br.com.matuto.atendimento'")) throw Error('Pacote Android incorreto.');
if (!contents.includes('assets/index.android.bundle')) throw Error('Bundle JavaScript ausente.');
if (!contents.includes('lib/arm64-v8a/')) throw Error('Bibliotecas ARM64 ausentes.');
if (!contents.includes('lib/armeabi-v7a/')) throw Error('Bibliotecas ARM32 ausentes.');
if (badging.includes('application-debuggable'))
  throw Error('Build indevidamente marcado como depurável.');
const digest = createHash('sha256').update(readFileSync(apk)).digest('hex');
writeFileSync(apk + '.sha256', `${digest}  ${path.basename(apk)}\n`);
writeFileSync(
  path.join(root, 'artifacts/apk/VERIFICACAO.txt'),
  `${signature}\n${badging}\nSHA-256: ${digest}\nBundle JavaScript e bibliotecas ARM32/ARM64 presentes. Sem instalação em aparelho físico.\n`,
);
console.log(signature);
console.log(
  badging
    .split('\n')
    .filter((line) =>
      /^(package:|sdkVersion:|targetSdkVersion:|native-code:|application-label:)/.test(line),
    )
    .join('\n'),
);
console.log('APK verificado. SHA-256: ' + digest);
