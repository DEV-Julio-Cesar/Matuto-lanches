import React, { useState, useEffect, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import { io } from 'socket.io-client';
import {
  LayoutGrid,
  UtensilsCrossed,
  Package,
  Wallet,
  Users,
  ChartNoAxesCombined,
  ChefHat,
  Search,
  Plus,
  ArrowRight,
  LogOut,
  X,
  Minus,
  Check,
  ArrowUpRight,
  RefreshCw,
  ReceiptText,
  Printer,
  ShoppingBag,
  CheckCircle2,
  AlertCircle,
  Menu,
} from 'lucide-react';
import {
  money,
  centsInput,
  totals,
  receipt,
  type Product,
  type Tab,
  type OrderInput,
} from '@matuto/core';
import { api, API, getToken, setToken, type State } from './api';
import './styles.css';
import { MatutoHat } from './MatutoHat';

const methods: Record<string, string> = {
  dinheiro: 'Dinheiro',
  pix: 'Pix',
  debito: 'Débito',
  credito: 'Crédito',
  fiado: 'Fiado',
};
const pages = [
  ['salao', 'Salão', LayoutGrid],
  ['pedidos', 'Pedidos', ReceiptText],
  ['cozinha', 'Cozinha', ChefHat],
  ['cardapio', 'Cardápio', UtensilsCrossed],
  ['estoque', 'Estoque', Package],
  ['caixa', 'Caixa', Wallet],
  ['clientes', 'Clientes e fiado', Users],
  ['equipe', 'Equipe', Users],
  ['relatorios', 'Relatórios', ChartNoAxesCombined],
] as const;
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Modal({
  title,
  subtitle,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', fn);
    return () => document.removeEventListener('keydown', fn);
  }, [onClose]);
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className={`modal ${wide ? 'wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button className="icon" aria-label="Fechar" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
function Empty({ text }: { text: string }) {
  return (
    <div className="empty">
      <ReceiptText size={30} />
      <p>{text}</p>
    </div>
  );
}
function App() {
  const [session, setSession] = useState(!!getToken()),
    [state, setState] = useState<State | null>(null),
    [page, setPage] = useState('salao'),
    [error, setError] = useState(''),
    [toast, setToast] = useState(''),
    [online, setOnline] = useState(false),
    [busy, setBusy] = useState(false),
    [drawer, setDrawer] = useState(false);
  const [modal, setModal] = useState<'order' | 'product' | 'customer' | 'user' | null>(null),
    [selected, setSelected] = useState<string | null>(null),
    [editProduct, setEditProduct] = useState<Product | null>(null),
    [initialTable, setInitialTable] = useState<number | undefined>(),
    [initialTab, setInitialTab] = useState<Tab | undefined>(),
    [search, setSearch] = useState(''),
    [filter, setFilter] = useState('todas'),
    [visibleTables, setVisibleTables] = useState(20);
  const refresh = useCallback(async () => {
    try {
      const data = await api<State>('/state');
      setState(data);
      setOnline(true);
    } catch (e) {
      setOnline(false);
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    if (!session) return;
    void refresh();
    const socket = io(API || window.location.origin, { auth: { token: getToken() } });
    socket.on('state:changed', () => void refresh());
    const interval = setInterval(() => void refresh(), 15000);
    return () => {
      socket.disconnect();
      clearInterval(interval);
    };
  }, [session, refresh]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  async function action(fn: () => Promise<unknown>, message = 'Salvo com sucesso.') {
    setBusy(true);
    setError('');
    try {
      await fn();
      await refresh();
      setToast(message);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const logout = () => {
    setToken('');
    setSession(false);
    setState(null);
  };
  if (!session) return <Login onLogin={() => setSession(true)} />;
  if (!state)
    return (
      <div className="loading">
        <MatutoHat size={64} />
        <h2>Preparando o salão…</h2>
        {error && (
          <>
            <p className="error">{error}</p>
            <button onClick={() => void refresh()}>Tentar novamente</button>
            <button className="ghost" onClick={logout}>
              Voltar ao login
            </button>
          </>
        )}
      </div>
    );
  const manager = state.user.role === 'gerente',
    kitchen = state.user.role === 'cozinha';
  const allowed = pages.filter(
    ([id]) =>
      manager ||
      (kitchen ? id === 'cozinha' : ['salao', 'pedidos', 'cozinha', 'cardapio'].includes(id)),
  );
  const current = allowed.find(([id]) => id === page) || allowed[0];
  const activePage = current[0],
    tab = state.tabs.find((t) => t.id === selected);
  const occupied = new Set(state.tabs.filter((t) => t.type === 'mesa').map((t) => t.tableNumber))
    .size;
  const outstanding = state.tabs.reduce((s, t) => s + totals(t).remaining, 0);
  function newOrder(table?: number, existingTab?: Tab) {
    setInitialTable(table);
    setInitialTab(existingTab);
    setModal('order');
  }
  return (
    <div className="shell">
      <aside className={`sidebar ${drawer ? 'open' : ''}`}>
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setPage('salao');
          }}
        >
          <span className="brand-mark">
            <MatutoHat size={44} />
          </span>
          <span>
            matuto<span className="brand-small">LANCHES · GESTÃO</span>
          </span>
        </a>
        <div className="store">
          <span className="store-icon">M</span>
          <div>
            <strong>Matuto-Lanches</strong>
            <small>Unidade principal</small>
          </div>
          <span className="dot" />
        </div>
        <p className="nav-caption">OPERAÇÃO</p>
        <nav>
          {allowed.map(([id, label, Icon]) => (
            <button
              key={id}
              className={activePage === id ? 'active' : ''}
              onClick={() => {
                setPage(id);
                setSearch('');
                setDrawer(false);
              }}
            >
              <Icon size={19} />
              {label}
              {id === 'pedidos' && <span className="nav-count">{state.tabs.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="connection">
            <span className={`dot ${online ? '' : 'off'}`} />
            <span>{online ? 'Servidor conectado' : 'Sem conexão local'}</span>
          </div>
          <div className="profile">
            <span className="avatar">{state.user.name.slice(0, 2).toUpperCase()}</span>
            <div>
              <strong>{state.user.name}</strong>
              <small>{manager ? 'Gerente' : kitchen ? 'Cozinha' : 'Garçom'}</small>
            </div>
            <button className="icon" title="Sair" onClick={logout}>
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon mobile-menu"
              aria-label="Abrir menu"
              onClick={() => setDrawer(!drawer)}
            >
              <Menu />
            </button>
            <span>Matuto-Lanches</span>
            <span>/</span>
            <strong>{current[1]}</strong>
          </div>
          <div className="topbar-right">
            <span className="date">
              {new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' })}
            </span>
            <span className={`status-pill ${online ? '' : 'warning'}`}>
              <span className="dot" />
              {online ? 'Online' : 'Desconectado'}
            </span>
            <button className="icon" aria-label="Atualizar" onClick={() => void refresh()}>
              <RefreshCw size={17} />
            </button>
          </div>
        </header>
        <main>
          <div className="page-heading">
            <div>
              <p className="eyebrow">MATUTO-LANCHES / OPERAÇÃO</p>
              <h1>{activePage === 'salao' ? 'Um salão bem cuidado.' : current[1]}</h1>
              <p>
                {activePage === 'salao'
                  ? 'Cada mesa, cada pedido. Tudo no seu lugar.'
                  : (
                      {
                        pedidos: 'Acompanhe as contas abertas e os recebimentos.',
                        cozinha: 'Do pedido ao prato, acompanhe cada etapa.',
                        cardapio: 'Os sabores da casa, organizados para atender.',
                        estoque: 'Disponibilidade atualizada para vender com confiança.',
                        caixa: 'Um caixa conjunto. Cada movimento identificado.',
                        clientes: 'Relacionamento e fiado com histórico de pagamentos.',
                        equipe: 'Cada atendimento tem um responsável.',
                        relatorios: 'Uma visão clara dos resultados da operação.',
                      } as Record<string, string>
                    )[activePage]}
              </p>
            </div>
            {!kitchen && ['salao', 'pedidos'].includes(activePage) && (
              <button className="primary" onClick={() => newOrder()} disabled={!online}>
                <Plus size={18} />
                Novo pedido
              </button>
            )}
            {manager && ['cardapio', 'estoque'].includes(activePage) && (
              <button
                className="primary"
                onClick={() => {
                  setEditProduct(null);
                  setModal('product');
                }}
              >
                <Plus size={18} />
                Novo produto
              </button>
            )}
            {manager && activePage === 'clientes' && (
              <button className="primary" onClick={() => setModal('customer')}>
                <Plus size={18} />
                Novo cliente
              </button>
            )}
            {manager && activePage === 'equipe' && (
              <button className="primary" onClick={() => setModal('user')}>
                <Plus size={18} />
                Adicionar pessoa
              </button>
            )}
          </div>
          {state.mode === 'replica' && (
            <div className="alert">
              Consulta na nuvem. Alterações são feitas na loja. Última sincronização:{' '}
              {state.lastSyncAt ? new Date(state.lastSyncAt).toLocaleString('pt-BR') : 'aguardando'}
              .
            </div>
          )}
          {error && (
            <div className="alert" role="alert">
              <AlertCircle size={18} />
              <span>{error}</span>
              <button className="icon" onClick={() => setError('')} aria-label="Dispensar aviso">
                <X size={16} />
              </button>
            </div>
          )}
          {!online && (
            <div className="alert">
              Painel sem conexão com o servidor local. Recebimentos e fechamentos indisponíveis.
            </div>
          )}
          {activePage === 'salao' && (
            <>
              <div className="stats">
                <Stat
                  title="Mesas em atendimento"
                  value={String(occupied).padStart(2, '0')}
                  detail="de até 100 mesas"
                  icon={<LayoutGrid />}
                />
                <Stat
                  title="Contas abertas"
                  value={String(state.tabs.length).padStart(2, '0')}
                  detail="mesa, balcão e retirada"
                  icon={<ReceiptText />}
                />
                <Stat
                  title="Saldo a receber"
                  value={money(outstanding)}
                  detail="nas contas abertas"
                  icon={<Wallet />}
                />
                <Stat
                  title="Produtos esgotados"
                  value={String(state.products.filter((p) => p.stock === 0).length).padStart(
                    2,
                    '0',
                  )}
                  detail="ocultos em novos pedidos"
                  icon={<Package />}
                />
              </div>
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>
                      Mapa do salão <span className="subtle">/</span>{' '}
                      <span className="subtitle">Visão geral</span>
                    </h2>
                    <p>Selecione uma mesa para começar ou continuar um atendimento.</p>
                  </div>
                  <div className="legend">
                    <span>
                      <i className="legend-free" />
                      Livre
                    </span>
                    <span>
                      <i className="legend-used" />
                      Em atendimento
                    </span>
                    <span>
                      <i className="legend-partial" />
                      Pagamento parcial
                    </span>
                  </div>
                </div>
                <div className="toolbar">
                  <div className="segments">
                    {[
                      ['todas', 'Todas'],
                      ['livres', 'Livres'],
                      ['ocupadas', 'Em atendimento'],
                    ].map(([id, label]) => (
                      <button
                        key={id}
                        className={filter === id ? 'selected' : ''}
                        onClick={() => setFilter(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <label className="search">
                    <Search size={17} />
                    <input
                      placeholder="Buscar mesa ou cliente"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                  <select
                    aria-label="Mesas exibidas"
                    value={visibleTables}
                    onChange={(e) => setVisibleTables(Number(e.target.value))}
                  >
                    {[20, 40, 60, 80, 100].map((n) => (
                      <option key={n} value={n}>
                        Exibir {n} mesas
                      </option>
                    ))}
                  </select>
                </div>
                <div className="table-grid">
                  {Array.from({ length: visibleTables }, (_, i) => i + 1)
                    .filter((n) => {
                      const t = state.tabs.find((t) => t.tableNumber === n && t.type === 'mesa');
                      return (
                        (filter === 'todas' || (filter === 'livres' ? !t : !!t)) &&
                        (!search ||
                          String(n).includes(search) ||
                          t?.customerName.toLowerCase().includes(search.toLowerCase()))
                      );
                    })
                    .map((n) => {
                      const t = state.tabs.find((t) => t.tableNumber === n && t.type === 'mesa'),
                        partial = t && totals(t).paid > 0;
                      return (
                        <button
                          key={n}
                          className={`table-card ${t ? 'occupied' : ''} ${partial ? 'partial' : ''}`}
                          onClick={() => (t ? setSelected(t.id) : newOrder(n))}
                          disabled={!online}
                        >
                          <div className="table-card-top">
                            <span className="table-label">MESA</span>
                            <span className={`table-status ${t ? 'used' : 'free'}`}>
                              <span className="dot" />
                              {partial ? 'Parcial' : t ? 'Ocupada' : 'Livre'}
                            </span>
                          </div>
                          <div className="table-number">
                            {String(n).padStart(2, '0')}
                            <LayoutGrid size={30} />
                          </div>
                          <div className="table-card-bottom">
                            {t ? (
                              <>
                                <div>
                                  <strong>{money(totals(t).remaining)}</strong>
                                  <small>{t.customerName}</small>
                                </div>
                                <ArrowUpRight size={18} />
                              </>
                            ) : (
                              <>
                                <span>Pronta para atender</span>
                                <Plus size={17} />
                              </>
                            )}
                          </div>
                        </button>
                      );
                    })}
                </div>
                <footer className="panel-footer">
                  <span>
                    <span className="dot" />
                    Atualização automática do salão
                  </span>
                  <span>{visibleTables} de 100 mesas exibidas</span>
                </footer>
              </section>
              <div className="bottom-note">
                <ChefHat size={18} />
                <span>Bom atendimento começa com organização. Vamos cuidar de cada pedido.</span>
                <span>FEITO PARA A CASA</span>
              </div>
            </>
          )}
          {activePage === 'pedidos' && (
            <div className="orders-grid">
              {state.tabs.length ? (
                state.tabs.map((t) => (
                  <button key={t.id} className="order-card" onClick={() => setSelected(t.id)}>
                    <div className="row">
                      <span className="tag">
                        {t.type === 'mesa'
                          ? `Mesa ${t.tableNumber}`
                          : t.type === 'balcao'
                            ? 'Balcão'
                            : 'Retirada'}
                      </span>
                      <small>#{t.number}</small>
                    </div>
                    <h2>{t.customerName}</h2>
                    <p>
                      {t.items.reduce((s, i) => s + i.quantity, 0)} itens ·{' '}
                      {new Date(t.createdAt).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                    <div className="row">
                      <strong>{money(totals(t).remaining)}</strong>
                      <ArrowRight size={18} />
                    </div>
                  </button>
                ))
              ) : (
                <Empty text="Nenhuma conta aberta. Comece um novo pedido." />
              )}
            </div>
          )}
          {activePage === 'cozinha' && (
            <div className="orders-grid">
              {state.tabs.flatMap((t) =>
                t.items
                  .filter((i) => (i as any).status !== 'entregue')
                  .map((i) => (
                    <section className="order-card" key={i.id}>
                      <div className="row">
                        <span className="tag">
                          {t.tableNumber ? `Mesa ${t.tableNumber}` : `${t.type} #${t.number}`}
                        </span>
                        <small>{(i as any).status}</small>
                      </div>
                      <h2>
                        {i.quantity}× {i.name}
                      </h2>
                      <p>
                        {i.additions.map((a) => `+ ${a.name}`).join(', ')}{' '}
                        {i.removals.map((r) => `sem ${r}`).join(', ')}
                      </p>
                      {i.note && <div className="note">{i.note}</div>}
                      <small>
                        {t.customerName} · {i.authorName}
                      </small>
                      <div className="button-row">
                        {['preparando', 'pronto', 'entregue'].map((status) => (
                          <button
                            key={status}
                            className="secondary small"
                            disabled={busy || (i as any).status === status}
                            onClick={() =>
                              void action(() => api(`/items/${i.id}/status`, { status }, 'PATCH'))
                            }
                          >
                            {status}
                          </button>
                        ))}
                      </div>
                    </section>
                  )),
              )}
              {!state.tabs.some((t) => t.items.some((i) => (i as any).status !== 'entregue')) && (
                <Empty text="Tudo em dia. Nenhum item aguardando preparo." />
              )}
            </div>
          )}
          {['cardapio', 'estoque'].includes(activePage) && (
            <section className="panel">
              <div className="toolbar">
                <label className="search grow">
                  <Search size={17} />
                  <input
                    placeholder="Buscar produto ou categoria"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                <span className="muted">{state.products.length} produtos cadastrados</span>
              </div>
              <div className="data-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Produto</th>
                      <th>Categoria</th>
                      <th>Preço</th>
                      <th>Estoque</th>
                      <th>Disponibilidade</th>
                      {manager && <th />}
                    </tr>
                  </thead>
                  <tbody>
                    {state.products
                      .filter((p) =>
                        `${p.name} ${p.category}`.toLowerCase().includes(search.toLowerCase()),
                      )
                      .map((p) => (
                        <tr key={p.id}>
                          <td>
                            <strong>{p.name}</strong>
                            <small>{p.description}</small>
                          </td>
                          <td>{p.category}</td>
                          <td>{money(p.price)}</td>
                          <td>
                            <span className={p.stock === 0 ? 'danger-text' : ''}>
                              {p.stock} un.
                            </span>
                          </td>
                          <td>
                            <span
                              className={`tag ${p.stock === 0 || !p.available ? 'warning' : ''}`}
                            >
                              {p.stock === 0 ? 'Esgotado' : p.available ? 'Disponível' : 'Pausado'}
                            </span>
                          </td>
                          {manager && (
                            <td>
                              <button
                                className="secondary small"
                                onClick={() => {
                                  setEditProduct(p);
                                  setModal('product');
                                }}
                              >
                                Editar
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {activePage === 'caixa' && <Cash action={action} busy={busy} />}
          {activePage === 'clientes' && (
            <section className="panel">
              <div className="data-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Cliente</th>
                      <th>Telefone</th>
                      <th>Saldo fiado</th>
                      <th>Dívidas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.customers.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <strong>{c.name}</strong>
                        </td>
                        <td>{c.phone}</td>
                        <td>{money(c.debts.reduce((s, d) => s + d.amount - d.paid, 0))}</td>
                        <td>
                          {c.debts
                            .filter((d) => d.amount > d.paid)
                            .map((d) => (
                              <div className="debt" key={d.id}>
                                <span>
                                  {money(d.amount - d.paid)}
                                  {d.dueAt &&
                                    ` · vence ${new Date(d.dueAt).toLocaleDateString('pt-BR')}`}
                                </span>
                                <button
                                  className="secondary small"
                                  disabled={busy}
                                  onClick={async () => {
                                    const value = prompt('Valor da parcela recebida (R$)');
                                    if (!value) return;
                                    const method = prompt(
                                      'Forma: dinheiro, pix, debito ou credito',
                                      'dinheiro',
                                    );
                                    if (!method) return;
                                    try {
                                      await action(() =>
                                        api(`/debts/${d.id}/settle`, {
                                          operationId: crypto.randomUUID(),
                                          amount: centsInput(value),
                                          method,
                                        }),
                                      );
                                    } catch (e) {
                                      setError((e as Error).message);
                                    }
                                  }}
                                >
                                  Receber parcela
                                </button>
                              </div>
                            ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!state.customers.length && (
                  <Empty text="Cadastre clientes para controlar o fiado." />
                )}
              </div>
            </section>
          )}
          {activePage === 'equipe' && (
            <section className="panel">
              <table>
                <thead>
                  <tr>
                    <th>Nome</th>
                    <th>E-mail</th>
                    <th>Função</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {state.users.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.name}</strong>
                      </td>
                      <td>{u.email}</td>
                      <td>{u.role}</td>
                      <td>{u.active ? 'Ativo' : 'Inativo'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          {activePage === 'relatorios' && <Reports action={action} />}
        </main>
        <footer className="app-footer">
          <span>Matuto-Lanches · Gestão da casa</span>
          <span>Primeira versão · dados demonstrativos no cadastro inicial</span>
        </footer>
      </div>
      {modal === 'order' && (
        <OrderModal
          state={state}
          table={initialTable}
          existingTab={initialTab}
          onClose={() => setModal(null)}
          onSave={async (data) => {
            if (await action(() => api('/orders', data), 'Pedido enviado para a cozinha.'))
              setModal(null);
          }}
          busy={busy}
        />
      )}
      {modal === 'product' && (
        <ProductModal
          product={editProduct}
          onClose={() => setModal(null)}
          onSave={async (data) => {
            if (
              await action(() =>
                api(
                  editProduct ? `/products/${editProduct.id}` : '/products',
                  data,
                  editProduct ? 'PUT' : 'POST',
                ),
              )
            )
              setModal(null);
          }}
          busy={busy}
        />
      )}
      {modal === 'customer' && (
        <SimpleForm
          title="Cadastrar cliente"
          onClose={() => setModal(null)}
          fields={[
            ['name', 'Nome', 'text'],
            ['phone', 'Telefone', 'tel'],
          ]}
          busy={busy}
          onSave={async (data) => {
            if (await action(() => api('/customers', data))) setModal(null);
          }}
        />
      )}
      {modal === 'user' && (
        <SimpleForm
          title="Adicionar pessoa"
          onClose={() => setModal(null)}
          fields={[
            ['name', 'Nome', 'text'],
            ['email', 'E-mail', 'email'],
            ['password', 'Senha (mínimo 12 caracteres)', 'password'],
          ]}
          role
          busy={busy}
          onSave={async (data) => {
            if (await action(() => api('/users', data))) setModal(null);
          }}
        />
      )}
      {tab && (
        <TabModal
          tab={tab}
          state={state}
          busy={busy}
          online={online}
          onClose={() => setSelected(null)}
          action={action}
          newOrder={() => {
            setSelected(null);
            newOrder(tab.tableNumber || undefined, tab);
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={20} />
          {toast}
        </div>
      )}
    </div>
  );
}
function Stat({
  title,
  value,
  detail,
  icon,
}: {
  title: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
}) {
  return (
    <section className="stat">
      <div className="row">
        <span>{title}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </section>
  );
}
function Login({ onLogin }: { onLogin: () => void }) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <div className="login-page">
      <section className="login-story">
        <div className="brand">
          <span className="brand-mark">
            <MatutoHat size={44} />
          </span>
          <span>
            matuto<span className="brand-small">LANCHES · GESTÃO</span>
          </span>
        </div>
        <p className="eyebrow">O SABOR É NOSSO. O CUIDADO TAMBÉM.</p>
        <h1>
          Da primeira mesa
          <br />
          ao último pedido.
        </h1>
        <p>
          Mais organização para a casa.
          <br />
          Mais tempo para atender bem.
        </p>
        <div className="login-decoration">
          <UtensilsCrossed size={100} />
        </div>
        <small>MATUTO-LANCHES · SISTEMA DE ATENDIMENTO</small>
      </section>
      <section className="login-form">
        <div>
          <span className="tag">BEM-VINDO À CASA</span>
          <h1>Vamos começar?</h1>
          <p>Entre com seu acesso para cuidar da operação.</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError('');
              const f = new FormData(e.currentTarget);
              try {
                const data = await api('/auth/login', {
                  email: f.get('email'),
                  password: f.get('password'),
                });
                setToken(data.token);
                onLogin();
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label="E-mail">
              <input
                name="email"
                type="email"
                required
                autoComplete="username"
                placeholder="seu@email.com"
              />
            </Field>
            <Field label="Senha">
              <input
                name="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="Sua senha"
              />
            </Field>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button className="primary full" disabled={busy}>
              {busy ? 'Entrando…' : 'Entrar no sistema'}
              <ArrowRight size={18} />
            </button>
          </form>
          <p className="login-help">Acesso individual. Solicite seu cadastro ao gerente.</p>
        </div>
      </section>
    </div>
  );
}
function OrderModal({
  state,
  table,
  existingTab,
  onClose,
  onSave,
  busy,
}: {
  state: State;
  table?: number;
  existingTab?: Tab;
  onClose: () => void;
  onSave: (data: OrderInput) => void;
  busy: boolean;
}) {
  const [type, setType] = useState<'mesa' | 'balcao' | 'retirada'>(
      existingTab?.type || (table ? 'mesa' : 'balcao'),
    ),
    [tableNo, setTableNo] = useState(table || 1),
    [customer, setCustomer] = useState(existingTab?.customerName || ''),
    [query, setQuery] = useState(''),
    [cart, setCart] = useState<OrderInput['items']>([]),
    [custom, setCustom] = useState<Product | null>(null),
    [validation, setValidation] = useState(''),
    [operationId] = useState(() => crypto.randomUUID());
  const subtotal = cart.reduce(
    (s, i) =>
      s +
      i.quantity *
        ((state.products.find((p) => p.id === i.productId)?.price || 0) +
          i.additions.reduce((a, m) => a + m.price, 0)),
    0,
  );
  return (
    <Modal
      title="Novo pedido"
      subtitle="Escolha os sabores. Cuide dos detalhes."
      onClose={onClose}
      wide
    >
      <div className="order-layout">
        <div>
          <div className="form-grid">
            <Field label="Atendimento">
              <select value={type} onChange={(e) => setType(e.target.value as typeof type)}>
                <option value="mesa">Mesa</option>
                <option value="balcao">Balcão</option>
                <option value="retirada">Retirada</option>
              </select>
            </Field>
            {type === 'mesa' && (
              <Field label="Número da mesa">
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={tableNo}
                  onChange={(e) => setTableNo(Number(e.target.value))}
                />
              </Field>
            )}
            <Field label="Nome do cliente">
              <input
                value={customer}
                maxLength={100}
                onChange={(e) => setCustomer(e.target.value)}
                placeholder="Como o cliente se chama?"
              />
            </Field>
          </div>
          <label className="search">
            <Search size={17} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar no cardápio"
            />
          </label>
          <div className="product-grid">
            {state.products
              .filter(
                (p) =>
                  p.available && p.stock > 0 && p.name.toLowerCase().includes(query.toLowerCase()),
              )
              .map((p) => (
                <button className="product-choice" key={p.id} onClick={() => setCustom(p)}>
                  <span className="food-icon">
                    <UtensilsCrossed size={22} />
                  </span>
                  <small>{p.category}</small>
                  <strong>{p.name}</strong>
                  <span className="row">
                    <b>{money(p.price)}</b>
                    <Plus size={17} />
                  </span>
                  <small>{p.stock} disponíveis</small>
                </button>
              ))}
          </div>
        </div>
        <aside className="cart">
          <h3>
            <ShoppingBag size={19} />
            Seu pedido <span>{cart.length}</span>
          </h3>
          {!cart.length && <Empty text="Escolha um produto para começar." />}
          {cart.map((i, index) => (
            <div className="cart-item" key={index}>
              <div className="row">
                <strong>{state.products.find((p) => p.id === i.productId)?.name}</strong>
                <button
                  className="icon"
                  aria-label="Remover item"
                  onClick={() => setCart(cart.filter((_, n) => n !== index))}
                >
                  <X size={15} />
                </button>
              </div>
              <small>
                {i.additions.map((a) => `+ ${a.name}`).join(', ')}{' '}
                {i.removals.map((r) => `sem ${r}`).join(', ')}
              </small>
              {i.note && <small>{i.note}</small>}
              <div className="row">
                <div className="quantity">
                  <button
                    aria-label="Diminuir"
                    onClick={() =>
                      setCart(
                        cart.map((v, n) =>
                          n === index ? { ...v, quantity: Math.max(1, v.quantity - 1) } : v,
                        ),
                      )
                    }
                  >
                    <Minus size={13} />
                  </button>
                  <span>{i.quantity}</span>
                  <button
                    aria-label="Aumentar"
                    onClick={() =>
                      setCart(
                        cart.map((v, n) =>
                          n === index ? { ...v, quantity: Math.min(100, v.quantity + 1) } : v,
                        ),
                      )
                    }
                  >
                    <Plus size={13} />
                  </button>
                </div>
                <strong>
                  {money(
                    i.quantity *
                      ((state.products.find((p) => p.id === i.productId)?.price || 0) +
                        i.additions.reduce((s, a) => s + a.price, 0)),
                  )}
                </strong>
              </div>
            </div>
          ))}
          <div className="cart-total row">
            <span>Subtotal</span>
            <strong>{money(subtotal)}</strong>
          </div>
          <small>Taxa de serviço pode ser selecionada na conta.</small>
          {validation && <p className="error">{validation}</p>}
          <button
            className="primary full"
            disabled={busy || !cart.length}
            onClick={() => {
              if (!customer.trim()) {
                setValidation('Informe o nome do cliente.');
                return;
              }
              if (type === 'mesa' && (!Number.isInteger(tableNo) || tableNo < 1 || tableNo > 100)) {
                setValidation('Informe uma mesa entre 1 e 100.');
                return;
              }
              onSave({
                operationId,
                expectedTabId: existingTab?.id,
                type,
                tableNumber: type === 'mesa' ? tableNo : undefined,
                customerName: customer.trim(),
                items: cart,
              });
            }}
          >
            {busy ? 'Enviando…' : 'Enviar pedido'}
            <ArrowRight size={17} />
          </button>
        </aside>
      </div>
      {custom && (
        <Customize
          product={custom}
          onClose={() => setCustom(null)}
          onAdd={(item) => {
            setCart([...cart, item]);
            setCustom(null);
          }}
        />
      )}
    </Modal>
  );
}
function Customize({
  product,
  onClose,
  onAdd,
}: {
  product: Product;
  onClose: () => void;
  onAdd: (item: OrderInput['items'][number]) => void;
}) {
  const [additions, setAdditions] = useState<{ name: string; price: number }[]>([]),
    [error, setError] = useState('');
  return (
    <Modal
      title={product.name}
      subtitle="Remoções mantêm o preço. Adicionais são cobrados por unidade."
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          onAdd({
            productId: product.id,
            quantity: 1,
            additions,
            removals: String(f.get('removals') || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            note: String(f.get('note') || ''),
          });
        }}
      >
        <div className="modifier-list">
          {additions.map((a, i) => (
            <div className="row" key={i}>
              <span>+ {a.name}</span>
              <span>
                {money(a.price)}{' '}
                <button
                  type="button"
                  className="icon"
                  aria-label="Remover adicional"
                  onClick={() => setAdditions(additions.filter((_, n) => n !== i))}
                >
                  <X size={14} />
                </button>
              </span>
            </div>
          ))}
        </div>
        <div className="form-grid">
          <Field label="Nome do adicional">
            <input id="addition-name" placeholder="Ex.: Bacon" maxLength={80} />
          </Field>
          <Field label="Valor (R$)">
            <input id="addition-price" inputMode="decimal" placeholder="0,00" />
          </Field>
        </div>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            const n = document.querySelector<HTMLInputElement>('#addition-name')!,
              p = document.querySelector<HTMLInputElement>('#addition-price')!;
            try {
              if (!n.value.trim()) throw Error('Informe o adicional.');
              setAdditions([...additions, { name: n.value.trim(), price: centsInput(p.value) }]);
              n.value = '';
              p.value = '';
              setError('');
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <Plus size={16} />
          Incluir adicional
        </button>
        {error && <p className="error">{error}</p>}
        <Field label="Retirar ingredientes (separe por vírgula)">
          <input name="removals" placeholder="Cebola, tomate…" maxLength={500} />
        </Field>
        <Field label="Observação para a cozinha">
          <textarea name="note" placeholder="Ex.: cortar ao meio" maxLength={500} />
        </Field>
        <button className="primary full">
          Adicionar ao pedido <Plus size={17} />
        </button>
      </form>
    </Modal>
  );
}
function ProductModal({
  product,
  onClose,
  onSave,
  busy,
}: {
  product: Product | null;
  onClose: () => void;
  onSave: (data: unknown) => void;
  busy: boolean;
}) {
  const [error, setError] = useState('');
  return (
    <Modal title={product ? 'Editar produto' : 'Novo produto'} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            onSave({
              name: f.get('name'),
              category: f.get('category'),
              description: f.get('description'),
              price: centsInput(String(f.get('price'))),
              stock: Number(f.get('stock')),
              available: f.get('available') === 'on',
              expectedUpdatedAt: product?.updatedAt,
            });
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        <Field label="Nome">
          <input name="name" defaultValue={product?.name} required maxLength={100} />
        </Field>
        <Field label="Categoria">
          <input name="category" defaultValue={product?.category} required list="categories" />
          <datalist id="categories">
            <option>Hambúrgueres</option>
            <option>Porções</option>
            <option>Bebidas</option>
          </datalist>
        </Field>
        <Field label="Descrição">
          <textarea name="description" defaultValue={product?.description} maxLength={500} />
        </Field>
        <div className="form-grid">
          <Field label="Preço (R$)">
            <input
              name="price"
              defaultValue={product ? (product.price / 100).toFixed(2) : ''}
              required
              inputMode="decimal"
            />
          </Field>
          <Field label="Quantidade em estoque">
            <input
              name="stock"
              defaultValue={product?.stock || 0}
              type="number"
              min="0"
              max="1000000"
              required
            />
          </Field>
        </div>
        <label className="checkbox">
          <input type="checkbox" name="available" defaultChecked={product?.available ?? true} />
          Disponível para venda
        </label>
        <p className="muted">Estoque zerado ou produto pausado: não aparece em novos pedidos.</p>
        {error && <p className="error">{error}</p>}
        <button className="primary full" disabled={busy}>
          Salvar produto
          <Check size={17} />
        </button>
      </form>
    </Modal>
  );
}
function SimpleForm({
  title,
  fields,
  role,
  onClose,
  onSave,
  busy,
}: {
  title: string;
  fields: string[][];
  role?: boolean;
  onClose: () => void;
  onSave: (data: Record<string, FormDataEntryValue>) => void;
  busy: boolean;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave(Object.fromEntries(new FormData(e.currentTarget)));
        }}
      >
        {fields.map(([name, label, type]) => (
          <Field key={name} label={label}>
            <input
              name={name}
              type={type}
              required
              minLength={type === 'password' ? 12 : undefined}
              maxLength={200}
            />
          </Field>
        ))}
        {role && (
          <Field label="Função">
            <select name="role">
              <option value="garcom">Garçom</option>
              <option value="cozinha">Cozinha</option>
              <option value="gerente">Gerente</option>
            </select>
          </Field>
        )}
        <button className="primary full" disabled={busy}>
          Salvar
          <Check size={17} />
        </button>
      </form>
    </Modal>
  );
}
function TabModal({
  tab,
  state,
  busy,
  online,
  onClose,
  action,
  newOrder,
}: {
  tab: Tab;
  state: State;
  busy: boolean;
  online: boolean;
  onClose: () => void;
  action: (fn: () => Promise<unknown>, msg?: string) => Promise<boolean>;
  newOrder: () => void;
}) {
  const t = totals(tab),
    [pay, setPay] = useState(false),
    [method, setMethod] = useState('pix'),
    [amount, setAmount] = useState(''),
    [error, setError] = useState(''),
    [selectedItems, setSelectedItems] = useState<string[]>([]),
    [payId, setPayId] = useState(() => crypto.randomUUID());
  return (
    <Modal
      title={
        tab.tableNumber
          ? `Mesa ${String(tab.tableNumber).padStart(2, '0')}`
          : `${tab.type === 'balcao' ? 'Balcão' : 'Retirada'} #${tab.number}`
      }
      subtitle={`${tab.customerName} · Conta #${tab.number}`}
      onClose={onClose}
      wide
    >
      <div className="tab-layout">
        <div>
          <div className="row">
            <h3>Itens da conta</h3>
            <button className="secondary small" onClick={newOrder}>
              Adicionar itens
              <Plus size={15} />
            </button>
          </div>
          <p className="muted">Selecione itens para calcular a parte de uma pessoa.</p>
          {tab.items.map((i) => (
            <div className="tab-item" key={i.id}>
              <div className="row">
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={selectedItems.includes(i.id)}
                    onChange={(e) =>
                      setSelectedItems(
                        e.target.checked
                          ? [...selectedItems, i.id]
                          : selectedItems.filter((id) => id !== i.id),
                      )
                    }
                  />
                  <strong>
                    {i.quantity}× {i.name}
                  </strong>
                </label>
                <b>
                  {money(i.quantity * (i.unitPrice + i.additions.reduce((s, a) => s + a.price, 0)))}
                </b>
              </div>
              <p>
                {i.additions.map((a) => `+ ${a.name}`).join(', ')}{' '}
                {i.removals.map((r) => `sem ${r}`).join(', ')}
              </p>
              {i.note && <p className="note">{i.note}</p>}
              <div className="row">
                <small>Atendido por {i.authorName}</small>
                <div className="button-row">
                  <button
                    className="ghost small"
                    disabled={busy}
                    onClick={async () => {
                      const targets = state.tabs.filter((t) => t.id !== tab.id);
                      if (!targets.length) {
                        setError('Abra outra conta antes de transferir.');
                        return;
                      }
                      const number = prompt(
                        `Conta de destino: ${targets.map((t) => `#${t.number} ${t.customerName}`).join(' / ')}`,
                      );
                      const dest = targets.find((t) => String(t.number) === number);
                      if (dest)
                        await action(() =>
                          api(`/items/${i.id}/transfer`, {
                            targetTabId: dest.id,
                            quantity: i.quantity,
                          }),
                        );
                    }}
                  >
                    Transferir
                  </button>
                  {state.user.role === 'gerente' && (
                    <button
                      className="ghost small danger-text"
                      disabled={busy}
                      onClick={async () => {
                        const reason = prompt('Motivo do cancelamento (mínimo 3 caracteres)');
                        if (reason) await action(() => api(`/items/${i.id}`, { reason }, 'DELETE'));
                      }}
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
          {selectedItems.length > 0 && (
            <div className="note">
              Itens selecionados:{' '}
              <strong>
                {money(
                  tab.items
                    .filter((i) => selectedItems.includes(i.id))
                    .reduce(
                      (s, i) =>
                        s +
                        i.quantity *
                          (i.unitPrice + i.additions.reduce((sum, a) => sum + a.price, 0)),
                      0,
                    ),
                )}
              </strong>
              . O serviço e os pagamentos anteriores devem ser considerados na divisão.
            </div>
          )}
          <h3>Recebimentos</h3>
          {tab.payments.map((p) => (
            <div className="payment-row row" key={p.id}>
              <div>
                <strong>{methods[p.method]}</strong>
                <small>
                  {p.authorName} ·{' '}
                  {new Date(p.createdAt).toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </small>
              </div>
              <b>{money(p.amount)}</b>
            </div>
          ))}
          {!tab.payments.length && <p className="muted">Ainda não há pagamentos nesta conta.</p>}
        </div>
        <aside className="cart">
          <h3>Resumo da conta</h3>
          <div className="row">
            <span>Produtos e adicionais</span>
            <b>{money(t.subtotal)}</b>
          </div>
          <label className="checkbox service">
            <input
              type="checkbox"
              checked={tab.service}
              disabled={busy || !online}
              onChange={(e) =>
                void action(() =>
                  api(`/tabs/${tab.id}/service`, { service: e.target.checked }, 'PATCH'),
                )
              }
            />
            Taxa de serviço (10%)<b>{money(t.service)}</b>
          </label>
          <div className="row">
            <span>Total</span>
            <b>{money(t.total)}</b>
          </div>
          {t.discount > 0 && (
            <div className="row">
              <span>Desconto do gerente</span>
              <b>− {money(t.discount)}</b>
            </div>
          )}
          <div className="row">
            <span>Já recebido</span>
            <b>{money(t.paid)}</b>
          </div>
          <div className="cart-total row">
            <span>Saldo</span>
            <strong>{money(t.remaining)}</strong>
          </div>
          {t.remaining > 0 && (
            <button
              className="primary full"
              disabled={!online || busy}
              onClick={() => {
                setPay(!pay);
                setAmount((t.remaining / 100).toFixed(2));
              }}
            >
              <Wallet size={17} />
              Registrar pagamento
            </button>
          )}
          {pay && t.remaining > 0 && (
            <form
              className="payment-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                try {
                  const ok = await action(
                    () =>
                      api(`/tabs/${tab.id}/payments`, {
                        operationId: payId,
                        method,
                        amount: centsInput(amount),
                        customerId: f.get('customerId') || undefined,
                        dueAt: f.get('dueAt')
                          ? new Date(String(f.get('dueAt')) + 'T12:00:00').toISOString()
                          : null,
                        managerEmail: f.get('managerEmail') || undefined,
                        managerPassword: f.get('managerPassword') || undefined,
                      }),
                    'Pagamento registrado.',
                  );
                  if (ok) {
                    setPay(false);
                    setPayId(crypto.randomUUID());
                  }
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              <Field label="Forma">
                <select value={method} onChange={(e) => setMethod(e.target.value)}>
                  {Object.entries(methods).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Valor recebido (R$)">
                <input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                  inputMode="decimal"
                />
              </Field>
              {method === 'fiado' && (
                <>
                  <Field label="Cliente do fiado (cadastro pelo gerente)">
                    <select name="customerId" required>
                      <option value="">Selecione</option>
                      {state.customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Vencimento opcional">
                    <input type="date" name="dueAt" />
                  </Field>
                  {state.user.role !== 'gerente' && (
                    <>
                      <Field label="E-mail do gerente">
                        <input type="email" name="managerEmail" required />
                      </Field>
                      <Field label="Senha do gerente">
                        <input type="password" name="managerPassword" autoComplete="off" required />
                      </Field>
                    </>
                  )}
                </>
              )}
              <small>Confirme Pix e cartões externamente antes de registrar.</small>
              <button className="primary full" disabled={busy}>
                Confirmar recebimento
              </button>
            </form>
          )}
          {error && <p className="error">{error}</p>}
          <button
            className="secondary full"
            disabled={busy || !online || t.remaining !== 0}
            onClick={async () => {
              if (await action(() => api(`/tabs/${tab.id}/close`, {}), 'Conta fechada.')) onClose();
            }}
          >
            <Check size={17} />
            Fechar conta
          </button>
          {state.user.role === 'gerente' && (
            <button
              className="ghost full"
              disabled={busy || tab.payments.length > 0}
              onClick={async () => {
                const value = prompt('Desconto total em reais (0 para remover)');
                if (value === null) return;
                const reason = prompt('Motivo do desconto');
                if (!reason) return;
                try {
                  await action(() =>
                    api(
                      `/tabs/${tab.id}/discount`,
                      { discount: centsInput(value), reason },
                      'PATCH',
                    ),
                  );
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              Definir desconto
            </button>
          )}
          <button
            className="ghost full"
            onClick={() => {
              const w = window.open('', '_blank', 'width=420,height=700');
              if (w) {
                w.document.title = 'Pré-conta · Matuto';
                const pre = w.document.createElement('pre');
                pre.textContent = receipt(tab);
                w.document.body.append(pre);
                w.print();
              }
            }}
          >
            <Printer size={16} />
            Imprimir pré-conta no navegador
          </button>
          <small>Impressão Bluetooth Android será validada com o equipamento.</small>
        </aside>
      </div>
    </Modal>
  );
}
function Cash({
  action,
  busy,
}: {
  action: (fn: () => Promise<unknown>, message?: string) => Promise<boolean>;
  busy: boolean;
}) {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState('');
  const load = useCallback(
    () =>
      api('/cash')
        .then(setData)
        .catch((e) => setError(e.message)),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  async function run(fn: () => Promise<unknown>, message?: string) {
    if (await action(fn, message)) await load();
  }
  function amountPrompt(label: string) {
    const value = prompt(label);
    if (value === null) return null;
    try {
      return centsInput(value);
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  }
  if (!data) return <p>{error || 'Carregando caixa…'}</p>;
  return (
    <>
      <div className="stats">
        <Stat
          title="Situação do caixa"
          value={data.session ? 'Aberto' : 'Fechado'}
          detail="Caixa conjunto da loja"
          icon={<Wallet />}
        />
        <Stat
          title="Fundo inicial"
          value={money(data.session?.opening || 0)}
          detail="Informado na abertura"
          icon={<ReceiptText />}
        />
        <Stat
          title="Dinheiro esperado"
          value={money(data.expected)}
          detail="Fundo + entradas − retiradas"
          icon={<ChartNoAxesCombined />}
        />
      </div>
      {error && <p className="error">{error}</p>}
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Movimentações do caixa</h2>
            <p>Recebimentos e movimentações identificados por responsável.</p>
          </div>
          <div className="button-row">
            {!data.session ? (
              <button
                className="primary"
                disabled={busy}
                onClick={() => {
                  const opening = amountPrompt('Valor inicial em dinheiro (R$)');
                  if (opening !== null) void run(() => api('/cash/open', { opening }));
                }}
              >
                Abrir caixa
                <Plus size={17} />
              </button>
            ) : (
              <>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    const amount = amountPrompt('Valor do suprimento (R$)');
                    if (amount !== null) {
                      const reason = prompt('Motivo');
                      if (reason)
                        void run(() =>
                          api('/cash/movements', {
                            operationId: crypto.randomUUID(),
                            amount,
                            type: 'suprimento',
                            reason,
                          }),
                        );
                    }
                  }}
                >
                  Suprimento
                </button>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    const amount = amountPrompt('Valor da retirada (R$)');
                    if (amount !== null) {
                      const reason = prompt('Motivo');
                      if (reason)
                        void run(() =>
                          api('/cash/movements', {
                            operationId: crypto.randomUUID(),
                            amount,
                            type: 'retirada',
                            reason,
                          }),
                        );
                    }
                  }}
                >
                  Retirada
                </button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => {
                    const closing = amountPrompt('Total de dinheiro contado no caixa (R$)');
                    if (closing !== null && confirm('Confirma o fechamento do caixa conjunto?'))
                      void run(
                        () => api('/cash/close', { closing }),
                        'Caixa fechado. Confira a diferença nos relatórios.',
                      );
                  }}
                >
                  Fechar caixa
                </button>
              </>
            )}
          </div>
        </div>
        <div className="data-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Movimento</th>
                <th>Responsável</th>
                <th>Forma</th>
                <th>Valor</th>
              </tr>
            </thead>
            <tbody>
              {data.payments.map((p: any) => (
                <tr key={p.id}>
                  <td>Recebimento de conta</td>
                  <td>{p.authorName}</td>
                  <td>{methods[p.method]}</td>
                  <td>{money(p.amount)}</td>
                </tr>
              ))}
              {data.movements.map((m: any) => (
                <tr key={m.id}>
                  <td>
                    <strong>{m.type}</strong>
                    <small>{m.reason}</small>
                  </td>
                  <td>{m.authorName}</td>
                  <td>{methods[m.method]}</td>
                  <td>
                    {m.type === 'retirada' ? '−' : '+'}
                    {money(m.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!data.payments.length && !data.movements.length && (
          <Empty text="Nenhum movimento no caixa atual." />
        )}
      </section>
    </>
  );
}
function Reports({
  action,
}: {
  action: (fn: () => Promise<unknown>, message?: string) => Promise<boolean>;
}) {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState('');
  useEffect(() => {
    api('/reports')
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  if (!data) return <p>{error || 'Carregando relatórios…'}</p>;
  const closed = data.tabs.filter((t: Tab) => t.status === 'fechada');
  return (
    <>
      <div className="stats">
        <Stat
          title="Contas fechadas"
          value={String(closed.length)}
          detail="Últimas 500 contas"
          icon={<CheckCircle2 />}
        />
        <Stat
          title="Total das contas fechadas"
          value={money(closed.reduce((s: number, t: Tab) => s + totals(t).total, 0))}
          detail="Inclui serviço e fiado"
          icon={<Wallet />}
        />
        <Stat
          title="Itens vendidos"
          value={String(data.sellers.reduce((s: number, v: any) => s + v.items, 0))}
          detail="Itens em contas fechadas · todo histórico"
          icon={<UtensilsCrossed />}
        />
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Vendas por atendente</h2>
            <p>
              Autoria dos itens em contas fechadas. Valores brutos, antes de descontos e serviço;
              todo o histórico.
            </p>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>Atendente</th>
              <th>Contas atendidas</th>
              <th>Itens</th>
              <th>Vendas</th>
            </tr>
          </thead>
          <tbody>
            {data.sellers.map((s: any) => (
              <tr key={s.name}>
                <td>
                  <strong>{s.name}</strong>
                </td>
                <td>{s.tabs}</td>
                <td>{s.items}</td>
                <td>{money(s.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data.sellers.length && (
          <Empty text="Os resultados aparecem após o fechamento das primeiras contas." />
        )}
      </section>
      <section className="panel spaced">
        <div className="panel-heading">
          <h2>Contas recentes</h2>
        </div>
        <div className="data-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Conta</th>
                <th>Cliente</th>
                <th>Total</th>
                <th>Situação</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.tabs.map((t: Tab) => (
                <tr key={t.id}>
                  <td>
                    #{t.number}
                    {t.tableNumber ? ` · Mesa ${t.tableNumber}` : ''}
                  </td>
                  <td>{t.customerName}</td>
                  <td>{money(totals(t).total)}</td>
                  <td>{t.status}</td>
                  <td>
                    {t.status === 'fechada' && (
                      <button
                        className="secondary small"
                        onClick={async () => {
                          const reason = prompt('Motivo da reabertura');
                          if (
                            reason &&
                            (await action(() => api(`/tabs/${t.id}/reopen`, { reason })))
                          ) {
                            setData(await api('/reports'));
                          }
                        }}
                      >
                        Reabrir conta
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel spaced">
        <div className="panel-heading">
          <div>
            <h2>Histórico de caixa</h2>
            <p>Conferência do dinheiro físico por abertura.</p>
          </div>
        </div>
        <div className="data-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Abertura</th>
                <th>Fundo</th>
                <th>Esperado</th>
                <th>Contado</th>
                <th>Diferença</th>
              </tr>
            </thead>
            <tbody>
              {data.cashHistory.map((s: any) => (
                <tr key={s.id}>
                  <td>{new Date(s.openedAt).toLocaleString('pt-BR')}</td>
                  <td>{money(s.opening)}</td>
                  <td>{s.expected === null ? 'Em aberto' : money(s.expected)}</td>
                  <td>{s.closing === null ? '—' : money(s.closing)}</td>
                  <td>{s.closing === null ? '—' : money(s.closing - s.expected)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
