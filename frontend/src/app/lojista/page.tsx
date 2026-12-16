'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

const API_URL = 'http://localhost:3333';

interface Store {
  id: string;
  name: string;
  address: string;
}

interface SubOrder {
  id: string;
  vehicleCategory: string;
  fulfillmentType: string;
  paymentMethod: string;
  freightCost: number;
  subtotal: number;
  status: 'PENDING' | 'CONFIRMED' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELED';
  createdAt: string;
  items: {
    id: string;
    productName: string;
    unitPrice: number;
    quantity: number;
  }[];
  order: {
    deliveryAddress: string;
    deliveryCep: string;
    customer: {
      name: string;
      phone: string;
      email: string;
    };
  };
}

const PAYMENT_LABELS: Record<string, string> = {
  PIX_DELIVERY: 'Pix na Entrega',
  CARD_DELIVERY: 'Cartão na Maquininha',
  CASH: 'Dinheiro',
  STORE_PICKUP: 'Pagamento na Retirada',
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendente',
  CONFIRMED: 'Confirmado',
  OUT_FOR_DELIVERY: 'Saiu para Entrega',
  DELIVERED: 'Entregue',
  CANCELED: 'Cancelado',
};

export default function LojistaPage() {
  const [stores, setStores] = useState<Store[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [orders, setOrders] = useState<SubOrder[]>([]);

  useEffect(() => {
    fetch(`${API_URL}/stores`)
      .then((res) => res.json())
      .then((data: Store[]) => {
        setStores(data);
        if (data.length > 0) setSelectedStoreId(data[0].id);
      })
      .catch(console.error);
  }, []);

  const loadOrders = (storeId: string) => {
    if (!storeId) return;
    fetch(`${API_URL}/stores/${storeId}/orders`)
      .then((res) => res.json())
      .then(setOrders)
      .catch(console.error);
  };

  useEffect(() => {
    loadOrders(selectedStoreId);
  }, [selectedStoreId]);

  const updateStatus = async (subOrderId: string, status: string) => {
    await fetch(`${API_URL}/sub-orders/${subOrderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    loadOrders(selectedStoreId);
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="bg-slate-900 text-white px-6 py-4 shadow">
        <div className="max-w-5xl mx-auto flex justify-between items-center">
          <div>
            <h1 className="text-xl font-bold">Painel do Lojista — Construtor</h1>
            <p className="text-xs text-slate-400">Fichas de pedidos e controle de entregas</p>
          </div>
          <Link
            href="/"
            className="bg-amber-600 hover:bg-amber-700 text-white font-semibold px-4 py-2 rounded text-sm"
          >
            ← Voltar para Loja
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6 space-y-6">
        <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase">
              Depósito Selecionado
            </label>
            <select
              value={selectedStoreId}
              onChange={(e) => setSelectedStoreId(e.target.value)}
              className="mt-1 border border-slate-300 rounded px-3 py-2 text-sm font-medium bg-white"
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <button
            onClick={() => loadOrders(selectedStoreId)}
            className="text-sm bg-slate-200 hover:bg-slate-300 px-4 py-2 rounded font-medium"
          >
            Atualizar Pedidos
          </button>
        </div>

        {orders.length === 0 ? (
          <div className="bg-white p-8 rounded-lg border text-center text-slate-500 text-sm">
            Nenhum pedido recebido para este depósito ainda. Faça um pedido na vitrine para testar!
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <div
                key={order.id}
                className="bg-white p-5 rounded-lg shadow-sm border border-slate-200 space-y-4"
              >
                <div className="flex flex-wrap justify-between items-start gap-2 border-b pb-3">
                  <div>
                    <span className="text-xs font-mono text-slate-400">
                      Pedido #{order.id.slice(0, 8)}
                    </span>
                    <h2 className="font-bold text-base">
                      Cliente: {order.order.customer.name} ({order.order.customer.phone})
                    </h2>
                    <p className="text-xs text-slate-600">
                      Entrega: {order.order.deliveryAddress} — CEP {order.order.deliveryCep}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                      {STATUS_LABELS[order.status]}
                    </span>
                    <p className="text-xs text-slate-500 mt-1">
                      Pagamento: <strong>{PAYMENT_LABELS[order.paymentMethod]}</strong>
                    </p>
                  </div>
                </div>

                <div className="text-sm space-y-1">
                  <p className="text-xs font-semibold uppercase text-slate-500">Lista de Separação</p>
                  {order.items.map((item) => (
                    <div key={item.id} className="flex justify-between text-slate-700">
                      <span>
                        {item.quantity}x {item.productName}
                      </span>
                      <span>R$ {(item.unitPrice * item.quantity).toFixed(2)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-xs text-slate-500 pt-2 border-t">
                    <span>
                      Modalidade: {order.fulfillmentType === 'PICKUP' ? 'Retirada na Loja' : `Entrega (${order.vehicleCategory})`}
                    </span>
                    <span>Frete: R$ {order.freightCost.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-base pt-1">
                    <span>Total a cobrar do cliente:</span>
                    <span className="text-emerald-700">
                      R$ {(order.subtotal + order.freightCost).toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t">
                  <button
                    onClick={() => updateStatus(order.id, 'CONFIRMED')}
                    className="px-3 py-1.5 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700"
                  >
                    Confirmar Pedido
                  </button>
                  <button
                    onClick={() => updateStatus(order.id, 'OUT_FOR_DELIVERY')}
                    className="px-3 py-1.5 text-xs font-medium rounded bg-amber-600 text-white hover:bg-amber-700"
                  >
                    Saiu para Entrega
                  </button>
                  <button
                    onClick={() => updateStatus(order.id, 'DELIVERED')}
                    className="px-3 py-1.5 text-xs font-medium rounded bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    Confirmar Entrega Concluída
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
