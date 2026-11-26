import { readFileSync, writeFileSync } from 'node:fs';
const p = JSON.parse(readFileSync('mobile/package.json', 'utf8'));
const bundle = JSON.parse(
  readFileSync('mobile/node_modules/expo/bundledNativeModules.json', 'utf8'),
);
for (const name of [
  'react',
  'react-native',
  'expo-status-bar',
  'expo-sqlite',
  'expo-secure-store',
  'expo-crypto',
])
  p.dependencies[name] = bundle[name];
p.devDependencies['@types/react'] = '^19.1.0';
writeFileSync('mobile/package.json', JSON.stringify(p, null, 2) + '\n');
