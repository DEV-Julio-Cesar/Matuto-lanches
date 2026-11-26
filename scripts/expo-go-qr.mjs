import { createRequire } from 'node:module';
import { URL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(root, 'mobile/package.json'));
const { toQR } = require('toqr');
const { PNG } = require('pngjs');
const url = process.argv[2];
const apk = url?.startsWith('https://expo.dev/artifacts/eas/') && url.endsWith('.apk');
if (!url?.startsWith('exp://') && !apk)
  throw Error('Informe a URL exp:// ou o link oficial de APK do Expo.');
const host = new URL(url).hostname;
const apiUrl =
  process.argv[3] ||
  (host === 'u.expo.dev' ? 'http://IP-DO-COMPUTADOR:3333' : `http://${host}:3333`);
const qr = toQR(url),
  side = Math.sqrt(qr.length),
  margin = 4,
  scale = 12,
  size = (side + margin * 2) * scale;
const png = new PNG({ width: size, height: size });
for (let y = 0; y < size; y++)
  for (let x = 0; x < size; x++) {
    const col = Math.floor(x / scale) - margin,
      row = Math.floor(y / scale) - margin;
    const black = row >= 0 && col >= 0 && row < side && col < side && qr[row * side + col] === 1;
    const offset = (y * size + x) * 4;
    png.data[offset] = png.data[offset + 1] = png.data[offset + 2] = black ? 0 : 255;
    png.data[offset + 3] = 255;
  }
const out = path.join(root, apk ? 'artifacts/apk' : 'artifacts/expo-go');
mkdirSync(out, { recursive: true });
writeFileSync(
  path.join(out, apk ? 'Instalar-APK-Expo.png' : 'Expo-Go-Matuto.png'),
  PNG.sync.write(png),
);
writeFileSync(
  path.join(out, apk ? 'INSTALACAO-EXPO.txt' : 'CONEXAO.txt'),
  apk
    ? `APK hospedado no Expo: ${url}\nAbra no navegador Android ou leia o QR pela câmera do celular. Confirme o download e a instalação.\nServidor da loja: ${apiUrl}\n`
    : `Expo Go: ${url}\nServidor da loja: ${apiUrl}\nPara acessar a API local, celular e computador devem estar na mesma rede. Bluetooth exige APK nativo.\n${host === 'u.expo.dev' ? 'Entre no Expo Go com a conta proprietária do projeto. A prévia está publicada no Expo; o backend permanece local.\n' : ''}`,
);
console.log('QR code gerado para ' + url);
