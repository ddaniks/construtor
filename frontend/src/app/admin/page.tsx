'use client';

import React, { useEffect, useState } from 'react';
import { ConstrutorLogo } from '@/components/ConstrutorLogo';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3333';

const TEST_SUITES = [
  { id: 'ALL', label: '▶ Rodar Todos os 8 Testes', desc: 'Bateria completa: Banco, Lojista, Carrinho, Pix, Cartão, PDF, Obras e Telas' },
  { id: 'DB_HEALTH', label: '🗄️ 1. Banco & Chaves Pix', desc: 'Verifica lojas únicas, chaves Pix e ofertas ativas' },
  { id: 'MERCHANT_ONBOARDING', label: '🏪 2. Cadastro Lojista & Produto', desc: 'Cria lojista, loja aprovada, produto na vitrine e limpa' },
  { id: 'CART_FREIGHT', label: '🛒 3. Carrinho & Motor de Frete', desc: 'Agrupa múltiplos depósitos, veículo ideal e frete' },
  { id: 'CHECKOUT_PIX', label: '💠 4. Checkout Pix & Estoque', desc: 'Pedido Pix -> Aviso -> Confirmação lojista -> Baixa estoque' },
  { id: 'CHECKOUT_CARD', label: '💳 5. Maquininha Parcelada', desc: 'Testa Crédito 3x e confere gravação no PostgreSQL' },
  { id: 'QUOTES_PDF', label: '📄 6. Orçamentos & Dados PDF', desc: 'Cria orçamento compartilhável, consulta código e valida PDF' },
  { id: 'PROJECTS_FLOW', label: '🏗️ 7. Sistema de Obras & Etapas', desc: 'Cria obra, etapas e vincula orçamento no Diário de Obra' },
  { id: 'PAGES_HEALTH', label: '🖥️ 8. Todas as Telas (Front-End)', desc: 'Testa HTTP 200 em /, /checkout, /lojista, /orcamentos, /admin' },
];

const money = (v: number) =>
  Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function AdminSuperDashboardPage() {
  const [tab, setTab] = useState<'QA' | 'FINANCEIRO' | 'SUPER_ADMIN' | 'CURADORIA' | 'OBRAS'>('FINANCEIRO');
  const [subAdminTab, setSubAdminTab] = useState<'USERS' | 'STORES'>('USERS');
  const [productSubTab, setProductSubTab] = useState<'CATALOG' | 'OFFERS'>('CATALOG');
  const [ordersViewMode, setOrdersViewMode] = useState<'ORDERS' | 'SUBORDERS'>('ORDERS');
  const [parentOrders, setParentOrders] = useState<any[]>([]);
  const [projectsList, setProjectsList] = useState<any[]>([]);
  const [productsList, setProductsList] = useState<any[]>([]);
  const [productSearch, setProductSearch] = useState<string>('');
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [adminUser, setAdminUser] = useState<any>(null);

  // Resumo & QA
  const [summary, setSummary] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [testReport, setTestReport] = useState<any>(null);
  const [runningSuite, setRunningSuite] = useState<string>('');
  const [logFilter, setLogFilter] = useState<string>('ALL');
  const [copiedMsg, setCopiedMsg] = useState<string>('');

  // Financeiro & Relatórios
  const [finData, setFinData] = useState<any>(null);
  const [finStoreFilter, setFinStoreFilter] = useState<string>('ALL');
  const [finCustomerFilter, setFinCustomerFilter] = useState<string>('');
  const [finDateFrom, setFinDateFrom] = useState<string>('');
  const [finDateTo, setFinDateTo] = useState<string>('');
  const [finStatusFilter, setFinStatusFilter] = useState<string>('ALL');
  const [finQuickPeriod, setFinQuickPeriod] = useState<string>('');

  const applyQuickPeriod = (period: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR') => {
    const now = new Date();
    const toLocalISO = (d: Date) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };
    const endStr = toLocalISO(now);
    let start = new Date(now);
    if (period === 'WEEK') {
      start.setDate(now.getDate() - 7);
    } else if (period === 'MONTH') {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (period === 'YEAR') {
      start = new Date(now.getFullYear(), 0, 1);
    }
    setFinQuickPeriod(period);
    setFinDateFrom(toLocalISO(start));
    setFinDateTo(endStr);
  };
  const [selectedOrderModal, setSelectedOrderModal] = useState<any>(null);

  // Super Admin (Usuários e Depósitos)
  const [usersList, setUsersList] = useState<any[]>([]);
  const [storesList, setStoresList] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState<string>('');
  const [storeSearch, setStoreSearch] = useState<string>('');
  const [storeStatusFilter, setStoreStatusFilter] = useState<'ALL' | 'APPROVED' | 'PENDING'>('ALL');
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [selectedStore, setSelectedStore] = useState<any>(null);
  const [newPasswordInput, setNewPasswordInput] = useState<string>('');
  const [resetResult, setResetResult] = useState<any>(null);
  const [feedbackToast, setFeedbackToast] = useState<string>('');

  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    setTimeout(() => setFeedbackToast(''), 4000);
  };

  const loadFinancials = async () => {
    const params = new URLSearchParams();
    if (finStoreFilter !== 'ALL') params.set('storeId', finStoreFilter);
    if (finCustomerFilter.trim()) params.set('customerQuery', finCustomerFilter.trim());
    if (finDateFrom) params.set('dateFrom', finDateFrom);
    if (finDateTo) params.set('dateTo', finDateTo);
    if (finStatusFilter !== 'ALL') params.set('status', finStatusFilter);

    const res = await fetch(`${API_URL}/api/admin/financials?${params.toString()}`, {
      cache: 'no-store',
    });
    if (res.ok) setFinData(await res.json());
  };

  const loadAll = async () => {
    try {
      const [sumRes, logsRes, usersRes, storesRes, prodRes, ordRes, projRes] = await Promise.all([
        fetch(`${API_URL}/api/admin/summary`, { cache: 'no-store' }),
        fetch(`${API_URL}/api/admin/logs`, { cache: 'no-store' }),
        fetch(`${API_URL}/api/admin/users`, { cache: 'no-store' }),
        fetch(`${API_URL}/api/admin/stores-detail`, { cache: 'no-store' }),
        fetch(`${API_URL}/api/admin/products`, { cache: 'no-store' }),
        fetch(`${API_URL}/api/admin/orders`, { cache: 'no-store' }),
        fetch(`${API_URL}/api/admin/projects`, { cache: 'no-store' }),
      ]);
      if (sumRes.ok) setSummary(await sumRes.json());
      if (logsRes.ok) setLogs(await logsRes.json());
      if (usersRes.ok) setUsersList(await usersRes.json());
      if (storesRes.ok) setStoresList(await storesRes.json());
      if (prodRes.ok) setProductsList(await prodRes.json());
      if (ordRes.ok) setParentOrders(await ordRes.json());
      if (projRes.ok) setProjectsList(await projRes.json());

      await loadFinancials();
    } catch (_) {}
  };

  useEffect(() => {
    try {
      const u = localStorage.getItem('construtor_user');
      if (u) setAdminUser(JSON.parse(u));
    } catch (_) {}
    loadAll();
  }, []);

  useEffect(() => {
    loadFinancials();
  }, [finStoreFilter, finDateFrom, finDateTo, finStatusFilter]);

  const handleRunSuite = async (suiteId: string) => {
    setRunningSuite(suiteId);
    try {
      const res = await fetch(`${API_URL}/api/admin/run-tests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ suite: suiteId }),
      });
      if (res.ok) {
        setTestReport(await res.json());
        await loadAll();
      }
    } catch (_) {}
    finally {
      setRunningSuite('');
    }
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    const res = await fetch(`${API_URL}/api/admin/users/${selectedUser.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: selectedUser.name,
        email: selectedUser.email,
        phone: selectedUser.phone,
        document: selectedUser.document,
        role: selectedUser.role,
      }),
    });
    if (res.ok) {
      showToast('✓ Dados do usuário atualizados com sucesso!');
      await loadAll();
    }
  };

  const handleResetPassword = async (userId: string, mode: 'DIRECT' | 'LINK') => {
    setResetResult(null);
    const res = await fetch(`${API_URL}/api/admin/users/${userId}/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, newPassword: newPasswordInput }),
    });
    const data = await res.json();
    if (res.ok) {
      setResetResult(data);
      setNewPasswordInput('');
      showToast(data.message);
      await loadAll();
    } else {
      showToast(`Erro: ${data.error}`);
    }
  };

  const handleSaveStoreEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStore) return;
    const res = await fetch(`${API_URL}/api/admin/stores/${selectedStore.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: selectedStore.name,
        cnpj: selectedStore.cnpj,
        cep: selectedStore.cep,
        address: selectedStore.address,
        pixKey: selectedStore.pixKey,
        pixHolder: selectedStore.pixHolder,
        approved: selectedStore.approved,
      }),
    });
    if (res.ok) {
      showToast('✓ Cadastro e validação do depósito salvos!');
      await loadAll();
    }
  };

  const formatLogLine = (log: any) => {
    const time = new Date(log.createdAt).toLocaleTimeString('pt-BR');
    const meta = log.metadata ? ` | Payload: ${log.metadata}` : '';
    return `[${time}] [${log.status}] [${log.module}] ${log.action} (${log.durationMs}ms) -> ${log.details || ''}${meta}`;
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedMsg(label);
    setTimeout(() => setCopiedMsg(''), 3000);
  };

  const filteredLogs = logs.filter((l) => {
    if (logFilter === 'ALL') return true;
    if (logFilter === 'ERRORS') return l.status === 'ERROR';
    return String(l.module).includes(logFilter);
  });

  const filteredStores = storesList.filter((st) => {
    if (storeStatusFilter === 'APPROVED' && !st.approved) return false;
    if (storeStatusFilter === 'PENDING' && st.approved) return false;
    if (!storeSearch.trim()) return true;
    const q = storeSearch.toLowerCase();
    return (
      st.name?.toLowerCase().includes(q) ||
      st.cnpj?.toLowerCase().includes(q) ||
      st.address?.toLowerCase().includes(q) ||
      st.pixKey?.toLowerCase().includes(q) ||
      st.owner?.name?.toLowerCase().includes(q) ||
      st.owner?.email?.toLowerCase().includes(q)
    );
  });

  const filteredUsers = usersList.filter((u) => {
    if (!userSearch.trim()) return true;
    const q = userSearch.toLowerCase();
    return (
      u.name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.phone?.toLowerCase().includes(q)
    );
  });

  const filteredProducts = productsList.filter((p) => {
    if (!productSearch.trim()) return true;
    const q = productSearch.toLowerCase();
    return (
      p.name?.toLowerCase().includes(q) ||
      p.category?.toLowerCase().includes(q) ||
      p.unit?.toLowerCase().includes(q)
    );
  });

  const allOffers = storesList.flatMap((st: any) =>
    (st.items || st.storeItems || []).map((item: any) => ({
      ...item,
      store: st,
    }))
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <style jsx global>{`
        @media print {
          body { background: #ffffff !important; color: #000000 !important; }
          .no-print { display: none !important; }
          .print-card { background: #ffffff !important; border: 1px solid #cbd5e1 !important; color: #0f172a !important; }
        }
      `}</style>

      <header className="bg-slate-900 border-b border-slate-800 no-print">
        <div className="max-w-7xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <a href="/">
              <ConstrutorLogo />
            </a>
            <span className="text-[11px] font-black uppercase bg-amber-500 text-slate-950 px-2.5 py-0.5 rounded">
              Super Admin • Gestão, Financeiro & QA
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold">
            <a href="/login" className="bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded-xl">
              🔑 {adminUser ? adminUser.email : 'Login Admin'}
            </a>
            <a href="/pedidos-lojista" className="bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded-xl">
              🏪 Lojista
            </a>
            <a href="/" className="bg-amber-500 text-slate-950 px-3.5 py-2 rounded-xl font-extrabold">
              ← Vitrine
            </a>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full px-4 py-6 flex-1 space-y-6">
        {feedbackToast && (
          <div className="bg-emerald-600 text-white text-xs font-black px-4 py-3 rounded-xl shadow-lg no-print">
            {feedbackToast}
          </div>
        )}

        {/* Cards superiores CLICÁVEIS */}
        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-center no-print">
            {[
              { label: 'Usuários', val: summary.users, click: () => { setTab('SUPER_ADMIN'); setSubAdminTab('USERS'); } },
              { label: 'Depósitos', val: summary.stores, click: () => { setTab('SUPER_ADMIN'); setSubAdminTab('STORES'); } },
              { label: 'Produtos', val: summary.products, click: () => { setTab('CURADORIA'); setProductSubTab('CATALOG'); } },
              { label: 'Ofertas', val: summary.storeItems, click: () => { setTab('CURADORIA'); setProductSubTab('OFFERS'); } },
              { label: 'Pedidos', val: summary.orders, click: () => { setTab('FINANCEIRO'); setOrdersViewMode('ORDERS'); } },
              { label: 'Sub-Pedidos', val: summary.subOrders, click: () => { setTab('FINANCEIRO'); setOrdersViewMode('SUBORDERS'); } },
              { label: 'Obras', val: summary.projects, click: () => setTab('OBRAS') },
              { label: 'Logs', val: summary.logs, click: () => setTab('QA') },
            ].map((stat) => (
              <button
                key={stat.label}
                type="button"
                onClick={stat.click}
                className="bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/60 p-3 rounded-xl transition-all cursor-pointer"
                title={`Clique para abrir ${stat.label}`}
              >
                <p className="text-xl font-black text-amber-400">{stat.val}</p>
                <p className="text-[11px] text-slate-300 font-semibold">{stat.label} ↗</p>
              </button>
            ))}
          </div>
        )}

        {/* Navegação principal entre as áreas */}
        <div className="flex flex-wrap gap-2 bg-slate-900 p-2 rounded-2xl border border-slate-800 w-fit text-xs font-extrabold no-print">
          <button
            type="button"
            onClick={() => setTab('FINANCEIRO')}
            className={`px-4 py-2.5 rounded-xl ${tab === 'FINANCEIRO' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'}`}
          >
            💰 Financeiro & Pedidos
          </button>
          <button
            type="button"
            onClick={() => setTab('SUPER_ADMIN')}
            className={`px-4 py-2.5 rounded-xl ${tab === 'SUPER_ADMIN' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'}`}
          >
            👥 Super Admin (Usuários & Depósitos)
          </button>
          <button
            type="button"
            onClick={() => setTab('QA')}
            className={`px-4 py-2.5 rounded-xl ${tab === 'QA' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'}`}
          >
            🧪 Testes Automatizados & Logs
          </button>
          <button
            type="button"
            onClick={() => setTab('CURADORIA')}
            className={`px-4 py-2.5 rounded-xl ${tab === 'CURADORIA' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'}`}
          >
            🏛️ Catálogo, Ofertas & Lojas
          </button>
          <button
            type="button"
            onClick={() => setTab('OBRAS')}
            className={`px-4 py-2.5 rounded-xl ${tab === 'OBRAS' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'}`}
          >
            🏗️ Obras ({projectsList.length})
          </button>
        </div>

        {/* ===================================================================== */}
        {/* ABA 1: FINANCEIRO, PEDIDOS, FILTROS & RELATÓRIO PDF                 */}
        {/* ===================================================================== */}
        {tab === 'FINANCEIRO' && (
          <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl print-card space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-lg font-black">Faturamento & Relatório Operacional Construtor</h1>
                  <p className="text-xs text-slate-400">
                    Acompanhe todo o volume transacionado no marketplace, filtre por loja, cliente ou período e exporte em PDF.
                  </p>
                </div>
                <div className="flex items-center gap-2 no-print">
                  <button
                    type="button"
                    onClick={() => setOrdersViewMode('ORDERS')}
                    className={`px-3 py-2 rounded-xl text-xs font-black ${
                      ordersViewMode === 'ORDERS' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    📦 Pedidos ({parentOrders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrdersViewMode('SUBORDERS')}
                    className={`px-3 py-2 rounded-xl text-xs font-black ${
                      ordersViewMode === 'SUBORDERS' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    🧾 Sub-Pedidos ({finData?.subOrders?.length || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black px-4 py-2.5 rounded-xl shadow"
                  >
                    📄 Gerar / Salvar Relatório PDF
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-end gap-2.5 text-xs no-print">
                <div className="min-w-[170px]">
                  <label className="block text-slate-400 font-bold mb-1">Filtrar por Depósito</label>
                  <select
                    value={finStoreFilter}
                    onChange={(e) => setFinStoreFilter(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="ALL">Todas as Lojas</option>
                    {storesList.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-[170px]">
                  <label className="block text-slate-400 font-bold mb-1">Buscar Cliente</label>
                  <input
                    type="text"
                    placeholder="Nome ou e-mail..."
                    value={finCustomerFilter}
                    onChange={(e) => setFinCustomerFilter(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && loadFinancials()}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Data Início</label>
                  <input
                    type="date"
                    value={finDateFrom}
                    onChange={(e) => { setFinQuickPeriod(''); setFinDateFrom(e.target.value); }}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Data Fim</label>
                  <input
                    type="date"
                    value={finDateTo}
                    onChange={(e) => { setFinQuickPeriod(''); setFinDateTo(e.target.value); }}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Período</label>
                  <div className="flex items-center gap-1">
                    {[
                      { id: 'DAY', label: 'Dia' },
                      { id: 'WEEK', label: 'Semana' },
                      { id: 'MONTH', label: 'Mês' },
                      { id: 'YEAR', label: 'Ano' },
                    ].map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyQuickPeriod(p.id as any)}
                        className={`px-2.5 py-2 rounded-xl font-extrabold transition-colors ${
                          finQuickPeriod === p.id
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={loadFinancials}
                    className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-4 py-2 rounded-xl"
                  >
                    🔍 Filtrar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFinStoreFilter('ALL');
                      setFinCustomerFilter('');
                      setFinDateFrom('');
                      setFinDateTo('');
                      setFinQuickPeriod('');
                      setFinStatusFilter('ALL');
                    }}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold px-3.5 py-2 rounded-xl"
                  >
                    Limpar
                  </button>
                </div>
              </div>

              {finData?.kpis && (
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                  <div className="bg-slate-950 border border-slate-800 p-4 rounded-xl print-card">
                    <p className="text-[11px] text-slate-400 font-bold">Faturamento Total (GMV)</p>
                    <p className="text-xl font-black text-emerald-400 mt-1">{money(finData.kpis.grossRevenue)}</p>
                    <p className="text-[10px] text-slate-500">{finData.kpis.totalSubOrders} sub-pedido(s)</p>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 p-4 rounded-xl print-card">
                    <p className="text-[11px] text-slate-400 font-bold">Confirmado / Entregue</p>
                    <p className="text-xl font-black text-amber-400 mt-1">{money(finData.kpis.confirmedRevenue)}</p>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 p-4 rounded-xl print-card">
                    <p className="text-[11px] text-slate-400 font-bold">Aguardando Pix</p>
                    <p className="text-xl font-black text-sky-400 mt-1">{money(finData.kpis.awaitingPaymentRevenue)}</p>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 p-4 rounded-xl print-card">
                    <p className="text-[11px] text-slate-400 font-bold">Total em Fretes</p>
                    <p className="text-xl font-black text-slate-200 mt-1">{money(finData.kpis.freightRevenue)}</p>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 p-4 rounded-xl print-card">
                    <p className="text-[11px] text-slate-400 font-bold">Ticket Médio</p>
                    <p className="text-xl font-black text-slate-200 mt-1">{money(finData.kpis.averageTicket)}</p>
                  </div>
                </div>
              )}

              {finData?.byStore?.length > 0 && (
                <div className="space-y-2">
                  <h2 className="text-xs font-black uppercase text-slate-400">Faturamento por Depósito Parceiro</h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2 px-2">Depósito</th>
                          <th className="py-2 px-2">CNPJ</th>
                          <th className="py-2 px-2">Pedidos</th>
                          <th className="py-2 px-2">Materiais</th>
                          <th className="py-2 px-2">Fretes</th>
                          <th className="py-2 px-2 text-right">Total Vendido</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {finData.byStore.map((st: any) => (
                          <tr key={st.storeId}>
                            <td className="py-2 px-2 font-bold">{st.storeName}</td>
                            <td className="py-2 px-2 text-slate-400">{st.cnpj}</td>
                            <td className="py-2 px-2">{st.ordersCount}</td>
                            <td className="py-2 px-2">{money(st.productsTotal)}</td>
                            <td className="py-2 px-2">{money(st.freightTotal)}</td>
                            <td className="py-2 px-2 text-right font-black text-emerald-400">{money(st.totalSold)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {ordersViewMode === 'ORDERS' && parentOrders.length > 0 && (
                <div className="space-y-2">
                  <h2 className="text-xs font-black uppercase text-slate-400">
                    Pedidos Principais ({parentOrders.length})
                  </h2>
                  <div className="space-y-2">
                    {parentOrders.map((ord: any) => (
                      <div
                        key={ord.id}
                        className="bg-slate-950 border border-slate-800 p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-black text-white">
                            Pedido #{String(ord.id).slice(0, 8)} • {ord.customerName || ord.customer?.name || 'Cliente'}
                          </p>
                          <p className="text-slate-400">
                            {ord.createdAt ? new Date(ord.createdAt).toLocaleString('pt-BR') : ''} •{' '}
                            {ord.subOrders?.length || 0} depósito(s)
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-black text-emerald-400">{money(ord.totalAmount)}</p>
                          {ord.subOrders?.[0] && (
                            <button
                              type="button"
                              onClick={() => setSelectedOrderModal({ ...ord.subOrders[0], order: ord })}
                              className="text-[11px] text-amber-400 hover:underline font-bold mt-0.5"
                            >
                              Ver detalhes ↗
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h2 className="text-xs font-black uppercase text-slate-400">
                  Sub-Pedidos Registrados (clique em um pedido para abrir os detalhes completos)
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 px-2">Data</th>
                        <th className="py-2 px-2">Cliente</th>
                        <th className="py-2 px-2">Depósito</th>
                        <th className="py-2 px-2">Pagamento</th>
                        <th className="py-2 px-2">Status</th>
                        <th className="py-2 px-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {finData?.subOrders?.map((sub: any) => (
                        <tr
                          key={sub.id}
                          onClick={() => setSelectedOrderModal(sub)}
                          className="hover:bg-slate-800/60 cursor-pointer"
                        >
                          <td className="py-2.5 px-2 text-slate-400 whitespace-nowrap">
                            {new Date(sub.createdAt).toLocaleString('pt-BR')}
                          </td>
                          <td className="py-2.5 px-2 font-bold">
                            {sub.order?.customerName || sub.order?.customer?.name || 'Cliente'}
                          </td>
                          <td className="py-2.5 px-2 text-amber-400 font-semibold">{sub.store?.name}</td>
                          <td className="py-2.5 px-2">
                            {sub.paymentMethod === 'CARD_DELIVERY'
                              ? `Maquininha (${sub.cardType === 'DEBIT' ? 'Débito' : `Crédito ${sub.installments || 1}x`})`
                              : sub.paymentMethod}
                          </td>
                          <td className="py-2.5 px-2">
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-black">{sub.status}</span>
                          </td>
                          <td className="py-2.5 px-2 text-right font-black text-emerald-400">
                            {money(sub.subtotal + sub.freightCost)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* ABA 2: SUPER ADMIN (USUÁRIOS & DEPÓSITOS COM BUSCA, EDIÇÃO E SENHAS)  */}
        {/* ===================================================================== */}
        {tab === 'SUPER_ADMIN' && (
          <div className="space-y-6">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { setSubAdminTab('USERS'); setSelectedStore(null); }}
                className={`px-4 py-2 rounded-xl text-xs font-black ${
                  subAdminTab === 'USERS' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 border border-slate-800'
                }`}
              >
                👤 Usuários & Clientes ({usersList.length})
              </button>
              <button
                type="button"
                onClick={() => { setSubAdminTab('STORES'); setSelectedUser(null); }}
                className={`px-4 py-2 rounded-xl text-xs font-black ${
                  subAdminTab === 'STORES' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 border border-slate-800'
                }`}
              >
                🏪 Depósitos & Lojistas ({storesList.length})
              </button>
            </div>

            {subAdminTab === 'USERS' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-black">Lista de Usuários ({filteredUsers.length})</h2>
                    <input
                      type="text"
                      placeholder="Buscar nome, e-mail ou telefone..."
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white w-60"
                    />
                  </div>

                  <div className="space-y-2 max-h-[540px] overflow-y-auto">
                    {filteredUsers.map((u) => (
                      <div
                        key={u.id}
                        onClick={() => { setSelectedUser({ ...u }); setResetResult(null); }}
                        className={`p-3.5 rounded-xl border cursor-pointer transition-all text-xs ${
                          selectedUser?.id === u.id
                            ? 'bg-slate-800 border-amber-500'
                            : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-black text-white">
                              {u.name}{' '}
                              <span className="ml-1 text-[10px] px-2 py-0.5 rounded bg-slate-800 text-amber-400">
                                {u.role}
                              </span>
                            </p>
                            <p className="text-slate-400">{u.email} • {u.phone}</p>
                          </div>
                          <div className="text-right">
                            <p className="font-black text-emerald-400">{money(u.totalSpent)}</p>
                            <p className="text-[11px] text-slate-400">{u.ordersCount} pedido(s)</p>
                          </div>
                        </div>
                        {u.storesBought?.length > 0 && (
                          <p className="text-[11px] text-slate-400 mt-1.5">
                            Lojas compradas: <span className="text-slate-200">{u.storesBought.join(', ')}</span>
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 bg-slate-900 border border-slate-800 p-5 rounded-2xl text-xs space-y-5">
                  {!selectedUser ? (
                    <p className="text-slate-400 py-12 text-center">
                      Clique em qualquer usuário ao lado para editar dados, redefinir senha, enviar link de recuperação ou ver seus pedidos.
                    </p>
                  ) : (
                    <>
                      <form onSubmit={handleSaveUserEdit} className="space-y-3">
                        <h3 className="text-sm font-black text-amber-400">Editar Cadastro do Usuário</h3>
                        <div>
                          <label className="block text-slate-400 mb-1">Nome Completo</label>
                          <input
                            type="text"
                            value={selectedUser.name}
                            onChange={(e) => setSelectedUser({ ...selectedUser, name: e.target.value })}
                            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-slate-400 mb-1">E-mail</label>
                            <input
                              type="email"
                              value={selectedUser.email}
                              onChange={(e) => setSelectedUser({ ...selectedUser, email: e.target.value })}
                              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-400 mb-1">Telefone / WhatsApp</label>
                            <input
                              type="text"
                              value={selectedUser.phone}
                              onChange={(e) => setSelectedUser({ ...selectedUser, phone: e.target.value })}
                              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-slate-400 mb-1">CPF / CNPJ</label>
                            <input
                              type="text"
                              value={selectedUser.document || ''}
                              onChange={(e) => setSelectedUser({ ...selectedUser, document: e.target.value })}
                              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-400 mb-1">Perfil de Acesso</label>
                            <select
                              value={selectedUser.role}
                              onChange={(e) => setSelectedUser({ ...selectedUser, role: e.target.value })}
                              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                            >
                              <option value="CUSTOMER">CUSTOMER (Cliente)</option>
                              <option value="MERCHANT">MERCHANT (Lojista)</option>
                              <option value="ADMIN">ADMIN (Super Admin)</option>
                            </select>
                          </div>
                        </div>
                        <button
                          type="submit"
                          className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-2.5 rounded-xl"
                        >
                          💾 Salvar Alterações Cadastrais
                        </button>
                      </form>

                      <div className="pt-4 border-t border-slate-800 space-y-3">
                        <h4 className="font-black text-white">Suporte de Acesso & Redefinição de Senha</h4>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Nova senha manual (min. 6)"
                            value={newPasswordInput}
                            onChange={(e) => setNewPasswordInput(e.target.value)}
                            className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                          />
                          <button
                            type="button"
                            onClick={() => handleResetPassword(selectedUser.id, 'DIRECT')}
                            className="bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded-xl font-bold"
                          >
                            Definir Senha
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleResetPassword(selectedUser.id, 'LINK')}
                          className="w-full bg-sky-600 hover:bg-sky-500 text-white font-black py-2.5 rounded-xl"
                        >
                          ✉️ Gerar Link & Senha Provisória para Enviar ao Cliente
                        </button>

                        {resetResult?.resetLink && (
                          <div className="bg-slate-950 border border-sky-800 p-3 rounded-xl space-y-2">
                            <p className="text-emerald-400 font-bold">{resetResult.message}</p>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(
                                    `Olá ${selectedUser.name}! Sua senha provisória no Construtor é: ${resetResult.tempPassword}\nAcesse: ${resetResult.resetLink}`
                                  );
                                  showToast('✓ Mensagem com link e senha copiada!');
                                }}
                                className="bg-emerald-600 text-white font-bold px-3 py-1.5 rounded-lg"
                              >
                                📋 Copiar Link + Senha
                              </button>
                              <a
                                href={`mailto:${selectedUser.email}?subject=Redefinição de Senha - Construtor&body=${encodeURIComponent(
                                  `Olá ${selectedUser.name},\n\nSua senha provisória de acesso ao Construtor é: ${resetResult.tempPassword}\nAcesse pelo link: ${resetResult.resetLink}`
                                )}`}
                                className="bg-slate-800 text-white font-bold px-3 py-1.5 rounded-lg"
                              >
                                📧 Abrir no E-mail
                              </a>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="pt-4 border-t border-slate-800 space-y-2">
                        <h4 className="font-black text-white">Pedidos Feitos ({selectedUser.orders?.length || 0})</h4>
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {selectedUser.orders?.map((ord: any) => (
                            <div key={ord.id} className="bg-slate-950 border border-slate-800 p-2.5 rounded-xl">
                              <div className="flex justify-between font-bold">
                                <span>{new Date(ord.createdAt).toLocaleDateString('pt-BR')}</span>
                                <span className="text-emerald-400">{money(ord.totalAmount)}</span>
                              </div>
                              {ord.subOrders?.map((s: any) => (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => setSelectedOrderModal({ ...s, order: ord })}
                                  className="block text-left text-[11px] text-amber-400 hover:underline mt-1"
                                >
                                  • {s.store?.name} ({money(s.subtotal + s.freightCost)}) — Ver itens ↗
                                </button>
                              ))}
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {subAdminTab === 'STORES' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-4">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-black">Depósitos & Lojistas ({filteredStores.length})</h2>
                      <div className="flex gap-1 text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => setStoreStatusFilter('ALL')}
                          className={`px-2.5 py-1 rounded-lg ${
                            storeStatusFilter === 'ALL' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          Todos
                        </button>
                        <button
                          type="button"
                          onClick={() => setStoreStatusFilter('APPROVED')}
                          className={`px-2.5 py-1 rounded-lg ${
                            storeStatusFilter === 'APPROVED' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          ✓ Validados
                        </button>
                        <button
                          type="button"
                          onClick={() => setStoreStatusFilter('PENDING')}
                          className={`px-2.5 py-1 rounded-lg ${
                            storeStatusFilter === 'PENDING' ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          ⏳ Pendentes
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      placeholder="Buscar depósito por nome, CNPJ, Pix, endereço ou lojista..."
                      value={storeSearch}
                      onChange={(e) => setStoreSearch(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white"
                    />
                  </div>

                  <div className="space-y-2.5 max-h-[540px] overflow-y-auto">
                    {filteredStores.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-6">
                        Nenhum depósito encontrado para essa busca.
                      </p>
                    ) : (
                      filteredStores.map((st) => (
                        <div
                          key={st.id}
                          onClick={() => { setSelectedStore({ ...st }); setResetResult(null); }}
                          className={`p-4 rounded-xl border cursor-pointer text-xs transition-all ${
                            selectedStore?.id === st.id
                              ? 'bg-slate-800 border-amber-500'
                              : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex justify-between items-start">
                            <div>
                              <p className="font-black text-white text-sm">
                                {st.name}{' '}
                                <span
                                  className={`ml-1 text-[10px] px-2 py-0.5 rounded ${
                                    st.approved ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
                                  }`}
                                >
                                  {st.approved ? '✓ Validado' : '⏳ Pendente'}
                                </span>
                              </p>
                              <p className="text-slate-400 mt-0.5">
                                CNPJ: {st.cnpj} • Responsável: {st.owner?.name}
                              </p>
                              <p className="text-slate-400">Pix: {st.pixKey || 'Não cadastrada'}</p>
                            </div>
                            <div className="text-right">
                              <p className="font-black text-emerald-400 text-sm">{money(st.totalSold)}</p>
                              <p className="text-[11px] text-slate-400">{st.ordersCount} venda(s)</p>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="lg:col-span-6 bg-slate-900 border border-slate-800 p-5 rounded-2xl text-xs space-y-5">
                  {!selectedStore ? (
                    <p className="text-slate-400 py-12 text-center">
                      Clique em qualquer depósito ao lado para validar CNPJ, editar chave Pix, redefinir senha do lojista ou abrir seus pedidos.
                    </p>
                  ) : (
                    <>
                      <form onSubmit={handleSaveStoreEdit} className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-black text-amber-400">Editar & Validar Cadastro do Depósito</h3>
                          <label className="flex items-center gap-2 font-bold text-emerald-400 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedStore.approved)}
                              onChange={(e) => setSelectedStore({ ...selectedStore, approved: e.target.checked })}
                            />
                            Loja Aprovada / CNPJ Validado
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-slate-400 mb-1">Nome Fantasia</label>
                            <input
                              type="text"
                              value={selectedStore.name}
                              onChange={(e) => setSelectedStore({ ...selectedStore, name: e.target.value })}
                              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-400 mb-1">CNPJ</label>
                            <input
                              type="text"
                              value={selectedStore.cnpj}
                              onChange={(e) => setSelectedStore({ ...selectedStore, cnpj: e.target.value })}
                              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-slate-400 mb-1">Chave Pix do Depósito</label>
                            <input
                              type="text"
                              value={selectedStore.pixKey || ''}
                              onChange={(e) => setSelectedStore({ ...selectedStore, pixKey: e.target.value })}
                              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-400 mb-1">Titular da Conta Pix</label>
                            <input
                              type="text"
                              value={selectedStore.pixHolder || ''}
                              onChange={(e) => setSelectedStore({ ...selectedStore, pixHolder: e.target.value })}
                              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-slate-400 mb-1">Endereço Completo</label>
                          <input
                            type="text"
                            value={selectedStore.address}
                            onChange={(e) => setSelectedStore({ ...selectedStore, address: e.target.value })}
                            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                          />
                        </div>

                        <button
                          type="submit"
                          className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-2.5 rounded-xl"
                        >
                          💾 Salvar Dados & Validação do Depósito
                        </button>
                      </form>

                      {selectedStore.owner && (
                        <div className="pt-3 border-t border-slate-800 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-bold text-white">Responsável: {selectedStore.owner.name}</p>
                              <p className="text-slate-400">{selectedStore.owner.email}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleResetPassword(selectedStore.owner.id, 'LINK')}
                              className="bg-sky-600 hover:bg-sky-500 text-white font-bold px-3 py-2 rounded-xl"
                            >
                              ✉️ Gerar Link Redefinição Senha
                            </button>
                          </div>

                          {resetResult?.resetLink && (
                            <div className="bg-slate-950 border border-sky-800 p-3 rounded-xl space-y-2">
                              <p className="text-emerald-400 font-bold">{resetResult.message}</p>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(
                                    `Olá ${selectedStore.owner.name}! Sua senha provisória no Construtor é: ${resetResult.tempPassword}\nAcesse: ${resetResult.resetLink}`
                                  );
                                  showToast('✓ Link e senha do lojista copiados!');
                                }}
                                className="bg-emerald-600 text-white font-bold px-3 py-1.5 rounded-lg"
                              >
                                📋 Copiar Link + Senha
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="pt-3 border-t border-slate-800 space-y-2">
                        <h4 className="font-black text-white">
                          Pedidos deste Depósito ({selectedStore.subOrders?.length || 0}) — Clique para abrir
                        </h4>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                          {selectedStore.subOrders?.map((sub: any) => (
                            <div
                              key={sub.id}
                              onClick={() => setSelectedOrderModal({ ...sub, store: selectedStore })}
                              className="flex items-center justify-between bg-slate-950 hover:bg-slate-800 border border-slate-800 p-2.5 rounded-xl cursor-pointer"
                            >
                              <div>
                                <p className="font-bold text-white">
                                  {sub.order?.customerName || sub.order?.customer?.name || 'Cliente'}
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  {new Date(sub.createdAt).toLocaleDateString('pt-BR')} • {sub.status}
                                </p>
                              </div>
                              <span className="font-black text-emerald-400">{money(sub.subtotal + sub.freightCost)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===================================================================== */}
        {/* ABA 3: TESTES AUTOMATIZADOS & LOGS                                    */}
        {/* ===================================================================== */}
        {tab === 'QA' && (
          <>
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl space-y-4">
              <div>
                <h1 className="text-lg font-black text-white">Suíte de Testes Automatizados (API + Conferência no Banco)</h1>
                <p className="text-xs text-slate-400">
                  Testa cada fluxo real, confere os campos no PostgreSQL e limpa os dados de teste automaticamente.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {TEST_SUITES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={Boolean(runningSuite)}
                    onClick={() => handleRunSuite(s.id)}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      s.id === 'ALL'
                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-400'
                        : 'bg-slate-950 hover:bg-slate-800 text-white border-slate-800'
                    }`}
                  >
                    <p className="text-xs font-black">{runningSuite === s.id ? '⏳ Executando...' : s.label}</p>
                    <p className={`text-[11px] mt-1 ${s.id === 'ALL' ? 'text-slate-900' : 'text-slate-400'}`}>{s.desc}</p>
                  </button>
                ))}
              </div>

              {testReport && (
                <div className="pt-4 border-t border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-block text-xs font-black px-3 py-1 rounded-full ${
                        testReport.ok ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'
                      }`}
                    >
                      {testReport.ok
                        ? `✓ TODOS OS TESTES PASSARAM (${testReport.passedCount}/${testReport.total})`
                        : `✕ ${testReport.failedCount} TESTE(S) FALHARAM`}
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          '```json\n' + JSON.stringify(testReport.results, null, 2) + '\n```',
                          '✓ Relatório do teste copiado!'
                        )
                      }
                      className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg"
                    >
                      📋 Copiar Resultado do Teste
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {testReport.results?.map((r: any) => (
                      <div
                        key={r.id}
                        className={`p-4 rounded-xl border text-xs space-y-2 ${
                          r.passed ? 'bg-emerald-950/30 border-emerald-800/60' : 'bg-red-950/40 border-red-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-white">
                            {r.passed ? '✅' : '❌'} [{r.module}] {r.name}
                          </span>
                          <span className="text-[11px] text-slate-400">{r.durationMs} ms</span>
                        </div>
                        <p className={r.passed ? 'text-emerald-300' : 'text-red-300'}>{r.message}</p>
                        {r.checkedFields && Object.keys(r.checkedFields).length > 0 && (
                          <pre className="bg-slate-950/80 p-2.5 rounded-lg text-[11px] text-slate-300 overflow-x-auto">
                            {JSON.stringify(r.checkedFields, null, 2)}
                          </pre>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-black text-white">Logs de Auditoria em Tempo Real</h2>
                  {copiedMsg && <p className="text-xs font-bold text-emerald-400 mt-1">{copiedMsg}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {['ALL', 'ERRORS', 'CHECKOUT', 'PIX', 'LOJISTA', 'ADMIN_SUPPORT', 'TEST'].map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setLogFilter(f)}
                      className={`px-2.5 py-1.5 rounded-lg font-bold ${
                        logFilter === f ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {f === 'ALL' ? 'Todos' : f === 'ERRORS' ? 'Apenas Erros' : f}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        '```text\n' + filteredLogs.map(formatLogLine).join('\n') + '\n```',
                        `✓ ${filteredLogs.length} log(s) copiados!`
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold"
                  >
                    📋 Copiar Logs ({filteredLogs.length})
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`${API_URL}/api/admin/logs`, { method: 'DELETE' });
                      loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-red-950 hover:bg-red-900 text-red-300 font-bold"
                  >
                    Limpar
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 px-2">Hora</th>
                      <th className="py-2 px-2">Módulo</th>
                      <th className="py-2 px-2">Ação / Rota</th>
                      <th className="py-2 px-2">Status</th>
                      <th className="py-2 px-2">Detalhes</th>
                      <th className="py-2 px-2 text-right">Copiar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-800/40">
                        <td className="py-2 px-2 text-slate-400 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleTimeString('pt-BR')}
                        </td>
                        <td className="py-2 px-2 font-extrabold text-amber-400 whitespace-nowrap">{log.module}</td>
                        <td className="py-2 px-2 font-mono text-[11px]">{log.action}</td>
                        <td className="py-2 px-2">
                          <span
                            className={`px-2 py-0.5 rounded font-black text-[10px] ${
                              log.status === 'SUCCESS'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'bg-red-500/20 text-red-400'
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-[11px] text-slate-300 max-w-md truncate">
                          {log.details} {log.metadata ? `• ${log.metadata}` : ''}
                        </td>
                        <td className="py-2 px-2 text-right">
                          <button
                            type="button"
                            onClick={() => copyText(formatLogLine(log), '✓ Linha copiada!')}
                            className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-2 py-1 rounded text-[11px] font-bold"
                          >
                            📋
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* ===================================================================== */}
        {/* ABA 4: CATÁLOGO, OFERTAS & CURADORIA DE LOJAS                         */}
        {/* ===================================================================== */}
        {tab === 'CURADORIA' && (
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setProductSubTab('CATALOG')}
                  className={`px-3.5 py-2 rounded-xl font-black ${
                    productSubTab === 'CATALOG' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  📦 Produtos do Catálogo ({productsList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setProductSubTab('OFFERS')}
                  className={`px-3.5 py-2 rounded-xl font-black ${
                    productSubTab === 'OFFERS' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  🏷️ Ofertas & Curadoria de Lojas ({storesList.length})
                </button>
              </div>

              {productSubTab === 'CATALOG' && (
                <input
                  type="text"
                  placeholder="Buscar produto ou categoria..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white w-64"
                />
              )}
            </div>

            {productSubTab === 'CATALOG' ? (
              <div className="space-y-2 max-h-[540px] overflow-y-auto">
                {filteredProducts.length === 0 ? (
                  <p className="text-slate-400 text-center py-8">Nenhum produto encontrado.</p>
                ) : (
                  filteredProducts.map((prod: any) => (
                    <div
                      key={prod.id}
                      onClick={() => setEditingProduct(prod)}
                      className={`flex items-center justify-between bg-slate-950 p-3.5 rounded-xl border cursor-pointer ${
                        editingProduct?.id === prod.id ? 'border-amber-500' : 'border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <p className="font-bold text-white">{prod.name || `Produto #${prod.id}`}</p>
                        <p className="text-slate-400">
                          {prod.category || 'Sem categoria'} • Unidade: {prod.unit || 'un'}
                        </p>
                      </div>
                      <span className="text-amber-400 font-bold">
                        {prod.weightKg ? `${prod.weightKg} kg` : prod.id}
                      </span>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {allOffers.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="font-black text-amber-400">Ofertas Ativas nos Depósitos ({allOffers.length})</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto">
                      {allOffers.map((off: any, idx: number) => (
                        <div key={off.id || idx} className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex items-center justify-between">
                          <div>
                            <p className="font-bold text-white">{off.product?.name || off.name || 'Oferta'}</p>
                            <p className="text-slate-400">{off.store?.name} • Estoque: {off.stock ?? '-'}</p>
                          </div>
                          <span className="font-black text-emerald-400">{money(off.price)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <h3 className="font-black text-white">Curadoria Rápida de Lojas</h3>
                  {storesList.map((st: any) => (
                    <div
                      key={st.id}
                      className="flex items-center justify-between bg-slate-950 p-3.5 rounded-xl border border-slate-800"
                    >
                      <div>
                        <p className="font-bold text-white">{st.name}</p>
                        <p className="text-slate-400">
                          CNPJ: {st.cnpj} • Pix: {st.pixKey || 'Não cadastrada'}
                        </p>
                      </div>
                      {st.approved ? (
                        <span className="text-emerald-400 font-bold">✓ Aprovada</span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`${API_URL}/api/admin/stores/${st.id}`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ approved: true }),
                            });
                            loadAll();
                          }}
                          className="bg-amber-500 text-slate-950 font-black px-3 py-1.5 rounded-lg"
                        >
                          Aprovar Loja
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===================================================================== */}
        {/* ABA 5: OBRAS (DENTRO DO PAINEL ADMIN)                                 */}
        {/* ===================================================================== */}
        {tab === 'OBRAS' && (
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-white">Obras Cadastradas ({projectsList.length})</h2>
                <p className="text-slate-400">Acompanhe as obras sem sair do painel administrativo.</p>
              </div>
              <a
                href="/orcamentos"
                className="bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold px-3.5 py-2 rounded-xl"
              >
                Abrir Orçamentos & Diário ↗
              </a>
            </div>

            {projectsList.length === 0 ? (
              <p className="text-slate-400 py-8 text-center">Nenhuma obra encontrada.</p>
            ) : (
              <div className="space-y-2">
                {projectsList.map((proj: any) => (
                  <div
                    key={proj.id}
                    className="flex items-center justify-between bg-slate-950 p-3.5 rounded-xl border border-slate-800"
                  >
                    <div>
                      <p className="font-bold text-white">{proj.name || proj.title || `Obra #${proj.id}`}</p>
                      <p className="text-slate-400">{proj.status || proj.address || 'Em acompanhamento'}</p>
                    </div>
                    <span className="text-amber-400 font-bold">#{String(proj.id).slice(0, 8)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* MODAL DETALHE DO PEDIDO AO CLICAR EM QUALQUER PEDIDO */}
      {selectedOrderModal && (
        <div
          className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50 no-print"
          onClick={() => setSelectedOrderModal(null)}
        >
          <div
            className="bg-slate-900 border border-slate-700 max-w-lg w-full rounded-2xl p-6 space-y-4 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <p className="text-[10px] uppercase font-black text-amber-400">Detalhe Completo do Sub-Pedido</p>
                <h3 className="text-base font-black text-white">{selectedOrderModal.store?.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrderModal(null)}
                className="bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg font-bold"
              >
                ✕ Fechar
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-slate-950 p-3.5 rounded-xl border border-slate-800">
              <div>
                <p className="text-slate-400">Cliente</p>
                <p className="font-bold text-white">
                  {selectedOrderModal.order?.customerName || selectedOrderModal.order?.customer?.name || 'Cliente'}
                </p>
                <p className="text-slate-400">
                  {selectedOrderModal.order?.customerPhone || selectedOrderModal.order?.customer?.phone}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Entrega</p>
                <p className="font-bold text-white">{selectedOrderModal.order?.deliveryAddress}</p>
                <p className="text-slate-400">
                  CEP: {selectedOrderModal.order?.deliveryCep} • {selectedOrderModal.vehicleCategory}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="font-black text-slate-300">Itens Comprados:</p>
              {selectedOrderModal.items?.map((it: any) => (
                <div key={it.id} className="flex justify-between bg-slate-950 px-3 py-2 rounded-lg border border-slate-800">
                  <span>
                    {it.quantity}x {it.productName}
                  </span>
                  <span className="font-bold">{money(it.unitPrice * it.quantity)}</span>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-800 pt-3 space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Subtotal Materiais:</span>
                <span>{money(selectedOrderModal.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Frete ({selectedOrderModal.vehicleCategory}):</span>
                <span>{money(selectedOrderModal.freightCost)}</span>
              </div>
              <div className="flex justify-between text-sm font-black text-emerald-400 pt-1">
                <span>Total deste Depósito:</span>
                <span>{money(selectedOrderModal.subtotal + selectedOrderModal.freightCost)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}