'use client';

import React, { useEffect, useState } from 'react';
import { ConstrutorLogo } from '@/components/ConstrutorLogo';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3333';

const TEST_SUITES = [
  { id: "ALL", label: "▶ Rodar Todos os 8 Testes", desc: "Bateria completa: Banco, Lojista, Carrinho, Pix, Cartão, PDF, Obras e Telas" },
  { id: "DB_HEALTH", label: "🗄️ 1. Banco & Chaves Pix", desc: "Verifica lojas únicas, chaves Pix e ofertas ativas" },
  { id: "MERCHANT_ONBOARDING", label: "🏪 2. Cadastro Lojista & Produto", desc: "Cria lojista, loja aprovada, produto na vitrine e limpa" },
  { id: "CART_FREIGHT", label: "🛒 3. Carrinho & Motor de Frete", desc: "Agrupa múltiplos depósitos, veículo ideal e frete" },
  { id: "CHECKOUT_PIX", label: "💠 4. Checkout Pix & Estoque", desc: "Pedido Pix -> Aviso -> Confirmação lojista -> Baixa estoque" },
  { id: "CHECKOUT_CARD", label: "💳 5. Maquininha Parcelada", desc: "Testa Crédito 3x e confere gravação no PostgreSQL" },
  { id: "QUOTES_PDF", label: "📄 6. Orçamentos & Dados PDF", desc: "Cria orçamento compartilhável, consulta código e valida PDF" },
  { id: "PROJECTS_FLOW", label: "🏗️ 7. Sistema de Obras & Etapas", desc: "Cria obra, etapas e vincula orçamento no Diário de Obra" },
  { id: "PAGES_HEALTH", label: "🖥️ 8. Todas as Telas (Front-End)", desc: "Testa HTTP 200 em /, /checkout, /lojista, /orcamentos, /admin" },
];

export default function AdminUnifiedPage() {
  const [tab, setTab] = useState<'QA' | 'CURADORIA'>('QA');
  const [adminUser, setAdminUser] = useState<any>(null);

  const [summary, setSummary] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [testReport, setTestReport] = useState<any>(null);
  const [runningSuite, setRunningSuite] = useState<string>('');
  const [logFilter, setLogFilter] = useState<string>('ALL');
  const [copiedMsg, setCopiedMsg] = useState<string>('');

  const [overview, setOverview] = useState<any>(null);

  useEffect(() => {
    try {
      const u = localStorage.getItem('construtor_user');
      if (u) setAdminUser(JSON.parse(u));
    } catch (_) {}
    loadAll();
  }, []);

  const loadAll = async () => {
    try {
      const [sumRes, logsRes] = await Promise.all([
        fetch(`${API_URL}/api/admin/summary`),
        fetch(`${API_URL}/api/admin/logs`),
      ]);
      if (sumRes.ok) setSummary(await sumRes.json());
      if (logsRes.ok) setLogs(await logsRes.json());

      const token = localStorage.getItem('token') || localStorage.getItem('construtor_token') || '';
      const ovRes = await fetch(`${API_URL}/admin/overview`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (ovRes.ok) setOverview(await ovRes.json());
    } catch (_) {}
  };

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

  const handleApproveStore = async (storeId: string) => {
    const token = localStorage.getItem('token') || localStorage.getItem('construtor_token') || '';
    await fetch(`${API_URL}/admin/stores/${storeId}/approve`, {
      method: 'PATCH',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    loadAll();
  };

  const filteredLogs = logs.filter((l) => {
    if (logFilter === 'ALL') return true;
    if (logFilter === 'ERRORS') return l.status === 'ERROR';
    return String(l.module).includes(logFilter);
  });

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

  const handleCopyFilteredLogs = () => {
    if (filteredLogs.length === 0) return;
    const block = '```text\n' + filteredLogs.map(formatLogLine).join('\n') + '\n```';
    copyText(block, `✓ ${filteredLogs.length} log(s) copiados para a área de transferência!`);
  };

  const handleCopyOnlyErrors = () => {
    const errs = logs.filter((l) => l.status === 'ERROR');
    if (errs.length === 0) {
      setCopiedMsg('Nenhum erro encontrado nos logs!');
      setTimeout(() => setCopiedMsg(''), 2500);
      return;
    }
    const block = '```text\n' + errs.map(formatLogLine).join('\n') + '\n```';
    copyText(block, `✓ ${errs.length} erro(s) copiados!`);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="bg-slate-900 border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <a href="/">
              <ConstrutorLogo />
            </a>
            <span className="text-[11px] font-black uppercase bg-amber-500 text-slate-950 px-2.5 py-0.5 rounded">
              Administração & QA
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

      <main className="max-w-6xl mx-auto w-full px-4 py-8 flex-1 space-y-6">
        <div className="flex gap-2 bg-slate-900 p-2 rounded-2xl border border-slate-800 w-fit text-xs font-extrabold">
          <button
            type="button"
            onClick={() => setTab('QA')}
            className={`px-4 py-2 rounded-xl ${tab === 'QA' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'}`}
          >
            🧪 Testes Automatizados & Logs
          </button>
          <button
            type="button"
            onClick={() => setTab('CURADORIA')}
            className={`px-4 py-2 rounded-xl ${tab === 'CURADORIA' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'}`}
          >
            🏛️ Curadoria de Lojas & Catálogo
          </button>
        </div>

        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-center">
            {[
              { label: 'Usuários', val: summary.users },
              { label: 'Depósitos', val: summary.stores },
              { label: 'Produtos', val: summary.products },
              { label: 'Ofertas', val: summary.storeItems },
              { label: 'Pedidos', val: summary.orders },
              { label: 'Sub-Pedidos', val: summary.subOrders },
              { label: 'Obras', val: summary.projects },
              { label: 'Logs', val: summary.logs },
            ].map((stat) => (
              <div key={stat.label} className="bg-slate-900 border border-slate-800 p-3 rounded-xl">
                <p className="text-xl font-black text-amber-400">{stat.val}</p>
                <p className="text-[11px] text-slate-400 font-semibold">{stat.label}</p>
              </div>
            ))}
          </div>
        )}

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
                    <p className="text-xs font-black">
                      {runningSuite === s.id ? '⏳ Executando...' : s.label}
                    </p>
                    <p className={`text-[11px] mt-1 ${s.id === 'ALL' ? 'text-slate-900' : 'text-slate-400'}`}>
                      {s.desc}
                    </p>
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
                  {['ALL', 'ERRORS', 'CHECKOUT', 'PIX', 'LOJISTA', 'TEST'].map((f) => (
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
                    onClick={handleCopyFilteredLogs}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold"
                  >
                    📋 Copiar Logs ({filteredLogs.length})
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyOnlyErrors}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-extrabold"
                  >
                    🚨 Copiar Erros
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
                        <td className="py-2 px-2 text-[11px] text-slate-300 max-w-md truncate" title={formatLogLine(log)}>
                          {log.details} {log.metadata ? `• ${log.metadata}` : ''}
                        </td>
                        <td className="py-2 px-2 text-right">
                          <button
                            type="button"
                            onClick={() => copyText(formatLogLine(log), '✓ Linha copiada!')}
                            className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-2 py-1 rounded text-[11px] font-bold"
                            title="Copiar esta linha de log"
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

        {tab === 'CURADORIA' && (
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl space-y-4 text-xs">
            <h2 className="text-base font-black text-white">Depósitos Cadastrados & Aprovação</h2>
            {!overview?.stores ? (
              <p className="text-slate-400">
                Faça login em <a href="/login" className="text-amber-400 underline">/login</a> para carregar a curadoria de lojas.
              </p>
            ) : (
              <div className="space-y-2">
                {overview.stores.map((st: any) => (
                  <div key={st.id} className="flex items-center justify-between bg-slate-950 p-3.5 rounded-xl border border-slate-800">
                    <div>
                      <p className="font-bold text-white">{st.name}</p>
                      <p className="text-slate-400">CNPJ: {st.cnpj} • Pix: {st.pixKey || 'Não cadastrada'}</p>
                    </div>
                    {st.approved ? (
                      <span className="text-emerald-400 font-bold">✓ Aprovada</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleApproveStore(st.id)}
                        className="bg-amber-500 text-slate-950 font-black px-3 py-1.5 rounded-lg"
                      >
                        Aprovar Loja
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
