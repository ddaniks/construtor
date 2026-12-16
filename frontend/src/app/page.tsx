import { ConstrutorLogo } from '@/components/ConstrutorLogo';
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

const API_URL = 'http://localhost:3333';

interface Offer {
  id: string;
  price: number;
  stock: number;
  customImageUrl?: string | null;
  product: {
    id: string;
    name: string;
    category: string;
    unit: string;
    weightKg: number;
    minVehicle: 'MOTO' | 'UTILITY' | 'TRUCK';
    imageUrl?: string | null;
  };
  store: {
    id: string;
    name: string;
    address: string;
    allowPickup: boolean;
  };
}

interface SimulationGroup {
  storeId: string;
  storeName: string;
  distanceKm: number;
  withinRadius: boolean;
  fulfillmentType: 'STORE_FLEET' | 'PICKUP';
  vehicleCategory: 'MOTO' | 'UTILITY' | 'TRUCK';
  itemsSubtotal: number;
  freightCost: number;
  storeTotal: number;
  items: {
    storeItemId: string;
    productName: string;
    unit: string;
    unitPrice: number;
    quantity: number;
    subtotal: number;
  }[];
}

const VEHICLE_LABEL = {
  MOTO: 'Moto (Leve)',
  UTILITY: 'Utilitário (Médio)',
  TRUCK: 'Caminhão (Pesado)',
};

export default function HomePage() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  const NAV_CATEGORIES = [
    { id: 'ALL', label: 'Todos os Produtos' },
    { id: 'Alvenaria', label: 'Alvenaria & Estrutura' },
    { id: 'Hidráulica', label: 'Hidráulica' },
    { id: 'Elétrica', label: 'Elétrica' },
    { id: 'Ferramentas', label: 'Máquinas & Ferramentas' },
    { id: 'Tintas', label: 'Tintas & Acabamento' },
    { id: 'Pisos', label: 'Pisos & Revestimentos' },
  ];

  const [cart, setCart] = useState<{ storeItemId: string; quantity: number; fulfillmentType: 'STORE_FLEET' | 'PICKUP' }[]>([]);
  const [simulation, setSimulation] = useState<{ groups: SimulationGroup[]; grandTotal: number } | null>(null);

  // Coordenadas padrão (Cachoeirinha, SP) para simular entrega imediata
  const [latitude, setLatitude] = useState(-23.4795);
  const [longitude, setLongitude] = useState(-46.655);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [personType, setPersonType] = useState<'PF' | 'PJ'>('PF');
  const [customerDocument, setCustomerDocument] = useState('');
  const [customerStateRegistration, setCustomerStateRegistration] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [deliveryAddress, setDeliveryAddress] = useState('Rua Exemplo de Obra, 150 - Cachoeirinha');
  const [deliveryCep, setDeliveryCep] = useState('02611-000');
  const [paymentMethod, setPaymentMethod] = useState<'PIX_DELIVERY' | 'CARD_DELIVERY' | 'CASH' | 'STORE_PICKUP'>('PIX_DELIVERY');
  const [orderSuccess, setOrderSuccess] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/offers?search=${encodeURIComponent(search)}`)
      .then((res) => res.json())
      .then(setOffers)
      .catch(console.error);
  }, [search]);

  useEffect(() => {
    if (cart.length === 0) {
      setSimulation(null);
      return;
    }
    fetch(`${API_URL}/cart/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude, longitude, items: cart }),
    })
      .then((res) => res.json())
      .then(setSimulation)
      .catch(console.error);
  }, [cart, latitude, longitude]);

  const addToCart = (storeItemId: string) => {
    setOrderSuccess(null);
    setCart((prev) => {
      const existing = prev.find((i) => i.storeItemId === storeItemId);
      if (existing) {
        return prev.map((i) =>
          i.storeItemId === storeItemId ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { storeItemId, quantity: 1, fulfillmentType: 'STORE_FLEET' }];
    });
  };

  const toggleStoreFulfillment = (storeId: string, type: 'STORE_FLEET' | 'PICKUP') => {
    const storeOfferIds = offers.filter((o) => o.store.id === storeId).map((o) => o.id);
    setCart((prev) =>
      prev.map((item) =>
        storeOfferIds.includes(item.storeItemId) ? { ...item, fulfillmentType: type } : item
      )
    );
  };

  const setStoreDeliveryMode = (storeId: string, mode: 'EXPRESS' | 'SCHEDULED') => {
    setCart((prev) =>
      prev.map((item) => (item.storeId === storeId ? { ...item, deliveryMode: mode } : item))
    );
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName || !customerPhone || !customerEmail || cart.length === 0) return;

    const res = await fetch(`${API_URL}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName,
        customerEmail,
        customerPhone,
        customerDocument,
        customerStateRegistration: personType === 'PJ' ? customerStateRegistration : null,
        deliveryAddress,
        deliveryCep,
        latitude,
        longitude,
        paymentMethod,
        items: cart,
      }),
    });

    if (res.ok) {
      const created = await res.json();
      setCart([]);
      setSimulation(null);
      setOrderSuccess(`Pedido #${created.id.slice(0, 8)} enviado para ${created.subOrders.length} depósito(s)!`);
    }
  };

const filteredOffers = offers.filter((offer) => {
    const term = (search || '').trim().toLowerCase();
    const matchesSearch =
      !term ||
      offer.product.name.toLowerCase().includes(term) ||
      offer.product.category.toLowerCase().includes(term) ||
      offer.store.name.toLowerCase().includes(term);

    const matchesCategory =
      selectedCategory === 'ALL' ||
      offer.product.category.toLowerCase().includes(selectedCategory.toLowerCase()) ||
      offer.product.name.toLowerCase().includes(selectedCategory.toLowerCase());

    return matchesSearch && matchesCategory;
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-amber-600 text-white px-6 py-4 shadow">
        <div className="max-w-6xl mx-auto flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Construtor</h1>
            <p className="text-xs text-amber-100">Materiais de construção por proximidade</p>
          </div>
          <Link
            href="/login"
            className="bg-white text-amber-700 font-semibold px-4 py-2 rounded text-sm hover:bg-amber-50"
          >
            Entrar / Sou Lojista
          </Link>
        </div>
      </header>

      {/* Menu Superior de Categorias */}
      <nav aria-label="Categorias de materiais" className="bg-slate-900 text-slate-200 border-b border-slate-800 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-1.5 overflow-x-auto py-2 no-scrollbar">
          {NAV_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Banner Principal (Hero) */}
      <section className="max-w-7xl mx-auto px-4 pt-5 pb-2">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-100 via-white to-amber-50 border border-slate-200 shadow-sm p-6 sm:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl z-10">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold uppercase tracking-wide">
              Depósitos Locais • Entrega na Obra
            </span>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 tracking-tight leading-tight">
              TUDO PARA SUA OBRA EM UM SÓ LUGAR
            </h1>
            <p className="text-sm sm:text-base text-slate-600">
              Conectamos você aos depósitos de construção mais próximos da sua região com cálculo real de frota e estoque.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-semibold px-3 py-1.5 rounded-lg shadow-2xs">
                <span className="text-emerald-600 font-bold">✓</span> Entrega Rápida (Hoje)
              </span>
              <span className="inline-flex items-center gap-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-semibold px-3 py-1.5 rounded-lg shadow-2xs">
                <span className="text-emerald-600 font-bold">✓</span> Entrega Agendada (-30% no frete)
              </span>
              <span className="inline-flex items-center gap-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-semibold px-3 py-1.5 rounded-lg shadow-2xs">
                <span className="text-emerald-600 font-bold">✓</span> Frete Grátis Opcional
              </span>
            </div>
          </div>

          {/* Selo Visual Direito */}
          <div className="hidden md:flex items-center gap-4 bg-slate-900 text-white p-5 rounded-2xl shadow-lg border border-slate-800 shrink-0">
            <ConstrutorLogo />
          </div>
        </div>
      </section>

      <main className="max-w-6xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Coluna 1 e 2: Busca e Ofertas */}
        <section className="lg:col-span-2 space-y-4">
          <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Buscar material na sua região
            </label>
            <input
              type="text"
              placeholder="Ex: cimento, torneira, areia..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full border border-slate-300 rounded px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredOffers.map((offer) => (
              <div
                key={offer.id}
                className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 flex flex-col justify-between"
              >
                <div>
                  <div className="mb-3 h-36 w-full rounded bg-slate-100 overflow-hidden flex items-center justify-center border border-slate-100">
                    {(offer.customImageUrl || offer.product.imageUrl) ? (
                      <img src={offer.customImageUrl || offer.product.imageUrl || ''} alt={offer.product.name} className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">{offer.product.category}</span>
                    )}
                  </div>
                  <div className="flex justify-between items-start gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-amber-700 bg-amber-50 px-2 py-0.5 rounded">
                      {offer.product.category}
                    </span>
                    <span className="text-xs text-slate-500">
                      Porte: {VEHICLE_LABEL[offer.product.minVehicle]}
                    </span>
                  </div>
                  <h2 className="font-bold text-base mt-2">{offer.product.name}</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Depósito: <strong className="text-slate-700">{offer.store.name}</strong>
                  </p>
                  <p className="text-xs text-slate-400">{offer.store.address}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <span className="text-lg font-bold text-emerald-700">
                      R$ {offer.price.toFixed(2)}
                    </span>
                    <span className="text-xs text-slate-500 block">por {offer.product.unit}</span>
                  </div>
                  <button
                    onClick={() => addToCart(offer.id)}
                    className="bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium px-3 py-2 rounded"
                  >
                    + Adicionar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Coluna 3: Carrinho Agrupado por Loja + Checkout */}
        <aside className="bg-white p-5 rounded-lg shadow-sm border border-slate-200 h-fit space-y-4">
          <div className="flex justify-between items-center border-b pb-2">
            <h2 className="font-bold text-lg">Carrinho por Depósito</h2>
            {cart.length > 0 && (
              <button onClick={() => setCart([])} className="text-xs text-red-600 hover:underline">
                Limpar
              </button>
            )}
          </div>

          {orderSuccess && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded text-sm">
              {orderSuccess}
            </div>
          )}

          {!simulation || simulation.groups.length === 0 ? (
            <p className="text-sm text-slate-500">
              Adicione produtos de uma ou mais lojas para simular o frete automático.
            </p>
          ) : (
            <div className="space-y-4">
              {simulation.groups.map((group) => (
                <div key={group.storeId} className="border border-slate-200 rounded p-3 bg-slate-50 space-y-2">
                  <div className="flex justify-between items-center">
                    <h3 className="font-bold text-sm text-slate-800">{group.storeName}</h3>
                    <span className="text-xs text-slate-500">{group.distanceKm} km</span>
                  </div>

                  <ul className="text-xs space-y-1 text-slate-700">
                    {group.items.map((item) => (
                      <li key={item.storeItemId} className="flex justify-between">
                        <span>
                          {item.quantity}x {item.productName}
                        </span>
                        <span>R$ {item.subtotal.toFixed(2)}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => toggleStoreFulfillment(group.storeId, 'STORE_FLEET')}
                      className={`flex-1 text-xs py-1 rounded border ${
                        group.fulfillmentType === 'STORE_FLEET'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-700'
                      }`}
                    >
                      Entrega ({VEHICLE_LABEL[group.vehicleCategory].split(' ')[0]})
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleStoreFulfillment(group.storeId, 'PICKUP')}
                      className={`flex-1 text-xs py-1 rounded border ${
                        group.fulfillmentType === 'PICKUP'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-700'
                      }`}
                    >
                      Retirar (Grátis)
                    </button>
                  </div>

                  <div className="text-xs border-t pt-2 flex justify-between font-medium">
                    <span>Frete desta loja:</span>
                    <span>
                      {group.freightCost === 0 ? 'Grátis' : `R$ ${group.freightCost.toFixed(2)}`}
                    </span>
                  </div>
                  <div className="text-sm flex justify-between font-bold text-slate-900">
                    <span>Subtotal {group.storeName}:</span>
                    <span>R$ {group.storeTotal.toFixed(2)}</span>
                  </div>
                </div>
              ))}

              <div className="border-t pt-3 flex justify-between text-base font-bold">
                <span>Total Geral:</span>
                <span className="text-emerald-700">R$ {simulation.grandTotal.toFixed(2)}</span>
              </div>

              <form onSubmit={handleCheckout} className="space-y-2 pt-2 border-t">
                <p className="text-xs font-semibold text-slate-700">
                  Dados para entrega (pagamento direto ao lojista)
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPersonType('PF')}
                    className={`flex-1 py-1 text-xs font-semibold rounded border ${personType === 'PF' ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-slate-700'}`}
                  >
                    Pessoa Física (CPF)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPersonType('PJ')}
                    className={`flex-1 py-1 text-xs font-semibold rounded border ${personType === 'PJ' ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-slate-700'}`}
                  >
                    Empresa (CNPJ)
                  </button>
                </div>
                <input
                  required
                  placeholder={personType === 'PF' ? 'Nome completo' : 'Razão Social / Nome da Empresa'}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full border rounded px-2.5 py-1.5 text-xs"
                />
                <input
                  required
                  placeholder={personType === 'PF' ? 'CPF (somente números)' : 'CNPJ (somente números)'}
                  value={customerDocument}
                  onChange={(e) => setCustomerDocument(e.target.value)}
                  className="w-full border rounded px-2.5 py-1.5 text-xs"
                />
                {personType === 'PJ' && (
                  <input
                    placeholder="Inscrição Estadual (ou deixe em branco se Isento)"
                    value={customerStateRegistration}
                    onChange={(e) => setCustomerStateRegistration(e.target.value)}
                    className="w-full border rounded px-2.5 py-1.5 text-xs"
                  />
                )}
                <input
                  required
                  placeholder="WhatsApp / Telefone"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full border rounded px-2.5 py-1.5 text-xs"
                />
                <input
                  required
                  type="email"
                  placeholder="E-mail"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full border rounded px-2.5 py-1.5 text-xs"
                />
                <input
                  required
                  placeholder="Endereço da obra"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  className="w-full border rounded px-2.5 py-1.5 text-xs"
                />
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as any)}
                  className="w-full border rounded px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="PIX_DELIVERY">Pix na Entrega</option>
                  <option value="CARD_DELIVERY">Cartão na Maquininha (Entrega)</option>
                  <option value="CASH">Dinheiro na Entrega</option>
                  <option value="STORE_PICKUP">Pagar na Retirada</option>
                </select>
                <label className="flex items-start gap-2 text-[11px] text-slate-600 pt-1">
                  <input
                    required
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>Li e aceito os Termos de Uso e Política de Privacidade (LGPD) para intermediação do pedido.</span>
                </label>
                <button
                  type="submit"
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 rounded text-sm"
                >
                  Enviar Pedido aos Depósitos
                </button>
              </form>
            </div>
          )}
        </aside>
      </main>
      {/* Rodapé Institucional */}
      <footer className="bg-slate-950 text-slate-300 border-t border-slate-800 mt-16">
        <div className="max-w-7xl mx-auto px-4 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
          <div className="space-y-3">
            <ConstrutorLogo />
            <p className="text-xs text-slate-400 leading-relaxed">
              Marketplace local de materiais de construção. Conectamos sua obra aos depósitos mais próximos com cálculo real de frota, entrega rápida ou agendada e retirada na loja.
            </p>
            <p className="text-[11px] text-slate-500">
              Operação em conformidade com a LGPD (Lei nº 13.709/2018).
            </p>
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">Departamentos</h4>
            <ul className="space-y-1.5 text-xs text-slate-400">
              {NAV_CATEGORIES.filter((c) => c.id !== 'ALL').map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="hover:text-amber-400 transition-colors"
                  >
                    {cat.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">Institucional & Acesso</h4>
            <ul className="space-y-1.5 text-xs text-slate-400">
              <li>
                <a href="#sobre" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="hover:text-amber-400">
                  Sobre Nós (About Us)
                </a>
              </li>
              <li>
                <a href="/lojista" className="hover:text-amber-400">
                  Portal do Lojista — Venda seu Estoque
                </a>
              </li>
              <li>
                <a href="/admin" className="hover:text-amber-400">
                  Curadoria e Administração
                </a>
              </li>
              <li>
                <span className="text-slate-500">Política de Privacidade & Termos de Uso</span>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">Atendimento & Fiscal</h4>
            <ul className="space-y-1.5 text-xs text-slate-400">
              <li>Segunda a Sábado: 07h às 18h</li>
              <li>Suporte ao Cliente e Obras</li>
              <li className="pt-1 text-[11px] text-slate-500 leading-relaxed">
                Cada depósito parceiro é responsável pela emissão da Nota Fiscal (NF-e / NFC-e) referente aos itens adquiridos em sua loja.
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-900 py-4 px-4 text-center text-xs text-slate-500">
          © 2026 Construtor Marketplace de Materiais de Construção. Todos os direitos reservados.
        </div>
      </footer>
      {/* Barra de Navegação Inferior (Mobile) */}
      <nav
        aria-label="Navegação mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 shadow-lg grid grid-cols-4 py-2 text-[11px] font-semibold text-slate-600"
      >
        <button
          type="button"
          onClick={() => {
            setSelectedCategory('ALL');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex flex-col items-center justify-center gap-0.5 text-amber-600"
        >
          <span className="text-base">🏠</span>
          <span>Início</span>
        </button>
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="flex flex-col items-center justify-center gap-0.5 hover:text-slate-900"
        >
          <span className="text-base">⊞</span>
          <span>Categorias</span>
        </button>
        <a
          href="/lojista"
          className="flex flex-col items-center justify-center gap-0.5 hover:text-slate-900"
        >
          <span className="text-base">🏪</span>
          <span>Lojista</span>
        </a>
        <a
          href="/admin"
          className="flex flex-col items-center justify-center gap-0.5 hover:text-slate-900"
        >
          <span className="text-base">⚙️</span>
          <span>Admin</span>
        </a>
      </nav>
    </div>
  );
}
