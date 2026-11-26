import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  Alert,
  Switch,
  SafeAreaView,
  ActivityIndicator,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Crypto from 'expo-crypto';
import {
  money,
  centsInput,
  totals,
  receipt,
  orderInput,
  type Tab,
  type Product,
  type User,
  type OrderInput,
} from '../packages/core/src/index';
import {
  cache,
  cached,
  credential,
  pending,
  saveOrder,
  updateOrder,
  type Pending,
} from './src/storage';
import { pairedPrinters, printReceipt } from './src/printer';
type Session = { url: string; token: string; user: User };
function MatutoHat() {
  return (
    <View accessible accessibilityLabel="Chapéu de couro nordestino" style={s.hat}>
      <View style={s.hatCrown} />
      <View style={s.hatBand} />
      <View style={s.hatBrim} />
      <View style={[s.hatFold, { left: 1, transform: [{ rotate: '-24deg' }] }]} />
      <View style={[s.hatFold, { right: 1, transform: [{ rotate: '24deg' }] }]} />
      <Text style={s.hatStar}>✦</Text>
    </View>
  );
}
function sessionValid(session: Session) {
  try {
    const payload = JSON.parse(
      atob(session.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')),
    );
    return typeof payload.exp === 'number' && payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}
type Data = { products: Product[]; tabs: Tab[]; customers: { id: string; name: string }[] };
function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[s.button, secondary && s.secondary, disabled && { opacity: 0.4 }]}
    >
      <Text style={[s.buttonText, secondary && { color: '#82502e' }]}>{title}</Text>
    </Pressable>
  );
}
function Input(props: React.ComponentProps<typeof TextInput>) {
  return <TextInput placeholderTextColor="#947e67" {...props} style={[s.input, props.style]} />;
}
export default function App() {
  const [session, setSession] = useState<Session | null>(null),
    [url, setUrl] = useState('http://192.168.0.100:3333'),
    [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [ready, setReady] = useState(false),
    [data, setData] = useState<Data>({ products: [], tabs: [], customers: [] }),
    [online, setOnline] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [screen, setScreen] = useState('mesas'),
    [queue, setQueue] = useState<Pending[]>([]),
    [printer, setPrinter] = useState(''),
    [devices, setDevices] = useState<{ address: string; name: string }[]>([]);
  const [table, setTable] = useState<number | undefined>(),
    [type, setType] = useState<'mesa' | 'balcao' | 'retirada'>('mesa'),
    [orderTabId, setOrderTabId] = useState<string | undefined>(),
    [name, setName] = useState(''),
    [cart, setCart] = useState<OrderInput['items']>([]),
    [custom, setCustom] = useState<Product | null>(null),
    [additionName, setAdditionName] = useState(''),
    [additionPrice, setAdditionPrice] = useState(''),
    [extras, setExtras] = useState<{ name: string; price: number }[]>([]),
    [removals, setRemovals] = useState(''),
    [note, setNote] = useState(''),
    [selected, setSelected] = useState<string | null>(null),
    [payAmount, setPayAmount] = useState(''),
    [payMethod, setPayMethod] = useState('pix'),
    [customerId, setCustomerId] = useState(''),
    [managerEmail, setManagerEmail] = useState(''),
    [managerPassword, setManagerPassword] = useState('');
  const syncing = useRef(false),
    paymentId = useRef(Crypto.randomUUID());
  useEffect(() => {
    (async () => {
      try {
        const saved = await credential.get();
        if (saved) {
          const v: Session = JSON.parse(saved);
          setSession(v);
          setUrl(v.url);
          const d = await cached<Data>(`state:${v.user.id}`);
          if (d) setData(d);
        }
        setPrinter((await cached<string>('printer')) || '');
      } catch {
        setMessage('Não foi possível restaurar a sessão. Entre novamente.');
      } finally {
        setReady(true);
      }
    })();
  }, []);
  async function request(
    path: string,
    body?: unknown,
    method = body ? 'POST' : 'GET',
    sess = session,
  ) {
    if (!sess) throw Error('Entre no sistema.');
    let r: Response;
    try {
      r = await fetch(`${sess.url}/api${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.token}` },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      setOnline(false);
      throw Error('Sem comunicação com o servidor local.');
    }
    const result = await r.json();
    if (!r.ok) {
      if (r.status === 401) {
        setOnline(false);
        throw Error(
          'Sessão expirada. Reconecte e entre novamente; seus pedidos locais foram preservados.',
        );
      }
      throw Error(result.error || 'Operação não concluída.');
    }
    return result;
  }
  async function refresh(sess = session) {
    if (!sess) return;
    try {
      const d = await request('/state', undefined, 'GET', sess);
      setData(d);
      setOnline(true);
      await cache(`state:${sess.user.id}`, d);
    } catch {
      setOnline(false);
    }
    setQueue(await pending(sess.user.id));
  }
  async function sync(sess = session) {
    if (!sess || syncing.current) return;
    syncing.current = true;
    try {
      const orders = await pending(sess.user.id);
      for (const o of orders.filter((o) => o.syncStatus === 'pendente')) {
        try {
          await request('/orders', o.payload, 'POST', sess);
          await updateOrder(o.id, 'syncStatus', 'sincronizado');
        } catch (e) {
          const msg = (e as Error).message;
          if (msg.includes('Sem comunicação') || msg.includes('Sessão expirada')) break;
          await updateOrder(o.id, 'syncStatus', 'conflito', msg);
        }
      }
      await refresh(sess);
    } finally {
      syncing.current = false;
    }
  }
  useEffect(() => {
    if (!session) return;
    void sync(session);
    const timer = setInterval(() => void sync(session), 10000);
    return () => clearInterval(timer);
  }, [session]);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await fn();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function print(o: Pending, reprint = false) {
    if (!session || !sessionValid(session))
      throw Error(
        'Sessão vencida. Entre novamente pelo Wi-Fi da loja. O pedido salvo foi preservado.',
      );
    try {
      await updateOrder(o.id, 'printStatus', 'enviando');
      await printReceipt(printer, o.receipt, reprint);
      await updateOrder(o.id, 'printStatus', 'enviado');
      setMessage('Enviado ao Bluetooth. Confira a impressão física.');
    } catch (e) {
      await updateOrder(o.id, 'printStatus', 'falha', (e as Error).message);
      setMessage(`Pedido salvo. Impressão pendente: ${(e as Error).message}`);
    }
    if (session) setQueue(await pending(session.user.id));
  }
  const tab = data.tabs.find((t) => t.id === selected);
  const availableProducts = data.products.map((p) => ({
    ...p,
    stock: Math.max(
      0,
      p.stock -
        queue
          .filter((o) => o.syncStatus !== 'sincronizado')
          .flatMap((o) => o.payload.items)
          .filter((i: any) => i.productId === p.id)
          .reduce((sum: number, i: any) => sum + i.quantity, 0),
    ),
  }));
  if (!ready)
    return (
      <SafeAreaView style={s.center}>
        <ActivityIndicator color="#82502e" />
        <Text>Preparando a casa…</Text>
      </SafeAreaView>
    );
  if (!session)
    return (
      <SafeAreaView style={s.root}>
        <StatusBar style="dark" />
        <ScrollView contentContainerStyle={s.login}>
          <View style={s.brandRow}>
            <MatutoHat />
            <Text style={s.logo}>
              matuto<Text style={{ color: '#dc9c58' }}>.</Text>
            </Text>
          </View>
          <Text style={s.eyebrow}>LANCHES · ATENDIMENTO</Text>
          <Text style={s.heading}>Vamos atender bem.</Text>
          <Text style={s.muted}>Conecte ao Wi-Fi da loja para entrar pela primeira vez.</Text>
          <Text style={s.label}>Servidor local da loja</Text>
          <Input value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" />
          <Text style={s.label}>E-mail</Text>
          <Input
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Text style={s.label}>Senha</Text>
          <Input value={password} onChangeText={setPassword} secureTextEntry />
          {!!message && <Text style={s.alert}>{message}</Text>}
          <Button
            title={busy ? 'Entrando…' : 'Entrar'}
            disabled={busy}
            onPress={() =>
              void run(async () => {
                if (!/^https?:\/\//.test(url)) throw Error('Informe uma URL http:// ou https://.');
                const r = await fetch(`${url.replace(/\/$/, '')}/api/auth/login`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ email, password }),
                  signal: AbortSignal.timeout(10000),
                });
                const result = await r.json();
                if (!r.ok) throw Error(result.error);
                const sess = { url: url.replace(/\/$/, ''), ...result };
                await credential.save(sess);
                setSession(sess);
                setPassword('');
                await refresh(sess);
              })
            }
          />
        </ScrollView>
      </SafeAreaView>
    );
  return (
    <SafeAreaView style={s.root}>
      <StatusBar style="dark" />
      <View style={s.header}>
        <View>
          <View style={s.brandRow}>
            <MatutoHat />
            <Text style={s.logo}>matuto.</Text>
          </View>
          <Text style={s.muted}>
            {session.user.name} · {online ? 'Servidor conectado' : 'Modo isolado'}
          </Text>
        </View>
        <Text style={[s.badge, { backgroundColor: online ? '#e1e8cd' : '#f8e5ca' }]}>
          {online ? 'ONLINE' : 'OFFLINE'}
        </Text>
      </View>
      <View style={s.nav}>
        {[
          ['mesas', 'Mesas'],
          ['pedido', 'Novo pedido'],
          ['fila', 'Fila'],
          ['config', 'Ajustes'],
        ].map(([id, label]) => (
          <Pressable
            key={id}
            onPress={() => {
              setScreen(id);
              setSelected(null);
            }}
            style={[s.navItem, screen === id && s.navActive]}
          >
            <Text style={screen === id ? s.navTextActive : s.muted}>
              {label}
              {id === 'fila'
                ? ` (${queue.filter((q) => q.syncStatus !== 'sincronizado' || q.printStatus !== 'enviado').length})`
                : ''}
            </Text>
          </Pressable>
        ))}
      </View>
      {!!message && (
        <Pressable onPress={() => setMessage('')}>
          <Text style={s.alert}>{message}</Text>
        </Pressable>
      )}
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        {screen === 'mesas' && !tab && (
          <>
            <Text style={s.heading}>O salão da casa</Text>
            <Text style={s.muted}>Selecione a mesa para atender.</Text>
            <View style={s.grid}>
              {Array.from({ length: 100 }, (_, i) => i + 1).map((n) => {
                const t = data.tabs.find((t) => t.tableNumber === n && t.type === 'mesa');
                return (
                  <Pressable
                    key={n}
                    style={[s.table, t && s.occupied]}
                    onPress={() => {
                      setTable(n);
                      setType('mesa');
                      setOrderTabId(undefined);
                      if (t) setSelected(t.id);
                      else {
                        setName('');
                        setScreen('pedido');
                      }
                    }}
                  >
                    <Text style={s.eyebrow}>MESA</Text>
                    <Text style={s.tableNumber}>{String(n).padStart(2, '0')}</Text>
                    <Text style={s.muted}>{t ? money(totals(t).remaining) : 'Livre'}</Text>
                    {t && (
                      <Text numberOfLines={1} style={s.muted}>
                        {t.customerName}
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
            <Text style={s.subheading}>Balcão e retirada</Text>
            {data.tabs
              .filter((t) => t.type !== 'mesa')
              .map((t) => (
                <Pressable key={t.id} style={s.card} onPress={() => setSelected(t.id)}>
                  <Text style={s.strong}>
                    #{t.number} · {t.customerName}
                  </Text>
                  <Text>
                    {t.type} · {money(totals(t).remaining)}
                  </Text>
                </Pressable>
              ))}
          </>
        )}
        {screen === 'mesas' && tab && (
          <>
            <Button secondary title="Voltar ao salão" onPress={() => setSelected(null)} />
            <Text style={s.heading}>
              {tab.tableNumber ? `Mesa ${tab.tableNumber}` : `Pedido #${tab.number}`}
            </Text>
            <Text style={s.muted}>{tab.customerName}</Text>
            {tab.items.map((i) => (
              <View key={i.id} style={s.card}>
                <Text style={s.strong}>
                  {i.quantity}× {i.name}
                </Text>
                <Text style={s.muted}>
                  {i.additions.map((a) => `+ ${a.name}`).join(', ')}{' '}
                  {i.removals.map((r) => `sem ${r}`).join(', ')}
                </Text>
                <Text style={s.muted}>
                  {i.note} · {i.authorName}
                </Text>
                <Text>
                  {money(i.quantity * (i.unitPrice + i.additions.reduce((s, a) => s + a.price, 0)))}
                </Text>
              </View>
            ))}
            <Button
              secondary
              title="Adicionar itens à mesa"
              onPress={() => {
                setTable(tab.tableNumber || undefined);
                setType(tab.type);
                setName(tab.customerName);
                setOrderTabId(tab.id);
                setScreen('pedido');
                setSelected(null);
              }}
            />
            <View style={s.row}>
              <Text>Taxa de serviço (10%)</Text>
              <Switch
                value={tab.service}
                disabled={!online || busy}
                onValueChange={(service) =>
                  void run(async () => {
                    await request(`/tabs/${tab.id}/service`, { service }, 'PATCH');
                    await refresh();
                  })
                }
              />
            </View>
            <Text style={s.subheading}>Saldo: {money(totals(tab).remaining)}</Text>
            {tab.payments.map((p) => (
              <Text key={p.id} style={s.muted}>
                {p.method}: {money(p.amount)} · {p.authorName}
              </Text>
            ))}
            {!online && (
              <Text style={s.alert}>
                Recebimentos e fechamento exigem conexão com o servidor local.
              </Text>
            )}
            <Text style={s.label}>Valor recebido (R$) — aceita pagamento parcial</Text>
            <Input value={payAmount} onChangeText={setPayAmount} keyboardType="decimal-pad" />
            <View style={s.wrap}>
              {['pix', 'dinheiro', 'debito', 'credito', 'fiado'].map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setPayMethod(m)}
                  style={[s.chip, payMethod === m && s.selectedChip]}
                >
                  <Text>{m}</Text>
                </Pressable>
              ))}
            </View>
            {payMethod === 'fiado' && (
              <>
                <Text style={s.label}>Cliente do fiado</Text>
                {data.customers.map((c) => (
                  <Pressable
                    key={c.id}
                    style={[s.chip, customerId === c.id && s.selectedChip]}
                    onPress={() => setCustomerId(c.id)}
                  >
                    <Text>{c.name}</Text>
                  </Pressable>
                ))}
                {!data.customers.length && (
                  <Text style={s.muted}>Peça ao gerente para cadastrar o cliente no painel.</Text>
                )}
                {session.user.role !== 'gerente' && (
                  <>
                    <Input
                      placeholder="E-mail do gerente"
                      value={managerEmail}
                      onChangeText={setManagerEmail}
                      autoCapitalize="none"
                    />
                    <Input
                      placeholder="Senha do gerente"
                      value={managerPassword}
                      onChangeText={setManagerPassword}
                      secureTextEntry
                    />
                  </>
                )}
              </>
            )}
            <Button
              title="Confirmar recebimento"
              disabled={!online || busy}
              onPress={() =>
                void run(async () => {
                  await request(`/tabs/${tab.id}/payments`, {
                    operationId: paymentId.current,
                    method: payMethod,
                    amount: centsInput(payAmount),
                    customerId: customerId || undefined,
                    managerEmail: managerEmail || undefined,
                    managerPassword: managerPassword || undefined,
                  });
                  paymentId.current = Crypto.randomUUID();
                  setManagerPassword('');
                  setPayAmount('');
                  setMessage('Recebimento registrado.');
                  await refresh();
                })
              }
            />
            <Text style={s.muted}>
              Confira o pagamento na maquininha ou no banco antes de registrar.
            </Text>
            <Button
              secondary
              title="Fechar conta"
              disabled={!online || busy || totals(tab).remaining !== 0}
              onPress={() =>
                void run(async () => {
                  await request(`/tabs/${tab.id}/close`, {});
                  setSelected(null);
                  await refresh();
                })
              }
            />
          </>
        )}
        {screen === 'pedido' && !custom && (
          <>
            <Text style={s.heading}>Novo pedido</Text>
            <View style={s.wrap}>
              {(['mesa', 'balcao', 'retirada'] as const).map((t) => (
                <Pressable
                  key={t}
                  style={[s.chip, type === t && s.selectedChip]}
                  onPress={() => {
                    setType(t);
                    setOrderTabId(undefined);
                  }}
                >
                  <Text>{t === 'balcao' ? 'Balcão' : t === 'retirada' ? 'Retirada' : 'Mesa'}</Text>
                </Pressable>
              ))}
            </View>
            {type === 'mesa' && (
              <Input
                placeholder="Mesa (1 a 100)"
                keyboardType="number-pad"
                value={table ? String(table) : ''}
                onChangeText={(v) => {
                  setTable(Number(v) || undefined);
                  setOrderTabId(undefined);
                }}
              />
            )}
            <Input
              placeholder="Nome do cliente"
              value={name}
              onChangeText={setName}
              maxLength={100}
            />
            {!online && (
              <Text style={s.alert}>
                Usando o último estoque conhecido. Disponibilidade será conferida ao sincronizar.
              </Text>
            )}
            <Text style={s.subheading}>Cardápio</Text>
            {availableProducts
              .filter((p) => p.available && p.stock > 0)
              .map((p) => (
                <Pressable
                  style={s.product}
                  key={p.id}
                  onPress={() => {
                    setCustom(p);
                    setExtras([]);
                    setAdditionName('');
                    setAdditionPrice('');
                    setRemovals('');
                    setNote('');
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={s.strong}>{p.name}</Text>
                    <Text style={s.muted}>
                      {p.category} · {p.stock} disponíveis
                    </Text>
                  </View>
                  <Text style={s.strong}>{money(p.price)} ＋</Text>
                </Pressable>
              ))}
            <Text style={s.subheading}>Seu pedido ({cart.length})</Text>
            {cart.map((i, index) => (
              <View key={index} style={s.card}>
                <Text style={s.strong}>
                  {i.quantity}× {data.products.find((p) => p.id === i.productId)?.name}
                </Text>
                <Text style={s.muted}>
                  {i.additions.map((a) => `+ ${a.name} ${money(a.price)}`).join(', ')}{' '}
                  {i.removals.map((r) => `sem ${r}`).join(', ')}
                </Text>
                <View style={s.row}>
                  <Button
                    secondary
                    title="−"
                    onPress={() =>
                      setCart(
                        cart.map((v, n) =>
                          n === index ? { ...v, quantity: Math.max(1, v.quantity - 1) } : v,
                        ),
                      )
                    }
                  />
                  <Button
                    secondary
                    title="＋"
                    onPress={() =>
                      setCart(
                        cart.map((v, n) =>
                          n === index ? { ...v, quantity: Math.min(100, v.quantity + 1) } : v,
                        ),
                      )
                    }
                  />
                  <Button
                    secondary
                    title="Remover"
                    onPress={() => setCart(cart.filter((_, n) => n !== index))}
                  />
                </View>
              </View>
            ))}
            <Button
              title={busy ? 'Salvando…' : 'Salvar pedido e imprimir'}
              disabled={busy || !cart.length}
              onPress={() =>
                void run(async () => {
                  if (!sessionValid(session))
                    throw Error(
                      'Sessão vencida. Entre novamente pelo Wi-Fi da loja antes de salvar novos pedidos.',
                    );
                  if (!name.trim()) throw Error('Informe o nome do cliente.');
                  if (
                    type === 'mesa' &&
                    (!table || table < 1 || table > 100 || !Number.isInteger(table))
                  )
                    throw Error('Informe uma mesa entre 1 e 100.');
                  const id = Crypto.randomUUID(),
                    payload: OrderInput = {
                      operationId: id,
                      type,
                      tableNumber: type === 'mesa' ? table : undefined,
                      customerName: name.trim(),
                      expectedTabId:
                        orderTabId ||
                        (type === 'mesa'
                          ? data.tabs.find((t) => t.type === 'mesa' && t.tableNumber === table)?.id
                          : undefined),
                      items: cart.map((i) => ({
                        ...i,
                        expectedUnitPrice: data.products.find((p) => p.id === i.productId)?.price,
                      })),
                    };
                  orderInput.parse(payload);
                  const localTab: Tab = {
                    id,
                    number: 0,
                    type,
                    tableNumber: table || null,
                    customerName: name,
                    status: 'aberta',
                    service: false,
                    createdAt: new Date().toISOString(),
                    payments: [],
                    items: cart.map((i, n) => ({
                      ...i,
                      id: `${id}-${n}`,
                      name: data.products.find((p) => p.id === i.productId)?.name || 'Produto',
                      unitPrice: data.products.find((p) => p.id === i.productId)?.price || 0,
                      authorId: session.user.id,
                      authorName: session.user.name,
                    })),
                  };
                  await saveOrder({
                    id,
                    ownerId: session.user.id,
                    payload,
                    receipt:
                      `ID LOCAL: ${id}\n` +
                      receipt(localTab).replace('Pedido #0', 'Pedido local (nao sincronizado)'),
                  });
                  setCart([]);
                  setOrderTabId(undefined);
                  setScreen('fila');
                  setMessage('Pedido salvo no aparelho.');
                  const saved = (await pending(session.user.id)).find((p) => p.id === id)!;
                  setQueue(await pending(session.user.id));
                  // Persistência antecede impressão e sincronização. Falha de rede não apaga o pedido.
                  await print(saved);
                  await sync();
                })
              }
            />
          </>
        )}
        {screen === 'pedido' && custom && (
          <>
            <Text style={s.heading}>{custom.name}</Text>
            <Text style={s.muted}>
              {money(custom.price)} · Remover ingredientes mantém o preço.
            </Text>
            <Text style={s.label}>Adicionais (opcionais)</Text>
            {extras.map((a, i) => (
              <View key={i} style={s.row}>
                <Text>
                  + {a.name} · {money(a.price)}
                </Text>
                <Button
                  secondary
                  title="Remover"
                  onPress={() => setExtras(extras.filter((_, n) => n !== i))}
                />
              </View>
            ))}
            <Input placeholder="Ex.: Bacon" value={additionName} onChangeText={setAdditionName} />
            <Input
              placeholder="Valor do adicional em R$"
              value={additionPrice}
              onChangeText={setAdditionPrice}
              keyboardType="decimal-pad"
            />
            <Button
              secondary
              title="Incluir mais um adicional"
              disabled={extras.length >= 20}
              onPress={() =>
                void run(async () => {
                  if (!additionName.trim()) throw Error('Informe o nome do adicional.');
                  setExtras([
                    ...extras,
                    { name: additionName.trim(), price: centsInput(additionPrice) },
                  ]);
                  setAdditionName('');
                  setAdditionPrice('');
                })
              }
            />
            <Text style={s.label}>Retirar (separe por vírgula)</Text>
            <Input placeholder="Cebola, tomate" value={removals} onChangeText={setRemovals} />
            <Text style={s.label}>Observação</Text>
            <Input
              placeholder="Ex.: cortar ao meio"
              value={note}
              onChangeText={setNote}
              multiline
              maxLength={500}
            />
            <Button
              title="Adicionar ao pedido"
              onPress={() =>
                void run(async () => {
                  setCart([
                    ...cart,
                    {
                      productId: custom.id,
                      quantity: 1,
                      additions: [
                        ...extras,
                        ...(additionName.trim()
                          ? [{ name: additionName.trim(), price: centsInput(additionPrice) }]
                          : []),
                      ],
                      removals: removals
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                      note,
                    },
                  ]);
                  setCustom(null);
                })
              }
            />
            <Button secondary title="Voltar" onPress={() => setCustom(null)} />
          </>
        )}
        {screen === 'fila' && (
          <>
            <Text style={s.heading}>Pedidos do aparelho</Text>
            <Text style={s.muted}>Sincronização e impressão têm controles separados.</Text>
            <Button
              secondary
              title="Sincronizar agora"
              disabled={busy}
              onPress={() => void run(() => sync())}
            />
            {queue.length === 0 && <Text style={s.muted}>Nenhum pedido salvo neste aparelho.</Text>}
            {[...queue].reverse().map((o) => (
              <View key={o.id} style={s.card}>
                <Text style={s.strong}>
                  {o.payload.customerName} ·{' '}
                  {o.payload.type === 'mesa' ? `Mesa ${o.payload.tableNumber}` : o.payload.type}
                </Text>
                <Text style={s.muted}>
                  {o.payload.items.length} itens · {new Date(o.createdAt).toLocaleString('pt-BR')}
                </Text>
                <Text>Servidor: {o.syncStatus}</Text>
                <Text>Impressão: {o.printStatus}</Text>
                {o.error && <Text style={s.alert}>{o.error}</Text>}
                {o.syncStatus === 'conflito' && (
                  <Text style={s.muted}>
                    O pedido pode já ter sido impresso. Confira estoque e preparo com o gerente
                    antes de reenviar.
                  </Text>
                )}
                <Button
                  secondary
                  title={
                    o.printStatus === 'enviado'
                      ? 'Reimprimir (via identificada)'
                      : 'Tentar impressão'
                  }
                  disabled={busy}
                  onPress={() =>
                    Alert.alert(
                      'Conferir impressora',
                      'Confira se já saiu papel para evitar preparo duplicado.',
                      [
                        { text: 'Voltar', style: 'cancel' },
                        {
                          text: 'Imprimir',
                          onPress: () => void run(() => print(o, o.printStatus !== 'pendente')),
                        },
                      ],
                    )
                  }
                />
                {o.syncStatus === 'conflito' && (
                  <Button
                    secondary
                    title="Reenviar após conferência do gerente"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await updateOrder(o.id, 'syncStatus', 'pendente');
                        await sync();
                      })
                    }
                  />
                )}
              </View>
            ))}
          </>
        )}
        {screen === 'config' && (
          <>
            <Text style={s.heading}>Ajustes da casa</Text>
            <Text style={s.label}>Servidor local</Text>
            <Text style={s.card}>{session.url}</Text>
            <Text style={s.label}>Impressora Bluetooth</Text>
            <Text style={s.muted}>
              Pareie a impressora no Android. Exige build nativo; não funciona no Expo Go. Modelo
              ainda precisa de teste.
            </Text>
            <Button
              secondary
              title="Listar dispositivos pareados"
              disabled={busy}
              onPress={() => void run(async () => setDevices(await pairedPrinters()))}
            />
            {devices.map((d) => (
              <Pressable
                key={d.address}
                style={[s.card, printer === d.address && s.occupied]}
                onPress={() =>
                  void run(async () => {
                    setPrinter(d.address);
                    await cache('printer', d.address);
                  })
                }
              >
                <Text>{d.name || d.address}</Text>
                <Text style={s.muted}>
                  {d.address} {printer === d.address ? '· selecionada' : ''}
                </Text>
              </Pressable>
            ))}
            {!!printer && <Text style={s.muted}>Selecionada: {printer}</Text>}
            <Text style={s.subheading}>Sessão</Text>
            <Text style={s.muted}>
              Pedidos locais são preservados ao sair e ficam vinculados ao seu usuário.
            </Text>
            <Button
              secondary
              title="Sair do aplicativo"
              onPress={() =>
                void run(async () => {
                  await credential.clear();
                  setSession(null);
                  setData({ products: [], tabs: [], customers: [] });
                  setQueue([]);
                  setCart([]);
                  setOnline(false);
                  setScreen('mesas');
                })
              }
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hat: { width: 52, height: 42 },
  hatCrown: {
    position: 'absolute',
    left: 12,
    top: 3,
    width: 28,
    height: 29,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    backgroundColor: '#ba824b',
    borderWidth: 1.5,
    borderColor: '#633b25',
  },
  hatBand: {
    position: 'absolute',
    left: 12,
    top: 23,
    width: 28,
    height: 6,
    backgroundColor: '#75462d',
  },
  hatBrim: {
    position: 'absolute',
    left: 1,
    top: 26,
    width: 50,
    height: 13,
    borderBottomLeftRadius: 25,
    borderBottomRightRadius: 25,
    backgroundColor: '#a96c3c',
    borderWidth: 1.5,
    borderColor: '#633b25',
  },
  hatFold: {
    position: 'absolute',
    top: 18,
    width: 8,
    height: 17,
    borderRadius: 4,
    backgroundColor: '#a96c3c',
    borderWidth: 1.5,
    borderColor: '#633b25',
  },
  hatStar: { position: 'absolute', left: 20, top: 6, fontSize: 17, color: '#f4dbaa' },
  root: { flex: 1, backgroundColor: '#f7f0e5' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 },
  login: { padding: 28, paddingTop: 70, gap: 8 },
  logo: { fontSize: 32, fontWeight: '900', letterSpacing: -1.5, color: '#82502e' },
  eyebrow: { fontSize: 10, letterSpacing: 1.5, color: '#8b7155', fontWeight: '600' },
  heading: {
    fontSize: 25,
    fontWeight: '700',
    color: '#4e3323',
    marginVertical: 14,
    letterSpacing: -0.6,
  },
  subheading: { fontSize: 18, fontWeight: '700', color: '#4e3323', marginVertical: 18 },
  muted: { fontSize: 12, color: '#806d5b', lineHeight: 19 },
  label: { fontSize: 12, color: '#76563b', marginTop: 16, marginBottom: 7, fontWeight: '600' },
  input: {
    backgroundColor: '#fffdf8',
    borderWidth: 1,
    borderColor: '#e4d2b8',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 14,
    color: '#4e3323',
    marginBottom: 8,
  },
  button: {
    backgroundColor: '#82502e',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginVertical: 7,
  },
  buttonText: { color: '#fffdf8', fontSize: 13, fontWeight: '700' },
  secondary: { backgroundColor: '#fffdf8', borderWidth: 1, borderColor: '#e4d2b8' },
  header: {
    padding: 20,
    paddingTop: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fffdf8',
    borderBottomWidth: 1,
    borderColor: '#e7d9c4',
  },
  badge: { padding: 7, borderRadius: 5, fontSize: 10, color: '#54653b', fontWeight: '700' },
  nav: { flexDirection: 'row', backgroundColor: '#fffdf8', padding: 8, gap: 4 },
  navItem: { flex: 1, padding: 10, alignItems: 'center', borderRadius: 6 },
  navActive: { backgroundColor: '#f0dfc4' },
  navTextActive: { color: '#744727', fontWeight: '600', fontSize: 12 },
  content: { padding: 18, paddingBottom: 50 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 18 },
  table: {
    width: '30.9%',
    borderWidth: 1,
    borderColor: '#e4d2b8',
    backgroundColor: '#fffdf8',
    borderRadius: 8,
    padding: 13,
    minHeight: 120,
  },
  occupied: { backgroundColor: '#f1dfc5', borderColor: '#c89d6a' },
  tableNumber: { fontSize: 30, fontWeight: '600', color: '#794b2b', marginVertical: 7 },
  card: {
    padding: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e4d2b8',
    backgroundColor: '#fffdf8',
    marginVertical: 7,
    gap: 7,
  },
  strong: { fontSize: 14, fontWeight: '600', color: '#4e3323' },
  product: {
    backgroundColor: '#fffdf8',
    borderBottomWidth: 1,
    borderColor: '#e7d9c4',
    padding: 16,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginVertical: 10 },
  chip: {
    padding: 10,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#e4d2b8',
    backgroundColor: '#fffdf8',
    marginVertical: 3,
  },
  selectedChip: { backgroundColor: '#ecd4b2', borderColor: '#b78651' },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginVertical: 10,
  },
  alert: {
    backgroundColor: '#fff0d9',
    color: '#946c34',
    padding: 13,
    fontSize: 12,
    lineHeight: 19,
    borderRadius: 7,
    margin: 8,
  },
});
