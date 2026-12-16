'use client';

import React, { useEffect, useState } from 'react';
import { ConstrutorLogo } from '@/components/ConstrutorLogo';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3333';

export default function PedidosLojistaPage() {
  const [subOrders, setSubOrders] = useState<any[]>([]);
  const [stores, setStores] = useState<any[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState('store-casa-obra-sp');

  // Regras de pagamento da loja (Pix + Maquininha)
  const [pixKey, setPixKey] = useState('');
  const [pixHolder, setPixHolder] = useState('');
  const [acceptsDebitDelivery, setAcceptsDebitDelivery] = useState(true);
  const [acceptsCreditDelivery, setAcceptsCreditDelivery] = useState(true);
  const [maxInstallments, setMaxInstallments] = useState(6);
  const [minInstallmentValue, setMinInstallmentValue] = useState(50);
  const [pixSavedMsg, setPixSavedMsg] = useState('');

  const loadStores = async () => {
    try {
      const res = await fetch(`${API_URL}/api/merchant/stores`);
      if (res.ok) {
        const list = await res.json();
        setStores(list);
        const current = list.find((s: any) => s.id === selectedStoreId) || list[0];
        if (current) {
          setSelectedStoreId(current.id);
          setPixKey(current.pixKey || '');
          setPixHolder(current.pixHolder || '');
          setAcceptsDebitDelivery(current.acceptsDebitDelivery ?? true);
          setAcceptsCreditDelivery(current.acceptsCreditDelivery ?? true);
          setMaxInstallments(current.maxInstallments ?? 6);
          setMinInstallmentValue(current.minInstallmentValue ?? 50);
        }
      }
    } catch (_) {}
  };

  const loadSubOrders = async (storeFilter?: string) => {
    try {
      const q = storeFilter ? `?storeId=${encodeURIComponent(storeFilter)}` : '';
      const res = await fetch(`${API_URL}/api/merchant/suborders${q}`);
      if (res.ok) setSubOrders(await res.json());
    } catch (_) {}
  };

  useEffect(() => {
    loadStores();
  }, []);

  useEffect(() => {
    loadSubOrders(selectedStoreId);
    const current = stores.find((s) => s.id === selectedStoreId);
    if (current) {
      setPixKey(current.pixKey || '');
      setPixHolder(current.pixHolder || '');
      setAcceptsDebitDelivery(current.acceptsDebitDelivery ?? true);
      setAcceptsCreditDelivery(current.acceptsCreditDelivery ?? true);
      setMaxInstallments(current.maxInstallments ?? 6);
      setMinInstallmentValue(current.minInstallmentValue ?? 50);
    }
  }, [selectedStoreId]);

  const handleSavePaymentRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStoreId) return;
    try {
      const res = await fetch(`${API_URL}/api/merchant/stores/${selectedStoreId}/pix`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pixKey,
          pixHolder,
          acceptsDebitDelivery,
          acceptsCreditDelivery,
          maxInstallments,
          minInstallmentValue,
        }),
      });
      if (res.ok) {
        setPixSavedMsg('✓ Regras de Pix e Maquininha salvas para este depósito!');
        setTimeout(() => setPixSavedMsg(''), 3500);
        loadStores();
      }
    } catch (_) {}
  };

  const handleConfirmPixReceived = async (subOrderId: string) => {
    try {
      const res = await fetch(`${API_URL}/api/merchant/suborders/${subOrderId}/confirm-pix`, {
        method: 'PATCH',
      });
      if (res.ok) loadSubOrders(selectedStoreId);
    } catch (_) {}
  };

  const handleAdvanceStatus = async (subOrderId: string, status: string) => {
    try {
      const res = await fetch(`${API_URL}/api/merchant/suborders/${subOrderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (res.ok) loadSubOrders(selectedStoreId);
    } catch (_) {}
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-gradient-to-r from-amber-600 via-orange-600 to-amber-600 text-white shadow-sm">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex items-center justify-between gap-4">
          <a href="/">
            <ConstrutorLogo onOrange />
          </a>
          <div className="flex items-center gap-2 text-xs font-bold">
            <a href="/lojista" className="bg-white/15 hover:bg-white/25 px-3 py-2 rounded-xl">
              📦 Catálogo & Estoque
            </a>
            <a href="/" className="bg-slate-950/90 hover:bg-slate-950 px-3.5 py-2 rounded-xl">
              ← Vitrine
            </a>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto w-full px-4 py-8 flex-1 space-y-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div>
            <h1 className="text-lg font-black text-slate-900">Regras de Recebimento (Pix + Maquininha na Entrega)</h1>
            <p className="text-xs text-slate-500">
              Configure sua chave Pix Copia e Cola e as condições da maquininha (débito, crédito e parcelamento).
            </p>
          </div>

          <form onSubmit={handleSavePaymentRules} className="space-y-4 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Depósito</label>
                <select
                  value={selectedStoreId}
                  onChange={(e) => setSelectedStoreId(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2 bg-white font-bold"
                >
                  {stores.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Chave Pix (CNPJ, E-mail ou Copia e Cola)</label>
                <input
                  type="text"
                  value={pixKey}
                  onChange={(e) => setPixKey(e.target.value)}
                  placeholder="Ex: 12.345.678/0001-10"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Titular / Favorecido Pix</label>
                <input
                  type="text"
                  value={pixHolder}
                  onChange={(e) => setPixHolder(e.target.value)}
                  placeholder="Ex: Casa & Obra Express Ltda"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200 items-end">
              <label className="flex items-center gap-2 font-bold text-slate-800 bg-white p-2.5 rounded-lg border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptsDebitDelivery}
                  onChange={(e) => setAcceptsDebitDelivery(e.target.checked)}
                />
                Aceita Débito na Entrega
              </label>

              <label className="flex items-center gap-2 font-bold text-slate-800 bg-white p-2.5 rounded-lg border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptsCreditDelivery}
                  onChange={(e) => setAcceptsCreditDelivery(e.target.checked)}
                />
                Aceita Crédito na Entrega
              </label>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Máx. Parcelas (Crédito)</label>
                <select
                  value={maxInstallments}
                  disabled={!acceptsCreditDelivery}
                  onChange={(e) => setMaxInstallments(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2 bg-white font-bold"
                >
                  {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                    <option key={n} value={n}>
                      Até {n}x
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Parcela Mínima (R$)</label>
                <input
                  type="number"
                  min={0}
                  step={5}
                  disabled={!acceptsCreditDelivery}
                  value={minInstallmentValue}
                  onChange={(e) => setMinInstallmentValue(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              {pixSavedMsg ? <span className="text-xs font-bold text-emerald-600">{pixSavedMsg}</span> : <span />}
              <button
                type="submit"
                className="bg-slate-950 hover:bg-slate-800 text-white font-extrabold px-5 py-2.5 rounded-lg"
              >
                💾 Salvar Regras de Pagamento
              </button>
            </div>
          </form>
        </div>

        <div className="space-y-4">
          <h2 className="text-base font-black text-slate-900">Pedidos Recebidos ({subOrders.length})</h2>
          {subOrders.length === 0 ? (
            <p className="bg-white p-6 rounded-2xl border border-slate-200 text-xs text-slate-500">
              Nenhum pedido recebido ainda para este depósito.
            </p>
          ) : (
            subOrders.map((sub) => {
              const total = Number(sub.subtotal) + Number(sub.freightCost);
              return (
                <div key={sub.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black bg-amber-500 text-slate-950 px-2.5 py-0.5 rounded">
                          {sub.store?.name}
                        </span>
                        <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-slate-100">
                          {sub.status}
                        </span>
                        {sub.paymentMethod === 'CARD_DELIVERY' && (
                          <span className="text-[11px] font-black bg-blue-100 text-blue-900 px-2.5 py-0.5 rounded-full">
                            💳 Maquininha: {sub.cardType === 'DEBIT' ? 'Débito' : `Crédito ${sub.installments}x`}
                          </span>
                        )}
                        {sub.customerPixNotified && sub.status === 'AWAITING_PAYMENT' && (
                          <span className="text-[11px] font-black bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                            🔔 Cliente avisou que pagou o Pix!
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        Cliente: <strong>{sub.order?.customerName || 'Cliente'}</strong> ({sub.order?.customerPhone}) •{' '}
                        Entrega: {sub.order?.deliveryAddress}
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="text-lg font-black text-slate-900">
                        R$ {total.toFixed(2).replace('.', ',')}
                      </span>
                      <p className="text-[11px] text-slate-500">
                        Pagamento: {sub.paymentMethod} • Veículo: {sub.vehicleCategory}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-700 space-y-1">
                    {sub.items?.map((it: any) => (
                      <div key={it.id} className="flex justify-between">
                        <span>
                          {it.quantity}x <strong>{it.productName}</strong>
                        </span>
                        <span>R$ {(Number(it.unitPrice) * it.quantity).toFixed(2).replace('.', ',')}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 text-xs">
                    {sub.status === 'AWAITING_PAYMENT' && (
                      <button
                        type="button"
                        onClick={() => handleConfirmPixReceived(sub.id)}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white font-black px-4 py-2 rounded-xl"
                      >
                        ✓ Confirmar Pix Recebido (Baixar Estoque)
                      </button>
                    )}

                    {(sub.status === 'PENDING' || sub.status === 'CONFIRMED') && (
                      <button
                        type="button"
                        onClick={() => handleAdvanceStatus(sub.id, 'OUT_FOR_DELIVERY')}
                        className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-4 py-2 rounded-xl"
                      >
                        🚚 Despachar / Saiu para Entrega
                      </button>
                    )}

                    {sub.status === 'OUT_FOR_DELIVERY' && (
                      <button
                        type="button"
                        onClick={() => handleAdvanceStatus(sub.id, 'DELIVERED')}
                        className="bg-slate-900 hover:bg-slate-800 text-white font-black px-4 py-2 rounded-xl"
                      >
                        ✓ Marcar como Entregue
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </main>
    </div>
  );
}
