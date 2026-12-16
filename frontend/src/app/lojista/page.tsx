'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

const API_URL = 'http://localhost:3333';

interface Product {
  id: string;
  name: string;
  category: string;
  unit: string;
  minVehicle: string;
}

interface StoreItem {
  id: string;
  productId: string;
  price: number;
  stock: number;
  product: Product;
}

interface Store {
  id: string;
  name: string;
  address: string;
  approved: boolean;
  deliveryRadiusKm: number;
  motoBaseFreight: number;
  motoFreightPerKm: number;
  utilBaseFreight: number;
  utilFreightPerKm: number;
  truckBaseFreight: number;
  truckFreightPerKm: number;
  allowPickup: boolean;
  items: StoreItem[];
}

interface SubOrder {
  id: string;
  vehicleCategory: string;
  fulfillmentType: string;
  paymentMethod: string;
  freightCost: number;
  subtotal: number;
  status: 'PENDING' | 'CONFIRMED' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELED';
  items: { id: string; productName: string; unitPrice: number; quantity: number }[];
  order: {
    deliveryAddress: string;
    deliveryCep: string;
    customer: { name: string; phone: string; email: string; document?: string | null; stateRegistration?: string | null };
  };
}

const PAYMENT_LABELS: Record<string, string> = {
  PIX_DELIVERY: 'Pix na Entrega',
  CARD_DELIVERY: 'Cartão na Maquininha',
  CASH: 'Dinheiro',
  STORE_PICKUP: 'Pagamento na Retirada',
};

const STATUS_BADGE_CLASSES: Record<string, string> = {
  PENDING: 'bg-slate-200 text-slate-800',
  CONFIRMED: 'bg-blue-600 text-white',
  OUT_FOR_DELIVERY: 'bg-amber-600 text-white',
  DELIVERED: 'bg-emerald-600 text-white',
  CANCELED: 'bg-red-600 text-white',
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
  const [tab, setTab] = useState<'orders' | 'catalog' | 'logistics'>('orders');
  const [store, setStore] = useState<Store | null>(null);
  const [orders, setOrders] = useState<SubOrder[]>([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [masterProducts, setMasterProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  // Form novo item
  const [selectedProductId, setSelectedProductId] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newStock, setNewStock] = useState('');

  // Form logística
  const [logisticsForm, setLogisticsForm] = useState({
    deliveryRadiusKm: 10,
    motoBaseFreight: 8,
    motoFreightPerKm: 1.5,
    utilBaseFreight: 25,
    utilFreightPerKm: 3,
    truckBaseFreight: 60,
    truckFreightPerKm: 5,
    allowPickup: true,
  });

  const loadData = async () => {
    const token = localStorage.getItem('construtor_token');
    if (!token) {
      router.push('/login');
      return;
    }

    try {
      const [storeRes, productsRes] = await Promise.all([
        fetch(`${API_URL}/my-store/orders`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API_URL}/products`),
      ]);

      if (storeRes.status === 401 || storeRes.status === 403) {
        localStorage.removeItem('construtor_token');
        router.push('/login');
        return;
      }

      const storeData = await storeRes.json();
      const prods: Product[] = await productsRes.json();

      setStore(storeData.store);
      setOrders(storeData.orders || []);
      setMasterProducts(prods);
      if (prods.length > 0 && !selectedProductId) setSelectedProductId(prods[0].id);

      if (storeData.store) {
        setLogisticsForm({
          deliveryRadiusKm: storeData.store.deliveryRadiusKm,
          motoBaseFreight: storeData.store.motoBaseFreight ?? 8,
          motoFreightPerKm: storeData.store.motoFreightPerKm ?? 1.5,
          utilBaseFreight: storeData.store.utilBaseFreight ?? 25,
          utilFreightPerKm: storeData.store.utilFreightPerKm ?? 3,
          truckBaseFreight: storeData.store.truckBaseFreight ?? 60,
          truckFreightPerKm: storeData.store.truckFreightPerKm ?? 5,
          allowPickup: storeData.store.allowPickup,
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const updateStatus = async (subOrderId: string, status: string) => {
    const token = localStorage.getItem('construtor_token');
    await fetch(`${API_URL}/sub-orders/${subOrderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status }),
    });
    loadData();
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('construtor_token');
    await fetch(`${API_URL}/my-store/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        productId: selectedProductId,
        price: Number(newPrice),
        stock: Number(newStock),
      }),
    });
    setNewPrice('');
    setNewStock('');
    loadData();
  };

  const handleSaveLogistics = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('construtor_token');
    await fetch(`${API_URL}/my-store/logistics`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(logisticsForm),
    });
    alert('Tarifas de frete atualizadas com sucesso!');
    loadData();
  };

  const handleLogout = () => {
    localStorage.removeItem('construtor_token');
    localStorage.removeItem('construtor_user');
    router.push('/login');
  };

  const filteredOrders = orders.filter((order) => {
    const matchesStatus = statusFilter === 'ALL' || order.status === statusFilter;
    if (!matchesStatus) return false;

    const term = orderSearch.trim().toLowerCase();
    if (!term) return true;

    const shortId = order.id.slice(0, 8).toLowerCase();
    const fullId = order.id.toLowerCase();
    const customerName = order.order.customer.name.toLowerCase();
    const customerPhone = order.order.customer.phone.toLowerCase();
    const customerDoc = (order.order.customer.document || '').toLowerCase();
    const customerEmail = order.order.customer.email.toLowerCase();
    const address = order.order.deliveryAddress.toLowerCase();
    const cep = order.order.deliveryCep.toLowerCase();
    const products = order.items.map((i) => i.productName.toLowerCase()).join(' ');

    return (
      shortId.includes(term) ||
      fullId.includes(term) ||
      customerName.includes(term) ||
      customerPhone.includes(term) ||
      customerDoc.includes(term) ||
      customerEmail.includes(term) ||
      address.includes(term) ||
      cep.includes(term) ||
      products.includes(term)
    );
  });

  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm">Carregando painel...</div>;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="bg-slate-900 text-white px-6 py-4 shadow">
        <div className="max-w-5xl mx-auto flex flex-wrap justify-between items-center gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold">{store?.name}</h1>
              {!store?.approved && (
                <span className="text-xs bg-amber-500 text-slate-900 font-bold px-2 py-0.5 rounded">
                  Aguardando Aprovação
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">{store?.address}</p>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/" className="bg-slate-700 hover:bg-slate-600 text-white px-3 py-2 rounded text-xs font-medium">
              Ver Vitrine
            </Link>
            <button onClick={handleLogout} className="bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded text-xs font-semibold">
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6 space-y-6">
        {/* Navegação por Abas */}
        <div className="flex gap-2 border-b border-slate-300 pb-2">
          <button
            onClick={() => setTab('orders')}
            className={`px-4 py-2 rounded text-xs font-bold ${tab === 'orders' ? 'bg-amber-600 text-white' : 'bg-white text-slate-700'}`}
          >
            Pedidos Recebidos ({orders.length})
          </button>
          <button
            onClick={() => setTab('catalog')}
            className={`px-4 py-2 rounded text-xs font-bold ${tab === 'catalog' ? 'bg-amber-600 text-white' : 'bg-white text-slate-700'}`}
          >
            Meu Estoque e Preços ({store?.items.length || 0})
          </button>
          <button
            onClick={() => setTab('logistics')}
            className={`px-4 py-2 rounded text-xs font-bold ${tab === 'logistics' ? 'bg-amber-600 text-white' : 'bg-white text-slate-700'}`}
          >
            Frete e Raio de Entrega
          </button>
        </div>

        {/* ABA 1: PEDIDOS */}
        {tab === 'orders' && (
          <div className="space-y-4">
            {orders.length === 0 ? (
              <div className="bg-white p-8 rounded-lg border text-center text-slate-500 text-sm">
                Nenhum pedido recebido para {store?.name} ainda.
              </div>
            ) : (
              orders.map((order) => (
                <div key={order.id} className="bg-white p-5 rounded-lg shadow-sm border border-slate-200 space-y-4">
                  <div className="flex flex-wrap justify-between items-start gap-2 border-b pb-3">
                    <div>
                      <span className="inline-block mb-1.5 px-3 py-1 rounded-md bg-[#F5F5DC] border border-amber-300 text-base font-extrabold font-mono text-stone-900 shadow-xs">Pedido #{order.id.slice(0, 8)}</span>
                      <h2 className="font-bold text-base">
                        Cliente: {order.order.customer.name} ({order.order.customer.phone})
                      </h2>
                      {order.order.customer.document && (
                        <p className="text-xs font-medium text-slate-700">
                          CPF/CNPJ: <span className="font-mono">{order.order.customer.document}</span>
                          {order.order.customer.stateRegistration ? ` • IE: ${order.order.customer.stateRegistration}` : ''}
                        </p>
                      )}
                      <p className="text-xs text-slate-600">
                        Entrega: {order.order.deliveryAddress} — CEP {order.order.deliveryCep}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className={`inline-block px-3.5 py-1.5 rounded-full text-xs font-bold shadow-xs ${STATUS_BADGE_CLASSES[order.status] || 'bg-slate-200 text-slate-800'}`}>
                        {STATUS_LABELS[order.status]}
                      </span>
                      <p className="text-xs text-slate-500 mt-1">
                        Pagamento: <strong>{PAYMENT_LABELS[order.paymentMethod]}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="text-sm space-y-1">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex justify-between text-slate-700">
                        <span>{item.quantity}x {item.productName}</span>
                        <span>R$ {(item.unitPrice * item.quantity).toFixed(2)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between text-xs text-slate-500 pt-2 border-t">
                      <span>Modalidade: {order.fulfillmentType === 'PICKUP' ? 'Retirada' : `Entrega (${order.vehicleCategory})`}</span>
                      <span>Frete: R$ {order.freightCost.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-base pt-1">
                      <span>Total a cobrar:</span>
                      <span className="text-emerald-700">R$ {(order.subtotal + order.freightCost).toFixed(2)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t">
                    <button onClick={() => updateStatus(order.id, 'CONFIRMED')} className="px-3 py-1.5 text-xs font-medium rounded bg-blue-600 text-white">
                      Confirmar
                    </button>
                    <button onClick={() => updateStatus(order.id, 'OUT_FOR_DELIVERY')} className="px-3 py-1.5 text-xs font-medium rounded bg-amber-600 text-white">
                      Saiu para Entrega
                    </button>
                    <button onClick={() => updateStatus(order.id, 'DELIVERED')} className="px-3 py-1.5 text-xs font-medium rounded bg-emerald-600 text-white">
                      Confirmar Entrega
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ABA 2: ESTOQUE E PREÇOS */}
        {tab === 'catalog' && (
          <div className="space-y-6">
            <form onSubmit={handleSaveItem} className="bg-white p-5 rounded-lg border shadow-sm space-y-3">
              <h3 className="font-bold text-sm">Adicionar ou Atualizar Produto do Catálogo Mestre</h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="md:col-span-2 border rounded px-3 py-2 text-sm bg-white"
                >
                  {masterProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.unit}) — Porte {p.minVehicle}
                    </option>
                  ))}
                </select>
                <input
                  required
                  type="number"
                  step="0.01"
                  placeholder="Preço (R$)"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="border rounded px-3 py-2 text-sm"
                />
                <input
                  required
                  type="number"
                  placeholder="Estoque (qtd)"
                  value={newStock}
                  onChange={(e) => setNewStock(e.target.value)}
                  className="border rounded px-3 py-2 text-sm"
                />
              </div>
              <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded text-xs">
                Salvar Preço e Estoque
              </button>
            </form>

            <div className="bg-white rounded-lg border shadow-sm overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-3">Produto</th>
                    <th className="p-3">Porte</th>
                    <th className="p-3">Preço</th>
                    <th className="p-3">Estoque</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {store?.items.map((item) => (
                    <tr key={item.id}>
                      <td className="p-3 font-medium">{item.product.name}</td>
                      <td className="p-3 text-xs">{item.product.minVehicle}</td>
                      <td className="p-3 font-bold text-emerald-700">R$ {item.price.toFixed(2)}</td>
                      <td className="p-3">{item.stock} unid.</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ABA 3: LOGÍSTICA E TARIFAS */}
        {tab === 'logistics' && (
          <form onSubmit={handleSaveLogistics} className="bg-white p-6 rounded-lg border shadow-sm space-y-4">
            <h3 className="font-bold text-base">Configuração de Raio e Tarifas por Veículo</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600">Raio Máximo de Entrega (km)</label>
                <input
                  type="number"
                  step="0.5"
                  value={logisticsForm.deliveryRadiusKm}
                  onChange={(e) => setLogisticsForm({ ...logisticsForm, deliveryRadiusKm: Number(e.target.value) })}
                  className="mt-1 w-full border rounded px-3 py-2"
                />
              </div>
              <div className="flex items-center gap-2 pt-5">
                <input
                  type="checkbox"
                  checked={logisticsForm.allowPickup}
                  onChange={(e) => setLogisticsForm({ ...logisticsForm, allowPickup: e.target.checked })}
                />
                <label className="text-xs font-semibold">Permitir retirada gratuita na loja</label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Moto — Taxa Base (R$)</label>
                <input
                  type="number"
                  step="0.5"
                  value={logisticsForm.motoBaseFreight}
                  onChange={(e) => setLogisticsForm({ ...logisticsForm, motoBaseFreight: Number(e.target.value) })}
                  className="mt-1 w-full border rounded px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">Moto — Valor por km (R$)</label>
                <input
                  type="number"
                  step="0.1"
                  value={logisticsForm.motoFreightPerKm}
                  onChange={(e) => setLogisticsForm({ ...logisticsForm, motoFreightPerKm: Number(e.target.value) })}
                  className="mt-1 w-full border rounded px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Utilitário — Taxa Base (R$)</label>
                <input
                  type="number"
                  step="0.5"
                  value={logisticsForm.utilBaseFreight}
                  onChange={(e) => setLogisticsForm({ ...logisticsForm, utilBaseFreight: Number(e.target.value) })}
                  className="mt-1 w-full border rounded px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">Utilitário — Valor por km (R$)</label>
                <input
                  type="number"
                  step="0.1"
                  value={logisticsForm.utilFreightPerKm}
                  onChange={(e) => setLogisticsForm({ ...logisticsForm, utilFreightPerKm: Number(e.target.value) })}
                  className="mt-1 w-full border rounded px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Caminhão — Taxa Base (R$)</label>
                <input
                  type="number"
                  step="0.5"
                  value={logisticsForm.truckBaseFreight}
                  onChange={(e) => setLogisticsForm({ ...logisticsForm, truckBaseFreight: Number(e.target.value) })}
                  className="mt-1 w-full border rounded px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">Caminhão — Valor por km (R$)</label>
                <input
                  type="number"
                  step="0.1"
                  value={logisticsForm.truckFreightPerKm}
                  onChange={(e) => setLogisticsForm({ ...logisticsForm, truckFreightPerKm: Number(e.target.value) })}
                  className="mt-1 w-full border rounded px-3 py-2"
                />
              </div>
            </div>
            <button type="submit" className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-5 py-2 rounded text-sm">
              Salvar Configurações de Frete
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
