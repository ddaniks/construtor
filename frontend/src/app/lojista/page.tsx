'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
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
  const router = useRouter();
  const [store, setStore] = useState<Store | null>(null);
  const [orders, setOrders] = useState<SubOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const loadMyStoreOrders = async () => {
    const token = localStorage.getItem('construtor_token');
    if (!token) {
      router.push('/login');
      return;
    }

    try {
      const res = await fetch(`${API_URL}/my-store/orders`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem('construtor_token');
        localStorage.removeItem('construtor_user');
        router.push('/login');
        return;
      }

      const data = await res.json();
      setStore(data.store);
      setOrders(data.orders || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMyStoreOrders();
  }, []);

  const updateStatus = async (subOrderId: string, status: string) => {
    const token = localStorage.getItem('construtor_token');
    await fetch(`${API_URL}/sub-orders/${subOrderId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    loadMyStoreOrders();
  };

  const handleLogout = () => {
    localStorage.removeItem('construtor_token');
    localStorage.removeItem('construtor_user');
    router.push('/login');
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-sm">Verificando acesso...</div>;
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="bg-slate-900 text-white px-6 py-4 shadow">
        <div className="max-w-5xl mx-auto flex flex-wrap justify-between items-center gap-3">
          <div>
            <h1 className="text-xl font-bold">{store?.name || 'Painel do Lojista'}</h1>
            <p className="text-xs text-slate-400">{store?.address}</p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="bg-slate-700 hover:bg-slate-600 text-white px-3 py-2 rounded text-xs font-medium"
            >
              Ver Vitrine
            </Link>
            <button
              onClick={handleLogout}
              className="bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded text-xs font-semibold"
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6 space-y-6">
        <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 flex justify-between items-center">
          <div>
            <h2 className="font-bold text-base">Pedidos do seu Depósito</h2>
            <p className="text-xs text-slate-500">Apenas pedidos enviados para a sua loja aparecem aqui.</p>
          </div>
          <button
            onClick={loadMyStoreOrders}
            className="text-xs bg-slate-200 hover:bg-slate-300 px-4 py-2 rounded font-semibold"
          >
            Atualizar Lista
          </button>
        </div>

        {orders.length === 0 ? (
          <div className="bg-white p-8 rounded-lg border text-center text-slate-500 text-sm">
            Nenhum pedido recebido para {store?.name} ainda.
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
