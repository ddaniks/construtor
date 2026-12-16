'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ConstrutorLogo } from '@/components/ConstrutorLogo';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3333';

function OrcamentosContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = useState<'ORCAMENTOS' | 'OBRAS'>('ORCAMENTOS');

  // --- Estados de Orçamento ---
  const [quoteCodeInput, setQuoteCodeInput] = useState('');
  const [quoteData, setQuoteData] = useState<any>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [copiedMsg, setCopiedMsg] = useState('');

  // --- Estados de Obras ---
  const [projectCodeInput, setProjectCodeInput] = useState('');
  const [activeProject, setActiveProject] = useState<any>(null);
  const [recentProjects, setRecentProjects] = useState<any[]>([]);
  const [projectError, setProjectError] = useState('');
  const [showNewProjectForm, setShowNewProjectForm] = useState(false);

  // Form Nova Obra
  const [newProjTitle, setNewProjTitle] = useState('');
  const [newProjOwner, setNewProjOwner] = useState('');
  const [newProjBuilder, setNewProjBuilder] = useState('');
  const [newProjCep, setNewProjCep] = useState('');
  const [newProjCity, setNewProjCity] = useState('São Paulo');
  const [newProjState, setNewProjState] = useState('SP');
  const [newProjBudget, setNewProjBudget] = useState('');

  // Form Anexar Planta / Croqui
  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState('PLANTA');
  const [docUrl, setDocUrl] = useState('');

  const fetchQuote = async (codeToSearch: string) => {
    const clean = codeToSearch.trim().toUpperCase();
    if (!clean) return;
    setQuoteLoading(true);
    setQuoteError('');
    try {
      const res = await fetch(`${API_URL}/api/quotes/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setQuoteData(null);
        setQuoteError(data.error || 'Orçamento não encontrado.');
      } else {
        setQuoteData(data);
      }
    } catch (_) {
      setQuoteError('Erro de conexão com o servidor.');
    } finally {
      setQuoteLoading(false);
    }
  };

  const fetchRecentProjects = async () => {
    try {
      const res = await fetch(`${API_URL}/api/projects`);
      if (res.ok) {
        const list = await res.json();
        setRecentProjects(list);
      }
    } catch (_) {}
  };

  const fetchProject = async (codeToSearch: string) => {
    const clean = codeToSearch.trim().toUpperCase();
    if (!clean) return;
    setProjectError('');
    try {
      const res = await fetch(`${API_URL}/api/projects/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setActiveProject(null);
        setProjectError(data.error || 'Obra não encontrada.');
      } else {
        setActiveProject(data);
      }
    } catch (_) {
      setProjectError('Erro ao carregar obra.');
    }
  };

  useEffect(() => {
    const qCode = searchParams.get('codigo');
    const pCode = searchParams.get('obra');
    if (qCode) {
      setActiveTab('ORCAMENTOS');
      setQuoteCodeInput(qCode.toUpperCase());
      fetchQuote(qCode);
    } else if (pCode) {
      setActiveTab('OBRAS');
      setProjectCodeInput(pCode.toUpperCase());
      fetchProject(pCode);
    }
    fetchRecentProjects();
  }, [searchParams]);

  const handleApproveAndSendToCart = async () => {
    if (!quoteData) return;
    try {
      await fetch(`${API_URL}/api/quotes/${quoteData.code}/approve`, { method: 'PATCH' });
    } catch (_) {}

    // Salva os itens aprovados no localStorage para a vitrine importar no carrinho
    const payload = {
      quoteCode: quoteData.code,
      deliveryMode: quoteData.deliveryMode || 'EXPRESS',
      items: quoteData.items.map((i: any) => ({
        offer: {
          id: i.offerId,
          price: Number(i.unitPrice),
          stock: 999,
          storeId: i.storeId,
          store: { id: i.storeId, name: i.storeName },
          product: { name: i.productName, category: i.category, imageUrl: i.imageUrl },
        },
        quantity: i.quantity,
      })),
    };
    localStorage.setItem('construtor_approved_quote_cart', JSON.stringify(payload));
    router.push('/?orcamento_aprovado=1');
  };

  const handleCopyShareLink = (textToCopy: string) => {
    navigator.clipboard.writeText(textToCopy);
    setCopiedMsg('Link copiado para enviar no WhatsApp!');
    setTimeout(() => setCopiedMsg(''), 3500);
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjTitle.trim()) return;
    try {
      const res = await fetch(`${API_URL}/api/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newProjTitle,
          ownerName: newProjOwner,
          builderName: newProjBuilder,
          cep: newProjCep,
          city: newProjCity,
          state: newProjState,
          budgetLimit: newProjBudget ? Number(newProjBudget) : null,
        }),
      });
      const created = await res.json();
      if (res.ok) {
        setActiveProject(created);
        setProjectCodeInput(created.code);
        setShowNewProjectForm(false);
        setNewProjTitle('');
        fetchRecentProjects();
      }
    } catch (_) {}
  };

  const handleStageStatusChange = async (stageId: string, nextStatus: string) => {
    try {
      await fetch(`${API_URL}/api/projects/stages/${stageId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (activeProject?.code) fetchProject(activeProject.code);
    } catch (_) {}
  };

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject?.code || !docTitle.trim() || !docUrl.trim()) return;
    try {
      const res = await fetch(`${API_URL}/api/projects/${activeProject.code}/documents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: docTitle, fileType: docType, fileUrl: docUrl }),
      });
      if (res.ok) {
        setDocTitle('');
        setDocUrl('');
        fetchProject(activeProject.code);
      }
    } catch (_) {}
  };

  const handleFileUploadLocal = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!docTitle) setDocTitle(file.name.replace(/\.[^/.]+$/, ''));
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setDocUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  // Cálculos do progresso da obra selecionada
  const projectTotalSpent = activeProject?.quotes
    ? activeProject.quotes.reduce((acc: number, q: any) => acc + Number(q.totalAmount || 0), 0)
    : 0;

  const completedStagesCount = activeProject?.stages
    ? activeProject.stages.filter((s: any) => s.status === 'DONE').length
    : 0;
  const totalStagesCount = activeProject?.stages?.length || 1;
  const progressPercent = Math.round((completedStagesCount / totalStagesCount) * 100);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Cabeçalho Laranja da Marca (oculto na impressão de PDF) */}
      <header className="print:hidden bg-gradient-to-r from-amber-600 via-orange-600 to-amber-600 text-white shadow-sm">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex items-center justify-between gap-4">
          <a href="/">
            <ConstrutorLogo onOrange />
          </a>
          <div className="flex items-center gap-3 text-xs font-bold">
            <a
              href="/"
              className="bg-slate-950/90 hover:bg-slate-950 text-white px-4 py-2 rounded-xl transition-colors"
            >
              ← Voltar para Vitrine
            </a>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto w-full px-4 py-8 flex-1 space-y-6">
        {/* Seletor de Modo: Orçamentos vs Diário de Obra */}
        <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div>
            <h1 className="text-xl font-black text-slate-900">Central de Orçamentos & Obras</h1>
            <p className="text-xs text-slate-500">
              Compartilhe listas de materiais para aprovação e acompanhe o histórico completo da sua obra.
            </p>
          </div>

          <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 self-start">
            <button
              type="button"
              onClick={() => setActiveTab('ORCAMENTOS')}
              className={`px-4 py-2 rounded-lg text-xs font-extrabold transition-all ${
                activeTab === 'ORCAMENTOS'
                  ? 'bg-amber-500 text-slate-950 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              📋 Consultar Orçamento
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('OBRAS')}
              className={`px-4 py-2 rounded-lg text-xs font-extrabold transition-all ${
                activeTab === 'OBRAS'
                  ? 'bg-amber-500 text-slate-950 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              🏗️ Diário & Progresso da Obra
            </button>
          </div>
        </div>

        {/* ========================================================= */}
        {/* ABA 1: REGRA ORÇAMENTO (BUSCA POR CÓDIGO + APROVAÇÃO + PDF) */}
        {/* ========================================================= */}
        {activeTab === 'ORCAMENTOS' && (
          <div className="space-y-6">
            {/* Barra de Consulta */}
            <div className="print:hidden bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
              <label className="block text-sm font-extrabold text-slate-800">
                Digite o número do orçamento para visualizar e aprovar
              </label>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  fetchQuote(quoteCodeInput);
                }}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <input
                  type="text"
                  value={quoteCodeInput}
                  onChange={(e) => setQuoteCodeInput(e.target.value)}
                  placeholder="Ex: ORC-2026-4810"
                  className="flex-1 border-2 border-slate-200 focus:border-amber-500 rounded-xl px-4 py-3 text-sm font-bold uppercase outline-none"
                />
                <button
                  type="submit"
                  disabled={quoteLoading}
                  className="bg-slate-950 hover:bg-slate-800 text-white font-extrabold text-xs px-6 py-3 rounded-xl transition-colors"
                >
                  {quoteLoading ? 'Buscando...' : '🔍 Buscar Orçamento'}
                </button>
              </form>
              {quoteError && <p className="text-xs font-bold text-red-600">{quoteError}</p>}
              {copiedMsg && <p className="text-xs font-bold text-emerald-600">✓ {copiedMsg}</p>}
            </div>

            {/* Documento do Orçamento (Pronto para tela e impressão PDF A4) */}
            {quoteData && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden print:border-none print:shadow-none">
                {/* Cabeçalho do Orçamento */}
                <div className="p-6 bg-slate-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 print:bg-white print:text-slate-900 print:border-b-2 print:border-slate-900">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="bg-amber-500 text-slate-950 font-black text-xs px-2.5 py-1 rounded-md">
                        {quoteData.code}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          quoteData.status === 'APPROVED'
                            ? 'bg-emerald-500/20 text-emerald-300 print:text-emerald-700'
                            : 'bg-amber-500/20 text-amber-300 print:text-amber-700'
                        }`}
                      >
                        {quoteData.status === 'APPROVED' ? '✓ Aprovado' : 'Aguardando Aprovação'}
                      </span>
                    </div>
                    <h2 className="text-xl font-black mt-1">{quoteData.title}</h2>
                    <p className="text-xs text-slate-400 print:text-slate-600">
                      {quoteData.authorName ? `Elaborado por: ${quoteData.authorName} • ` : ''}
                      Emitido em {new Date(quoteData.createdAt).toLocaleDateString('pt-BR')}
                      {quoteData.project ? ` • Obra: ${quoteData.project.title} (${quoteData.project.code})` : ''}
                    </p>
                  </div>

                  {/* Ações de Compartilhamento e PDF */}
                  <div className="print:hidden flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyShareLink(
                          `${window.location.origin}/orcamentos?codigo=${quoteData.code}`
                        )
                      }
                      className="bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs px-3.5 py-2.5 rounded-xl border border-slate-700"
                    >
                      🔗 Copiar Link
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="bg-white hover:bg-slate-100 text-slate-900 font-extrabold text-xs px-3.5 py-2.5 rounded-xl"
                    >
                      📄 Baixar PDF
                    </button>
                    <button
                      type="button"
                      onClick={handleApproveAndSendToCart}
                      className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl shadow-sm"
                    >
                      ✓ Aprovar e Comprar Agora
                    </button>
                  </div>
                </div>

                {quoteData.notes && (
                  <div className="px-6 py-3 bg-amber-50 border-b border-amber-200 text-xs text-amber-950">
                    <strong>Observação do responsável técnico / pedreiro:</strong> {quoteData.notes}
                  </div>
                )}

                {/* Tabela de Materiais do Orçamento */}
                <div className="p-6 overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b-2 border-slate-200 text-slate-500 uppercase text-[11px]">
                        <th className="py-2.5 pr-4">Material</th>
                        <th className="py-2.5 px-3">Depósito Fornecedor</th>
                        <th className="py-2.5 px-3 text-center">Qtd.</th>
                        <th className="py-2.5 px-3 text-right">Valor Unit.</th>
                        <th className="py-2.5 pl-3 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {quoteData.items.map((item: any) => (
                        <tr key={item.id}>
                          <td className="py-3 pr-4 font-bold text-slate-900">{item.productName}</td>
                          <td className="py-3 px-3 text-slate-600">{item.storeName}</td>
                          <td className="py-3 px-3 text-center font-extrabold">{item.quantity}</td>
                          <td className="py-3 px-3 text-right text-slate-600">
                            R$ {Number(item.unitPrice).toFixed(2).replace('.', ',')}
                          </td>
                          <td className="py-3 pl-3 text-right font-black text-slate-900">
                            R$ {(Number(item.unitPrice) * item.quantity).toFixed(2).replace('.', ',')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="mt-6 pt-4 border-t-2 border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <p className="text-[11px] text-slate-500 max-w-md">
                      * Valores sujeitos à disponibilidade de estoque no momento da aprovação. O frete exato por veículo é confirmado no checkout.
                    </p>
                    <div className="text-right">
                      <span className="block text-xs text-slate-500 font-semibold">Total Estimado dos Materiais</span>
                      <span className="text-2xl font-black text-amber-600">
                        R$ {Number(quoteData.totalAmount).toFixed(2).replace('.', ',')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* ABA 2: REGRA DIÁRIO / PROGRESSO DA OBRA & PLANTAS         */}
        {/* ========================================================= */}
        {activeTab === 'OBRAS' && (
          <div className="space-y-6">
            {/* Barra de Busca ou Criação de Obra */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">Acompanhar ou Criar Obra</h2>
                  <p className="text-xs text-slate-500">
                    Centralize orçamentos, compras, etapas concluídas e plantas da obra em um único código compartilhável.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewProjectForm(!showNewProjectForm)}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl shrink-0"
                >
                  {showNewProjectForm ? 'Fechar Formulário' : '+ Nova Obra'}
                </button>
              </div>

              {showNewProjectForm && (
                <form
                  onSubmit={handleCreateProject}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs"
                >
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Nome da Obra *</label>
                    <input
                      type="text"
                      required
                      value={newProjTitle}
                      onChange={(e) => setNewProjTitle(e.target.value)}
                      placeholder="Ex: Reforma Casa Osasco"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Dono da Obra (Cliente)</label>
                    <input
                      type="text"
                      value={newProjOwner}
                      onChange={(e) => setNewProjOwner(e.target.value)}
                      placeholder="Ex: João Silva"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Pedreiro / Responsável</label>
                    <input
                      type="text"
                      value={newProjBuilder}
                      onChange={(e) => setNewProjBuilder(e.target.value)}
                      placeholder="Ex: Mestre Carlos"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Cidade / UF</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newProjCity}
                        onChange={(e) => setNewProjCity(e.target.value)}
                        className="flex-1 border border-slate-300 rounded-lg px-3 py-2 bg-white"
                      />
                      <input
                        type="text"
                        maxLength={2}
                        value={newProjState}
                        onChange={(e) => setNewProjState(e.target.value.toUpperCase())}
                        className="w-14 border border-slate-300 rounded-lg px-2 py-2 bg-white text-center"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Teto Previsto (R$ opcional)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={newProjBudget}
                      onChange={(e) => setNewProjBudget(e.target.value)}
                      placeholder="Ex: 15000"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="w-full bg-slate-950 hover:bg-slate-800 text-white font-extrabold py-2 rounded-lg"
                    >
                      Criar Registro da Obra
                    </button>
                  </div>
                </form>
              )}

              {/* Buscar obra existente */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  fetchProject(projectCodeInput);
                }}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <input
                  type="text"
                  value={projectCodeInput}
                  onChange={(e) => setProjectCodeInput(e.target.value)}
                  placeholder="Digite o código da obra (Ex: OBRA-2026-3910)"
                  className="flex-1 border border-slate-300 rounded-xl px-4 py-2.5 text-xs font-bold uppercase outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-5 py-2.5 rounded-xl"
                >
                  Abrir Obra
                </button>
              </form>
              {projectError && <p className="text-xs font-bold text-red-600">{projectError}</p>}
              {copiedMsg && <p className="text-xs font-bold text-emerald-600">✓ {copiedMsg}</p>}

              {/* Atalhos das obras recentes */}
              {recentProjects.length > 0 && !activeProject && (
                <div className="pt-2 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Obras Cadastradas</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {recentProjects.map((proj) => (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => {
                          setProjectCodeInput(proj.code);
                          setActiveProject(proj);
                        }}
                        className="text-left p-3.5 rounded-xl border border-slate-200 hover:border-amber-500 bg-slate-50/70 transition-all"
                      >
                        <span className="text-[10px] font-black text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
                          {proj.code}
                        </span>
                        <p className="text-sm font-extrabold text-slate-900 mt-1.5">{proj.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {proj.city}, {proj.state} • {proj.quotes?.length || 0} orçamentos
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Painel Detalhado da Obra Selecionada */}
            {activeProject && (
              <div className="space-y-6">
                {/* Resumo e Barra de Progresso */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="bg-slate-950 text-amber-400 font-black text-xs px-2.5 py-1 rounded-md">
                          {activeProject.code}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">
                          📍 {activeProject.city}, {activeProject.state}
                        </span>
                      </div>
                      <h3 className="text-xl font-black text-slate-900 mt-1.5">{activeProject.title}</h3>
                      <p className="text-xs text-slate-500">
                        {activeProject.ownerName ? `Proprietário: ${activeProject.ownerName} • ` : ''}
                        {activeProject.builderName ? `Responsável: ${activeProject.builderName}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyShareLink(
                            `${window.location.origin}/orcamentos?obra=${activeProject.code}`
                          )
                        }
                        className="bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold text-xs px-3.5 py-2.5 rounded-xl"
                      >
                        🔗 Compartilhar Obra com Cliente
                      </button>
                      <a
                        href={`/?obra=${activeProject.code}`}
                        className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl"
                      >
                        + Comprar / Orçar para esta Obra
                      </a>
                    </div>
                  </div>

                  {/* Indicadores Financeiros e Avanço */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[11px] font-bold text-slate-500 uppercase">Progresso das Etapas</span>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-xl font-black text-slate-900">{progressPercent}%</span>
                        <span className="text-xs text-slate-500">
                          {completedStagesCount}/{totalStagesCount} concluídas
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full mt-2 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all"
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[11px] font-bold text-slate-500 uppercase">Total Orçado / Comprado</span>
                      <p className="text-xl font-black text-amber-600 mt-1">
                        R$ {projectTotalSpent.toFixed(2).replace('.', ',')}
                      </p>
                      {activeProject.budgetLimit && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Teto previsto: R$ {Number(activeProject.budgetLimit).toFixed(2).replace('.', ',')}
                        </p>
                      )}
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[11px] font-bold text-slate-500 uppercase">Plantas & Anexos</span>
                      <p className="text-xl font-black text-slate-900 mt-1">
                        {activeProject.documents?.length || 0} arquivos
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">Croquis, plantas e registros</p>
                    </div>
                  </div>
                </div>

                {/* Grid 2 Colunas: Etapas da Obra + Pasta de Plantas */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Checklist de Etapas */}
                  <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                    <h4 className="text-sm font-extrabold text-slate-900">Etapas da Obra (Clique para atualizar)</h4>
                    <div className="space-y-2.5">
                      {activeProject.stages?.map((stage: any) => (
                        <div
                          key={stage.id}
                          className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2"
                        >
                          <span className="text-xs font-bold text-slate-800">{stage.name}</span>
                          <select
                            value={stage.status}
                            onChange={(e) => handleStageStatusChange(stage.id, e.target.value)}
                            className={`text-[11px] font-extrabold rounded-lg px-2.5 py-1 border outline-none ${
                              stage.status === 'DONE'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                : stage.status === 'IN_PROGRESS'
                                ? 'bg-amber-50 text-amber-800 border-amber-300'
                                : 'bg-slate-50 text-slate-600 border-slate-200'
                            }`}
                          >
                            <option value="PENDING">Pendente</option>
                            <option value="IN_PROGRESS">Em Andamento</option>
                            <option value="DONE">✓ Concluída</option>
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Pasta de Plantas e Croquis */}
                  <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
                    <h4 className="text-sm font-extrabold text-slate-900">📐 Pasta de Plantas & Croquis</h4>

                    <form onSubmit={handleAddDocument} className="space-y-2 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={docTitle}
                          onChange={(e) => setDocTitle(e.target.value)}
                          placeholder="Título (ex: Planta Hidráulica)"
                          className="col-span-2 border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                        />
                        <select
                          value={docType}
                          onChange={(e) => setDocType(e.target.value)}
                          className="border border-slate-300 rounded-lg px-2 py-1.5 bg-white font-bold"
                        >
                          <option value="PLANTA">Planta</option>
                          <option value="CROQUI">Croqui</option>
                          <option value="FOTO">Foto Obra</option>
                        </select>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          onChange={handleFileUploadLocal}
                          className="text-[11px] text-slate-600 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:bg-slate-200 file:font-bold"
                        />
                        <button
                          type="submit"
                          className="bg-slate-900 hover:bg-slate-800 text-white font-bold px-3 py-1.5 rounded-lg shrink-0"
                        >
                          + Anexar
                        </button>
                      </div>
                    </form>

                    {(!activeProject.documents || activeProject.documents.length === 0) ? (
                      <p className="text-xs text-slate-400 text-center py-4">
                        Nenhuma planta ou croqui anexado ainda.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-56 overflow-y-auto">
                        {activeProject.documents.map((doc: any) => (
                          <div
                            key={doc.id}
                            className="p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <span className="text-[10px] font-black bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded mr-2">
                                {doc.fileType}
                              </span>
                              <span className="font-bold text-slate-800">{doc.title}</span>
                            </div>
                            <a
                              href={doc.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-amber-700 hover:underline font-extrabold shrink-0"
                            >
                              Abrir ↗
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Histórico de Orçamentos / Materiais da Obra */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                  <h4 className="text-sm font-extrabold text-slate-900">
                    Histórico de Listas e Materiais Vinculados à Obra
                  </h4>
                  {(!activeProject.quotes || activeProject.quotes.length === 0) ? (
                    <p className="text-xs text-slate-500">
                      Nenhum orçamento vinculado ainda. Ao gerar um orçamento no carrinho, informe o código{' '}
                      <strong>{activeProject.code}</strong> para registrar aqui.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {activeProject.quotes.map((q: any) => (
                        <div key={q.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                          <div>
                            <span className="font-black text-amber-700 mr-2">{q.code}</span>
                            <span className="font-bold text-slate-900">{q.title}</span>
                            <span className="text-slate-400 ml-2">
                              ({new Date(q.createdAt).toLocaleDateString('pt-BR')})
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-black text-slate-900">
                              R$ {Number(q.totalAmount).toFixed(2).replace('.', ',')}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab('ORCAMENTOS');
                                setQuoteCodeInput(q.code);
                                fetchQuote(q.code);
                              }}
                              className="text-amber-700 hover:underline font-bold"
                            >
                              Ver Lista
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function OrcamentosPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm font-bold">Carregando Orçamentos & Obras...</div>}>
      <OrcamentosContent />
    </Suspense>
  );
}
