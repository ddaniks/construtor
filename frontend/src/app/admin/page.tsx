'use client';

import { ConstrutorLogo } from '@/components/ConstrutorLogo';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

const API_URL = 'http://localhost:3333';

const MASTER_CATEGORIES = ['Básicos', 'Agregados', 'Hidráulica', 'Elétrica', 'Ferramentas', 'Acabamento'];

export default function AdminPage() {
  const router = useRouter();
  const [stores, setStores] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Básicos');
  const [unit, setUnit] = useState('unidade');
  const [weightKg, setWeightKg] = useState('1');
  const [minVehicle, setMinVehicle] = useState<'MOTO' | 'UTILITY' | 'TRUCK'>('MOTO');
  const [imageUrl, setImageUrl] = useState('');

  const loadAdminData = useCallback(async () => {
    const token = localStorage.getItem('construtor_token');
    if (!token) {
      router.push('/login');
      return;
    }

    const res = await fetch(`${API_URL}/admin/overview`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      router.push('/login');
      return;
    }

    const data = await res.json();
    setStores(data.stores || []);
    setProducts(data.products || []);
  }, [router]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (active) await loadAdminData();
    })();
    return () => {
      active = false;
    };
  }, [loadAdminData]);

  const toggleApproval = async (storeId: string, approved: boolean) => {
    const token = localStorage.getItem('construtor_token');
    await fetch(`${API_URL}/admin/stores/${storeId}/approve`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ approved }),
    });
    loadAdminData();
  };

  const handleCurateProduct = async (productId: string, newCategory: string, newVehicle: string) => {
    const token = localStorage.getItem('construtor_token');
    await fetch(`${API_URL}/admin/products/${productId}/curate`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ category: newCategory, minVehicle: newVehicle, curated: true }),
    });
    loadAdminData();
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('construtor_token');
    await fetch(`${API_URL}/admin/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name,
        category,
        unit,
        weightKg: Number(weightKg),
        minVehicle,
        imageUrl: imageUrl.trim() || null,
      }),
    });
    setName('');
    setImageUrl('');
    loadAdminData();
  };

  const pendingProducts = products.filter((p) => p.curated === false);
  const storeMap = Object.fromEntries(stores.map((s) => [s.id, s.name]));

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="bg-indigo-950 text-white px-6 py-4 shadow">
        <div className="max-w-5xl mx-auto flex justify-between items-center">
          <div>
            <h1 className="text-xl font-bold">Administração — Construtor</h1>
            <p className="text-xs text-indigo-300">Curadoria do catálogo mestre e aprovação de depósitos</p>
          </div>
          <Link href="/" className="bg-indigo-800 hover:bg-indigo-700 px-3 py-2 rounded text-xs font-semibold">
            Ver Vitrine
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6 space-y-8">
        {/* Fila de Fiscalização de Produtos Novos dos Lojistas */}
        <section className="bg-white p-5 rounded-lg border border-amber-300 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-base text-amber-950">
                Fiscalização de Produtos Novos ({pendingProducts.length} pendentes)
              </h2>
              <p className="text-xs text-slate-500">
                Vincule à Categoria Master e valide o porte do veículo sem alterar o nome dado pelo lojista.
              </p>
            </div>
          </div>

          {pendingProducts.length === 0 ? (
            <p className="text-xs text-slate-500">Nenhum produto novo aguardando curadoria no momento.</p>
          ) : (
            <div className="divide-y">
              {pendingProducts.map((p) => (
                <div key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-sm text-slate-900">{p.name}</p>
                    <p className="text-xs text-slate-500">
                      Criado por: <strong>{storeMap[p.createdByStoreId] || 'Depósito Parceiro'}</strong> • {p.unit} ({p.weightKg}kg)
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      id={`cat-${p.id}`}
                      defaultValue={MASTER_CATEGORIES.includes(p.category) ? p.category : 'Básicos'}
                      className="border rounded px-2.5 py-1.5 text-xs bg-white font-medium"
                    >
                      {MASTER_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          Master: {cat}
                        </option>
                      ))}
                    </select>
                    <select
                      id={`veh-${p.id}`}
                      defaultValue={p.minVehicle}
                      className="border rounded px-2.5 py-1.5 text-xs bg-white font-medium"
                    >
                      <option value="MOTO">Moto</option>
                      <option value="UTILITY">Utilitário</option>
                      <option value="TRUCK">Caminhão</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const catEl = document.getElementById(`cat-${p.id}`) as HTMLSelectElement;
                        const vehEl = document.getElementById(`veh-${p.id}`) as HTMLSelectElement;
                        handleCurateProduct(p.id, catEl.value, vehEl.value);
                      }}
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                    >
                      Vincular e Aprovar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Aprovação de Lojas */}
        <section className="bg-white p-5 rounded-lg border shadow-xs space-y-4">
          <h2 className="font-bold text-base">Depósitos Parceiros ({stores.length})</h2>
          <div className="divide-y">
            {stores.map((s) => (
              <div key={s.id} className="py-3 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <p className="font-bold text-sm">{s.name} <span className="text-xs font-normal text-slate-500">(CNPJ: {s.cnpj})</span></p>
                  <p className="text-xs text-slate-500">Responsável: {s.owner.name} — {s.owner.email}</p>
                </div>
                <button
                  onClick={() => toggleApproval(s.id, !s.approved)}
                  className={`px-3 py-1.5 rounded text-xs font-bold ${
                    s.approved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-600 text-white'
                  }`}
                >
                  {s.approved ? 'Aprovado (Clique para suspender)' : 'Aprovar Depósito'}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Cadastro Direto no Catálogo Mestre */}
        <section className="bg-white p-5 rounded-lg border shadow-xs space-y-4">
          <h2 className="font-bold text-base">Cadastrar Produto Direto no Catálogo Mestre</h2>
          <form onSubmit={handleCreateProduct} className="grid grid-cols-1 md:grid-cols-6 gap-3">
            <input
              required
              placeholder="Nome do produto"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="md:col-span-2 border rounded px-3 py-2 text-sm"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="border rounded px-3 py-2 text-sm bg-white"
            >
              {MASTER_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            <input
              required
              placeholder="Unidade (ex: saco 50kg)"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="border rounded px-3 py-2 text-sm"
            />
            <select
              value={minVehicle}
              onChange={(e) => setMinVehicle(e.target.value as 'MOTO' | 'UTILITY' | 'TRUCK')}
              className="border rounded px-3 py-2 text-sm bg-white"
            >
              <option value="MOTO">Moto (Leve)</option>
              <option value="UTILITY">Utilitário (Médio)</option>
              <option value="TRUCK">Caminhão (Pesado)</option>
            </select>
            <input
              required
              type="number"
              step="0.1"
              placeholder="Peso (kg)"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className="border rounded px-3 py-2 text-sm"
            />
            <input
              placeholder="URL da foto (opcional)"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className="md:col-span-4 border rounded px-3 py-2 text-sm"
            />
            <button type="submit" className="md:col-span-2 bg-indigo-700 hover:bg-indigo-800 text-white font-bold py-2 rounded text-sm">
              Adicionar Produto
            </button>
          </form>

          <div className="pt-3 border-t text-xs text-slate-600 space-y-2">
            <p className="font-bold">Catálogo completo ({products.length}):</p>
            {products.map((p) => (
              <div key={p.id} className="flex items-center gap-3">
                {p.imageUrl ? (
                  <img src={p.imageUrl} alt={p.name} className="w-8 h-8 object-cover rounded border" />
                ) : (
                  <div className="w-8 h-8 rounded bg-slate-200 flex items-center justify-center text-[10px] text-slate-500">
                    Sem foto
                  </div>
                )}
                <span>
                  • <strong>{p.name}</strong> — Master: {p.category} ({p.unit}, {p.weightKg}kg, {p.minVehicle})
                  {!p.curated && (
                    <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">
                      Aguardando Curadoria
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
