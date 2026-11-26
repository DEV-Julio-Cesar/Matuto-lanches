import { PermissionsAndroid, Platform, NativeModules } from 'react-native';
// O módulo exige build nativo Android; não está disponível no Expo Go.
async function bluetooth() {
  if (!NativeModules.RNBluetoothClassic)
    throw Error('Bluetooth exige build Android nativo. Não funciona no Expo Go.');
  const module = await import('react-native-bluetooth-classic');
  return module.default;
}
export async function pairedPrinters() {
  if (Platform.OS !== 'android') throw Error('Impressão disponível somente no Android.');
  if (Number(Platform.Version) >= 31) {
    const granted = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
    ]);
    if (Object.values(granted).some((v) => v !== 'granted'))
      throw Error('Autorize o Bluetooth para imprimir.');
  }
  const bt = await bluetooth();
  if (!(await bt.isBluetoothEnabled()))
    throw Error('Ative o Bluetooth e pareie a impressora nas configurações do Android.');
  return bt.getBondedDevices();
}
export async function printReceipt(address: string, text: string, reprint = false) {
  if (!address) throw Error('Selecione uma impressora pareada em Configurações.');
  const bt = await bluetooth();
  const device = await bt.connectToDevice(address, {
    connectorType: 'rfcomm',
    connectionType: 'delimited',
    charset: 'UTF-8',
  });
  // ASCII evita diferenças de code page entre impressoras. Confirmar papel 58/80 mm no hardware.
  const plain =
    (reprint ? '*** REIMPRESSAO ***\n' : '') +
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\x20-\x7E\n]/g, '');
  try {
    await device.write('\x1b@' + plain + '\n\n\n', 'utf-8');
  } finally {
    await device.disconnect();
  }
  // Escrita Bluetooth concluída não comprova saída física do papel.
}
