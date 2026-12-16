'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

const API_URL = 'http://localhost:3333';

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

  const loadAdminData = async () => {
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
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const toggleApproval = async (storeId: string, approved: boolean) => {
    const token = localStorage.getItem('construtor_token');
    await fetch(`${API_URL}/admin/stores/${storeId}/approve`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ approved }),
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
        <section className="bg-white p-5 rounded-lg border shadow-sm space-y-4">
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

        <section className="bg-white p-5 rounded-lg border shadow-sm space-y-4">
          <h2 className="font-bold text-base">Cadastrar Produto no Catálogo Mestre</h2>
          <form onSubmit={handleCreateProduct} className="grid grid-cols-1 md:grid-cols-6 gap-3">
            <input
              required
              placeholder="Nome do produto"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="md:col-span-2 border rounded px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Categoria"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="border rounded px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Unidade (ex: saco 50kg)"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="border rounded px-3 py-2 text-sm"
            />
            <select
              value={minVehicle}
              onChange={(e) => setMinVehicle(e.target.value as any)}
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
            <p className="font-bold">Itens cadastrados ({products.length}):</p>
            {products.map((p) => (
              <div key={p.id} className="flex items-center gap-3">
                {p.imageUrl ? (
                  <img src={p.imageUrl} alt={p.name} className="w-8 h-8 object-cover rounded border" />
                ) : (
                  <div className="w-8 h-8 rounded bg-slate-200 flex items-center justify-center text-[10px] text-slate-500">
                    Sem foto
                  </div>
                )}
                <span>• {p.name} — {p.category} ({p.unit}, {p.weightKg}kg, porte {p.minVehicle})</span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
