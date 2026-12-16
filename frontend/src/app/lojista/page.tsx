'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3333';

interface Product {
  id: string;
  name: string;
  category: string;
  unit: string;
  minVehicle: string;
  imageUrl?: string | null;
}

interface StoreItem {
  id: string;
  productId: string;
  price: number;
  stock: number;
  customImageUrl?: string | null;
  internalCode?: string | null;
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
  motoMaxWeightKg: number;
  utilMaxWeightKg: number;
  truckMaxWeightKg: number;
  allowPickup: boolean;
  enableFreeShipping: boolean;
  freeShippingMinOrder: number;
  freeShippingMaxDistanceKm: number;
  freeShippingMaxWeightKg: number;
  enableScheduledDelivery: boolean;
  scheduledDiscountPercent: number;
  items: StoreItem[];
}

interface SubOrder {
  id: string;
  vehicleCategory: string;
  vehicleTrips?: number;
  fulfillmentType: string;
  deliveryMode?: string;
  paymentMethod: string;
  freightCost: number;
  subtotal: number;
  invoiceUrl?: string | null;
  status: 'PENDING' | 'CONFIRMED' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELED';
  items: { id: string; productName: string; unitPrice: number; quantity: number }[];
  order: {
    deliveryAddress: string;
    deliveryCep: string;
    customer: {
      name: string;
      phone: string;
      email: string;
      document?: string | null;
      stateRegistration?: string | null;
    };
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
  const [dragOverOrderId, setDragOverOrderId] = useState<string | null>(null);
  const [uploadingOrderId, setUploadingOrderId] = useState<string | null>(null);
  const [orderToCancel, setOrderToCancel] = useState<SubOrder | null>(null);
  const [masterProducts, setMasterProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedProductId, setSelectedProductId] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newStock, setNewStock] = useState('');
  const [toastCard, setToastCard] = useState<{
    type: 'success' | 'error';
    title: string;
    message: string;
    secondsLeft: number;
  } | null>(null);
  const [newInternalCode, setNewInternalCode] = useState('');
  const [customInternalCode, setCustomInternalCode] = useState('');
  const [storeStockSearch, setStoreStockSearch] = useState('');
  const [masterSearchFilter, setMasterSearchFilter] = useState('');
  const [itemCustomImageUrl, setItemCustomImageUrl] = useState<string | null>(null);
  const [uploadingItemImage, setUploadingItemImage] = useState(false);
  const [showNewProductForm, setShowNewProductForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState('Básicos');
  const [customUnit, setCustomUnit] = useState('unidade');
  const [customWeight, setCustomWeight] = useState('1');
  const [customVehicle, setCustomVehicle] = useState<'MOTO' | 'UTILITY' | 'TRUCK'>('MOTO');
  const [customPrice, setCustomPrice] = useState('');
  const [customStock, setCustomStock] = useState('');
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [uploadingProductImage, setUploadingProductImage] = useState(false);

  const [logisticsForm, setLogisticsForm] = useState({
    deliveryRadiusKm: 10,
    motoBaseFreight: 8,
    motoFreightPerKm: 1.5,
    utilBaseFreight: 25,
    utilFreightPerKm: 3,
    truckBaseFreight: 60,
    truckFreightPerKm: 5,
    motoMaxWeightKg: 30,
    utilMaxWeightKg: 600,
    truckMaxWeightKg: 5000,
    allowPickup: true,
    enableFreeShipping: false,
    freeShippingMinOrder: 400,
    freeShippingMaxDistanceKm: 5,
    freeShippingMaxWeightKg: 600,
    enableScheduledDelivery: false,
    scheduledDiscountPercent: 30,
  });

  useEffect(() => {
    if (!toastCard) return;
    if (toastCard.secondsLeft <= 0) { const t = setTimeout(() => setToastCard(null), 0); return () => clearTimeout(t); }
    const timer = setTimeout(() => {
      setToastCard((prev) => (prev ? { ...prev, secondsLeft: prev.secondsLeft - 1 } : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [toastCard]);

  const showToast = (type: 'success' | 'error', title: string, message: string) => {
    setToastCard({ type, title, message, secondsLeft: 5 });
  };

  const loadData = useCallback(async () => {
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
      setSelectedProductId((prev) => (prev || (prods.length > 0 ? prods[0].id : '')));

      if (storeData.store) {
        setLogisticsForm({
          deliveryRadiusKm: storeData.store.deliveryRadiusKm,
          motoBaseFreight: storeData.store.motoBaseFreight ?? 8,
          motoFreightPerKm: storeData.store.motoFreightPerKm ?? 1.5,
          utilBaseFreight: storeData.store.utilBaseFreight ?? 25,
          utilFreightPerKm: storeData.store.utilFreightPerKm ?? 3,
          truckBaseFreight: storeData.store.truckBaseFreight ?? 60,
          truckFreightPerKm: storeData.store.truckFreightPerKm ?? 5,
          motoMaxWeightKg: storeData.store.motoMaxWeightKg ?? 30,
          utilMaxWeightKg: storeData.store.utilMaxWeightKg ?? 600,
          truckMaxWeightKg: storeData.store.truckMaxWeightKg ?? 5000,
          allowPickup: storeData.store.allowPickup,
          enableFreeShipping: storeData.store.enableFreeShipping ?? false,
          freeShippingMinOrder: storeData.store.freeShippingMinOrder ?? 400,
          freeShippingMaxDistanceKm: storeData.store.freeShippingMaxDistanceKm ?? 5,
          freeShippingMaxWeightKg: storeData.store.freeShippingMaxWeightKg ?? 600,
          enableScheduledDelivery: storeData.store.enableScheduledDelivery ?? false,
          scheduledDiscountPercent: storeData.store.scheduledDiscountPercent ?? 30,
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (active) await loadData();
    })();
    return () => {
      active = false;
    };
  }, [loadData]);

  const updateStatus = async (subOrderId: string, status: string) => {
    const token = localStorage.getItem('construtor_token');
    await fetch(`${API_URL}/sub-orders/${subOrderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status }),
    });
    loadData();
  };

  const handleInvoiceUpload = async (subOrderId: string, file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      showToast('success', 'Estoque Atualizado', 'Por favor, envie apenas o arquivo PDF da Nota Fiscal.');
      return;
    }

    const token = localStorage.getItem('construtor_token');
    const formData = new FormData();
    formData.append('file', file);

    setUploadingOrderId(subOrderId);
    try {
      const res = await fetch(`${API_URL}/sub-orders/${subOrderId}/invoice`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const data = await res.json();
      if (res.ok) {
        showToast('success', 'Estoque Atualizado', 
          data.emailSent
            ? `Nota Fiscal anexada e enviada por e-mail para ${data.customerEmail}!`
            : `Nota Fiscal anexada com sucesso! (Para disparo automático real de e-mail para ${data.customerEmail}, configure o SMTP no .env).`
        );
        loadData();
      } else {
        showToast('error', 'Atenção', data.error || 'Erro ao anexar nota fiscal.');
      }
    } catch {
      showToast('error', 'Atenção', 'Erro de conexão ao enviar a nota.');
    } finally {
      setUploadingOrderId(null);
    }
  };

  const handleProductImageUpload = async (file: File) => {
    const token = localStorage.getItem('construtor_token');
    const formData = new FormData();
    formData.append('file', file);
    setUploadingProductImage(true);
    try {
      const res = await fetch(`${API_URL}/uploads/product-image`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.imageUrl) {
        setCustomImageUrl(data.imageUrl);
      } else {
        showToast('error', 'Atenção', data.error || 'Erro ao enviar imagem.');
      }
    } catch {
      showToast('error', 'Atenção', 'Erro de conexão ao enviar imagem.');
    } finally {
      setUploadingProductImage(false);
    }
  };

  const handleCreateCustomProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('construtor_token');
    const res = await fetch(`${API_URL}/my-store/new-product`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: customName,
        category: customCategory,
        unit: customUnit,
        weightKg: Number(customWeight),
        minVehicle: customVehicle,
        price: Number(customPrice),
        stock: Number(customStock),
        imageUrl: customImageUrl.trim() || null,
        internalCode: customInternalCode,
      }),
    });
    if (res.ok) {
      setCustomName('');
      setCustomInternalCode('');
      setCustomPrice('');
      setCustomStock('');
      setCustomImageUrl('');
      setShowNewProductForm(false);
      await loadData();
    }
  };

    const handleMasterItemImageUpload = async (file: File) => {
    const token = localStorage.getItem('construtor_token');
    const formData = new FormData();
    formData.append('file', file);
    setUploadingItemImage(true);
    try {
      const res = await fetch(`${API_URL}/uploads/product-image`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.imageUrl) {
        setItemCustomImageUrl(data.imageUrl);
      } else {
        showToast('error', 'Atenção', data.error || 'Erro ao enviar imagem.');
      }
    } finally {
      setUploadingItemImage(false);
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId) {
      showToast('error', 'Atenção', 'Selecione um produto antes de salvar.');
      return;
    }
    const token = localStorage.getItem('construtor_token');
    try {
      const res = await fetch(`${API_URL}/my-store/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          productId: selectedProductId,
          price: Number(newPrice),
          stock: Number(newStock),
          customImageUrl: itemCustomImageUrl,
          internalCode: newInternalCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', 'Atenção', data.error || 'Erro ao salvar item no estoque.');
        return;
      }
      setNewPrice('');
      setNewStock('');
      setNewInternalCode('');
      setItemCustomImageUrl(null);
      setMasterSearchFilter('');
      await loadData();
      showToast('success', 'Estoque Atualizado', 'Preço e estoque salvos com sucesso!');
    } catch {
      showToast('error', 'Atenção', 'Erro de conexão com o servidor. Verifique se o backend está rodando.');
    }
  };

  const handleSaveLogistics = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('construtor_token');
    await fetch(`${API_URL}/my-store/logistics`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(logisticsForm),
    });
    showToast('success', 'Estoque Atualizado', 'Tarifas de frete atualizadas com sucesso!');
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

  const masterSuggestions = customName.trim().length >= 2
    ? masterProducts.filter((p) => {
        const terms = customName.trim().toLowerCase().split(/\s+/);
        const target = `${p.name} ${p.category}`.toLowerCase();
        return terms.some((t) => t.length >= 2 && target.includes(t));
      }).slice(0, 4)
    : [];

  const filteredMasterOptions = masterProducts.filter((p) => {
    const term = masterSearchFilter.trim().toLowerCase();
    if (!term) return true;
    return p.name.toLowerCase().includes(term) || p.category.toLowerCase().includes(term);
  });

  const selectedMasterProduct = masterProducts.find((p) => p.id === selectedProductId);

  const filteredStoreItems = (store?.items || []).filter((item) => {
    const term = storeStockSearch.trim().toLowerCase();
    if (!term) return true;
    const codeMatch = (item.internalCode || '').toLowerCase().includes(term);
    const nameMatch = item.product.name.toLowerCase().includes(term);
    return codeMatch || nameMatch;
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

        {/* ABA 1: PEDIDOS (Lista limpa separada apenas por uma linha entre cada pedido) */}
        {tab === 'orders' && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-lg border border-slate-200 flex flex-col md:flex-row gap-3">
              <div className="flex-1">
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Buscar por nº do pedido, CPF/CNPJ, nome, telefone, CEP ou produto..."
                  className="w-full border border-slate-300 rounded-md px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="border border-slate-300 rounded-md px-3 py-2 text-sm bg-white font-medium"
              >
                <option value="ALL">Todos os status ({orders.length})</option>
                <option value="PENDING">Pendentes</option>
                <option value="CONFIRMED">Confirmados</option>
                <option value="OUT_FOR_DELIVERY">Saiu para Entrega</option>
                <option value="DELIVERED">Entregues</option>
                <option value="CANCELED">Cancelados</option>
              </select>
              {orderSearch && (
                <button
                  type="button"
                  onClick={() => setOrderSearch('')}
                  className="px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md"
                >
                  Limpar
                </button>
              )}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="bg-white p-8 rounded-lg border text-center text-slate-500 text-sm">
                {orders.length === 0
                  ? `Nenhum pedido recebido para ${store?.name} ainda.`
                  : 'Nenhum pedido encontrado com esse filtro de busca.'}
              </div>
            ) : (
              <div className="bg-white rounded-lg border border-slate-200 divide-y divide-slate-200">
                {filteredOrders.map((order) => (
                  <div key={order.id} className="p-5 space-y-3 hover:bg-slate-50/60 transition-colors">
                    <div className="flex flex-wrap justify-between items-start gap-2">
                      <div>
                        <span className="inline-block mb-1.5 px-3 py-1 rounded-md bg-[#F5F5DC] border border-amber-300 text-base font-extrabold font-mono text-stone-900">
                          Pedido #{order.id.slice(0, 8)}
                        </span>
                        <h2 className="font-bold text-base">
                          {order.order.customer.name}{' '}
                          <span className="font-normal text-slate-600">({order.order.customer.phone})</span>
                        </h2>
                        <p className="text-xs text-slate-600">
                          {order.order.customer.document && (
                            <>
                              CPF/CNPJ: <span className="font-mono font-semibold">{order.order.customer.document}</span>
                              {order.order.customer.stateRegistration
                                ? ` • IE: ${order.order.customer.stateRegistration}`
                                : ''}{' '}
                              •{' '}
                            </>
                          )}
                          E-mail: {order.order.customer.email}
                        </p>
                        <p className="text-xs text-slate-500">
                          Entrega: {order.order.deliveryAddress} — CEP {order.order.deliveryCep}
                        </p>
                      </div>

                      <div className="text-right">
                        <span
                          className={`inline-block px-3.5 py-1.5 rounded-full text-xs font-bold ${
                            STATUS_BADGE_CLASSES[order.status] || 'bg-slate-200 text-slate-800'
                          }`}
                        >
                          {STATUS_LABELS[order.status]}
                        </span>
                        <p className="text-xs text-slate-500 mt-1">
                          Pagamento: <strong>{PAYMENT_LABELS[order.paymentMethod]}</strong>
                        </p>
                      </div>
                    </div>

                    {/* Itens e Totais */}
                    <div className="text-sm space-y-1 bg-slate-50 p-3 rounded border border-slate-100">
                      {order.items.map((item) => (
                        <div key={item.id} className="flex justify-between text-slate-700 text-xs">
                          <span>
                            {item.quantity}x {item.productName}
                          </span>
                          <span>R$ {(item.unitPrice * item.quantity).toFixed(2)}</span>
                        </div>
                      ))}
                      <div className="flex justify-between text-xs text-slate-500 pt-1.5 border-t border-slate-200">
                        <span>
                          {order.fulfillmentType === 'PICKUP'
                            ? 'Retirada na Loja'
                            : `Entrega ${order.deliveryMode === 'SCHEDULED' ? 'Agendada (48h)' : 'Rápida'} (${order.vehicleTrips && order.vehicleTrips > 1 ? `${order.vehicleTrips}x ` : ``}${order.vehicleCategory})`}
                        </span>
                        <span>Frete: R$ {order.freightCost.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between font-bold text-sm pt-1">
                        <span>Total a cobrar:</span>
                        <span className="text-emerald-700">
                          R$ {(order.subtotal + order.freightCost).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {/* Zona Drag & Drop para Nota Fiscal (PDF) */}
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverOrderId(order.id);
                      }}
                      onDragLeave={() => setDragOverOrderId(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOverOrderId(null);
                        const file = e.dataTransfer.files?.[0];
                        if (file) handleInvoiceUpload(order.id, file);
                      }}
                      className={`border-2 border-dashed rounded-md p-3 text-xs flex flex-wrap items-center justify-between gap-2 transition-colors ${
                        dragOverOrderId === order.id
                          ? 'border-amber-500 bg-amber-50'
                          : order.invoiceUrl
                          ? 'border-emerald-300 bg-emerald-50/50'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      <div>
                        {uploadingOrderId === order.id ? (
                          <span className="font-semibold text-amber-700">Enviando Nota Fiscal e disparando e-mail...</span>
                        ) : order.invoiceUrl ? (
                          <span className="text-emerald-800 font-semibold">
                            ✓ Nota Fiscal anexada e enviada para {order.order.customer.email}
                          </span>
                        ) : (
                          <span className="text-slate-600">
                            Arraste o <strong>PDF da Nota Fiscal</strong> aqui para anexar e enviar por e-mail
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {order.invoiceUrl && (
                          <a
                            href={order.invoiceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800"
                          >
                            Ver PDF
                          </a>
                        )}
                        <label className="cursor-pointer px-2.5 py-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold">
                          {order.invoiceUrl ? 'Substituir PDF' : 'Selecionar PDF'}
                          <input
                            type="file"
                            accept="application/pdf"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleInvoiceUpload(order.id, file);
                            }}
                          />
                        </label>
                      </div>
                    </div>

                    {/* Botões de Status */}
                    <div className="flex flex-wrap justify-between items-center gap-2 pt-1">
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => updateStatus(order.id, 'CONFIRMED')}
                          className="px-3 py-1.5 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700"
                        >
                          Confirmar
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
                          Confirmar Entrega
                        </button>
                      </div>

                      {order.status !== 'CANCELED' && (
                        <button
                          onClick={() => setOrderToCancel(order)}
                          className="px-3 py-1.5 text-xs font-medium rounded border border-red-300 text-red-700 bg-red-50 hover:bg-red-600 hover:text-white transition-colors"
                        >
                          Cancelar Pedido
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ABA 2: ESTOQUE E PREÇOS */}
        {tab === 'catalog' && (
          <div className="space-y-6">
            <form onSubmit={handleSaveItem} className="bg-white p-5 rounded-lg border space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-sm">Adicionar ou Atualizar Produto do Catálogo Mestre</h3>
                <input
                  type="text"
                  value={masterSearchFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMasterSearchFilter(val);
                    const firstMatch = masterProducts.find(
                      (p) =>
                        p.name.toLowerCase().includes(val.toLowerCase()) ||
                        p.category.toLowerCase().includes(val.toLowerCase())
                    );
                    if (firstMatch) {
                      setSelectedProductId(firstMatch.id);
                      setItemCustomImageUrl(null);
                    }
                  }}
                  placeholder="Filtrar catálogo mestre por nome ou categoria..."
                  className="border border-slate-300 rounded px-3 py-1.5 text-xs w-full md:w-72"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
                <select
                  value={selectedProductId}
                  onChange={(e) => {
                    setSelectedProductId(e.target.value);
                    setItemCustomImageUrl(null);
                  }}
                  className="md:col-span-3 border rounded px-3 py-2 text-sm bg-white"
                >
                  {filteredMasterOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.unit}) — {p.category}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Cód. Interno (opcional)"
                  value={newInternalCode}
                  onChange={(e) => setNewInternalCode(e.target.value)}
                  className="border rounded px-3 py-2 text-sm font-mono"
                />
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

              {/* Bloco discreto de Foto Padrão da Master vs Foto Própria */}
              {selectedMasterProduct && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-xs">
                  <div className="flex items-center gap-3">
                    {(itemCustomImageUrl || selectedMasterProduct.imageUrl) ? (
                      <img
                        src={itemCustomImageUrl || selectedMasterProduct.imageUrl || ''}
                        alt={selectedMasterProduct.name}
                        className="w-10 h-10 rounded object-cover border bg-white"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded bg-slate-200 flex items-center justify-center text-[10px] text-slate-500">
                        Sem foto
                      </div>
                    )}
                    <div>
                      <p className="font-semibold text-slate-800">
                        {itemCustomImageUrl
                          ? 'Usando foto própria da sua loja'
                          : selectedMasterProduct.imageUrl
                          ? 'Foto padrão do Catálogo Mestre selecionada'
                          : 'Este item ainda não tem foto no Catálogo Mestre'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {itemCustomImageUrl
                          ? 'Esta imagem aparecerá apenas nas ofertas do seu depósito.'
                          : 'Você pode manter o padrão ou anexar uma foto própria se preferir.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {itemCustomImageUrl && selectedMasterProduct.imageUrl && (
                      <button
                        type="button"
                        onClick={() => setItemCustomImageUrl(null)}
                        className="px-2.5 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold"
                      >
                        Voltar para foto da Master
                      </button>
                    )}
                    <label className="cursor-pointer px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-white font-semibold">
                      {uploadingItemImage
                        ? 'Enviando...'
                        : selectedMasterProduct.imageUrl
                        ? 'Usar foto própria'
                        : 'Anexar foto'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleMasterItemImageUpload(file);
                        }}
                      />
                    </label>
                  </div>
                </div>
              )}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded text-xs">
                  Salvar Preço e Estoque
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewProductForm(!showNewProductForm)}
                  className="text-xs font-bold text-amber-700 hover:text-amber-800 underline"
                >
                  {showNewProductForm ? 'Fechar cadastro de novo produto' : '+ Não achou o item? Cadastrar produto novo'}
                </button>
              </div>
            </form>

            {showNewProductForm && (
              <form onSubmit={handleCreateCustomProduct} className="bg-amber-50/70 p-5 rounded-lg border border-amber-300 space-y-3">
                <div>
                  <h3 className="font-bold text-sm text-amber-950">Cadastrar Produto Novo na Minha Loja</h3>
                  <p className="text-xs text-amber-800">
                    O produto já entra na sua vitrine agora e será vinculado à categoria master pela administração.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
                  <input
                    required
                    placeholder="Nome do produto (ex: Cimento Votoran 50kg)"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    className="md:col-span-2 border rounded px-3 py-2 text-sm bg-white"
                  />
                  <input
                    placeholder="Cód. Interno (opcional)"
                    value={customInternalCode}
                    onChange={(e) => setCustomInternalCode(e.target.value)}
                    className="border rounded px-3 py-2 text-sm bg-white font-mono"
                  />
                  <select
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    className="border rounded px-3 py-2 text-sm bg-white"
                  >
                    <option value="Básicos">Básicos</option>
                    <option value="Agregados">Agregados</option>
                    <option value="Hidráulica">Hidráulica</option>
                    <option value="Elétrica">Elétrica</option>
                    <option value="Ferramentas">Ferramentas</option>
                    <option value="Acabamento">Acabamento</option>
                  </select>
                  <input
                    required
                    placeholder="Unidade (ex: saco 50kg)"
                    value={customUnit}
                    onChange={(e) => setCustomUnit(e.target.value)}
                    className="border rounded px-3 py-2 text-sm bg-white"
                  />
                  <select
                    value={customVehicle}
                    onChange={(e) => setCustomVehicle(e.target.value as 'MOTO' | 'UTILITY' | 'TRUCK')}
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
                    value={customWeight}
                    onChange={(e) => setCustomWeight(e.target.value)}
                    className="border rounded px-3 py-2 text-sm bg-white"
                  />
                  <input
                    required
                    type="number"
                    step="0.01"
                    placeholder="Seu Preço (R$)"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    className="border rounded px-3 py-2 text-sm bg-white"
                  />
                  <input
                    required
                    type="number"
                    placeholder="Estoque (qtd)"
                    value={customStock}
                    onChange={(e) => setCustomStock(e.target.value)}
                    className="border rounded px-3 py-2 text-sm bg-white"
                  />
                  <div className="md:col-span-3 flex items-center gap-2">
                    <label className="cursor-pointer shrink-0 px-3 py-2 rounded bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold">
                      {uploadingProductImage ? 'Enviando...' : 'Anexar Foto'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleProductImageUpload(file);
                        }}
                      />
                    </label>
                    <input
                      placeholder="ou cole a URL da foto (opcional)"
                      value={customImageUrl}
                      onChange={(e) => setCustomImageUrl(e.target.value)}
                      className="w-full border rounded px-3 py-2 text-sm bg-white"
                    />
                    {customImageUrl && (
                      <img src={customImageUrl} alt="Prévia" className="w-9 h-9 rounded object-cover border shrink-0" />
                    )}
                  </div>
                </div>
                {masterSuggestions.length > 0 && (
                  <div className="bg-white border border-amber-400 rounded-md p-3 space-y-2">
                    <p className="text-xs font-bold text-amber-900">
                      Itens parecidos já existem no Catálogo Mestre (clique para usar sem duplicar):
                    </p>
                    <div className="divide-y divide-slate-100">
                      {masterSuggestions.map((sug) => (
                        <div key={sug.id} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                          <span>
                            <strong>{sug.name}</strong> ({sug.unit}) — Master: {sug.category}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProductId(sug.id);
                              if (customPrice) setNewPrice(customPrice);
                              if (customStock) setNewStock(customStock);
                              setCustomName('');
                              setShowNewProductForm(false);
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shrink-0"
                          >
                            Usar este item
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <button type="submit" className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-4 py-2 rounded text-xs">
                  Criar Produto e Publicar na Loja
                </button>
              </form>
            )}

            <div className="bg-white rounded-lg border overflow-hidden">
              <div className="p-3 bg-slate-50 border-b flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 uppercase">
                  Itens no Seu Estoque ({filteredStoreItems.length})
                </span>
                <input
                  type="text"
                  value={storeStockSearch}
                  onChange={(e) => setStoreStockSearch(e.target.value)}
                  placeholder="Buscar no estoque por código interno ou nome..."
                  className="border border-slate-300 rounded px-3 py-1.5 text-xs bg-white w-full md:w-80"
                />
              </div>
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-3">Cód. Interno</th>
                    <th className="p-3">Produto</th>
                    <th className="p-3">Porte</th>
                    <th className="p-3">Preço</th>
                    <th className="p-3">Estoque</th>
                    <th className="p-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredStoreItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-xs text-slate-500">
                        Nenhum item encontrado no estoque com esse código ou nome.
                      </td>
                    </tr>
                  ) : (
                    filteredStoreItems.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="p-3 font-mono text-xs font-bold text-slate-700">
                          {item.internalCode || <span className="text-slate-400 font-normal">—</span>}
                        </td>
                        <td className="p-3 font-medium">{item.product.name}</td>
                        <td className="p-3 text-xs">{item.product.minVehicle}</td>
                        <td className="p-3 font-bold text-emerald-700">R$ {item.price.toFixed(2)}</td>
                        <td className="p-3">{item.stock} unid.</td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setMasterSearchFilter('');
                              setSelectedProductId(item.productId);
                              setNewInternalCode(item.internalCode || '');
                              setNewPrice(String(item.price));
                              setNewStock(String(item.stock));
                              setItemCustomImageUrl(item.customImageUrl || null);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="px-2.5 py-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold"
                          >
                            Editar
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ABA 3: LOGÍSTICA E TARIFAS */}
        {tab === 'logistics' && (
          <form onSubmit={handleSaveLogistics} className="bg-white p-6 rounded-lg border space-y-4">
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
                        {/* OPCIONAL 1: ENTREGA AGENDADA / PROGRAMADA */}
            <div className="p-4 rounded-lg border border-indigo-200 bg-indigo-50/40 space-y-3">
              <label className="flex items-center gap-2 font-bold text-sm text-indigo-950">
                <input
                  type="checkbox"
                  checked={logisticsForm.enableScheduledDelivery}
                  onChange={(e) => setLogisticsForm({ ...logisticsForm, enableScheduledDelivery: e.target.checked })}
                />
                [Opcional] Oferecer Entrega Agendada (até 48h) com desconto no frete
              </label>
              <p className="text-xs text-slate-600">
                Ideal para obras planejadas: o cliente ganha desconto no frete e você agrupa entregas na mesma rota. Se desmarcado, apenas a entrega rápida aparece.
              </p>
              {logisticsForm.enableScheduledDelivery && (
                <div className="max-w-xs text-sm">
                  <label className="block text-xs font-semibold text-slate-700">Desconto na Entrega Agendada (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="90"
                    step="1"
                    value={logisticsForm.scheduledDiscountPercent}
                    onChange={(e) => setLogisticsForm({ ...logisticsForm, scheduledDiscountPercent: Number(e.target.value) })}
                    className="mt-1 w-full border rounded px-3 py-2 bg-white"
                  />
                </div>
              )}
            </div>

            {/* OPCIONAL 2: FRETE GRÁTIS CONDICIONAL */}
            <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50/40 space-y-3">
              <label className="flex items-center gap-2 font-bold text-sm text-emerald-950">
                <input
                  type="checkbox"
                  checked={logisticsForm.enableFreeShipping}
                  onChange={(e) => setLogisticsForm({ ...logisticsForm, enableFreeShipping: e.target.checked })}
                />
                [Opcional] Ativar Frete Grátis acima de um valor mínimo
              </label>
              <p className="text-xs text-slate-600">
                Você controla o valor mínimo, a distância máxima e o peso máximo para nunca ter prejuízo com cargas pesadas ou distantes.
              </p>
              {logisticsForm.enableFreeShipping && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Pedido Mínimo (R$)</label>
                    <input
                      type="number"
                      step="10"
                      value={logisticsForm.freeShippingMinOrder}
                      onChange={(e) => setLogisticsForm({ ...logisticsForm, freeShippingMinOrder: Number(e.target.value) })}
                      className="mt-1 w-full border rounded px-3 py-2 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Distância Máxima (km)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={logisticsForm.freeShippingMaxDistanceKm}
                      onChange={(e) => setLogisticsForm({ ...logisticsForm, freeShippingMaxDistanceKm: Number(e.target.value) })}
                      className="mt-1 w-full border rounded px-3 py-2 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Peso Máximo Coberto (kg)</label>
                    <input
                      type="number"
                      step="10"
                      value={logisticsForm.freeShippingMaxWeightKg}
                      onChange={(e) => setLogisticsForm({ ...logisticsForm, freeShippingMaxWeightKg: Number(e.target.value) })}
                      className="mt-1 w-full border rounded px-3 py-2 bg-white"
                    />
                  </div>
                </div>
              )}
            </div>

            <button type="submit" className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-5 py-2 rounded text-sm">
              Salvar Configurações de Frete
            </button>
          </form>
        )}
      </main>
      {/* Modal de Confirmação de Cancelamento */}
      {orderToCancel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => setOrderToCancel(null)}
        >
          <div
            className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0 font-bold text-lg">
                !
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-900">Cancelar Pedido?</h3>
                <p className="text-xs text-slate-500">
                  Esta ação marcará o pedido como cancelado e interromperá o fluxo de entrega.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">Identificação:</span>
                <span className="px-3 py-1 rounded-md bg-[#F5F5DC] border border-amber-300 text-base font-extrabold font-mono text-stone-900">
                  Pedido #{orderToCancel.id.slice(0, 8)}
                </span>
              </div>
              <div className="text-xs text-slate-700 flex justify-between pt-1 border-t border-slate-200">
                <span>Cliente: <strong>{orderToCancel.order.customer.name}</strong></span>
                <span className="font-bold text-slate-900">
                  R$ {(orderToCancel.subtotal + orderToCancel.freightCost).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOrderToCancel(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = orderToCancel.id;
                  setOrderToCancel(null);
                  await updateStatus(id, 'CANCELED');
                }}
                className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-red-600 hover:bg-red-700 shadow-xs transition-colors"
              >
                Sim, Cancelar Pedido
              </button>
            </div>
          </div>
        </div>
      )}
      {toastCard && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm w-full">
          <div
            className={`rounded-xl shadow-2xl border overflow-hidden bg-white ${
              toastCard.type === 'success' ? 'border-emerald-300' : 'border-red-300'
            }`}
          >
            <div className="p-4 flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 font-bold text-base ${
                  toastCard.type === 'success'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-red-100 text-red-600'
                }`}
              >
                {toastCard.type === 'success' ? '✓' : '!'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900">{toastCard.title}</h4>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                    {toastCard.secondsLeft}s
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5 break-words">{toastCard.message}</p>
              </div>
              <button
                type="button"
                onClick={() => setToastCard(null)}
                aria-label="Fechar aviso"
                className="text-slate-400 hover:text-slate-700 font-bold text-sm px-1"
              >
                ×
              </button>
            </div>
            <div className="h-1 w-full bg-slate-100">
              <div
                className={`h-full transition-all duration-1000 linear ${
                  toastCard.type === 'success' ? 'bg-emerald-500' : 'bg-red-500'
                }`}
                style={{ width: `${(toastCard.secondsLeft / 5) * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
