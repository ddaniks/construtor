'use client';

import { ConstrutorLogo } from '@/components/ConstrutorLogo';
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
  const [deliveryLocation, setDeliveryLocation] = useState<{
    city: string;
    state: string;
    neighborhood?: string;
    cep?: string;
  }>({ city: 'São Paulo', state: 'SP' });
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [cepInput, setCepInput] = useState('');
  const [cityInput, setCityInput] = useState('');
  const [stateInput, setStateInput] = useState('SP');
  const [isLoadingCep, setIsLoadingCep] = useState(false);
  const [cepError, setCepError] = useState('');
  const [filterByCityOnly, setFilterByCityOnly] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('construtor_delivery_location');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.city && parsed?.state) setDeliveryLocation(parsed);
      }
    } catch (_) {}
  }, []);

  const saveDeliveryLocation = (loc: { city: string; state: string; neighborhood?: string; cep?: string }) => {
    setDeliveryLocation(loc);
    try {
      localStorage.setItem('construtor_delivery_location', JSON.stringify(loc));
    } catch (_) {}
    setIsLocationModalOpen(false);
  };

  const handleLookupCep = async () => {
    const cleanCep = cepInput.replace(/D/g, '');
    if (cleanCep.length !== 8) {
      setCepError('Digite um CEP válido com 8 números.');
      return;
    }
    setCepError('');
    setIsLoadingCep(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
      const data = await res.json();
      if (data.erro) {
        setCepError('CEP não encontrado.');
      } else {
        saveDeliveryLocation({
          city: data.localidade,
          state: data.uf,
          neighborhood: data.bairro || undefined,
          cep: data.cep,
        });
      }
    } catch (_) {
      setCepError('Não foi possível consultar o CEP agora.');
    } finally {
      setIsLoadingCep(false);
    }
  };

  const [isConfirmOrderModalOpen, setIsConfirmOrderModalOpen] = useState(false);
  const [quoteTitle, setQuoteTitle] = useState('');
  const [quoteAuthor, setQuoteAuthor] = useState('');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [quoteProjectCode, setQuoteProjectCode] = useState('');
  const [generatedQuote, setGeneratedQuote] = useState<any>(null);
  const [isGeneratingQuote, setIsGeneratingQuote] = useState(false);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const obraParam = params.get('obra');
      if (obraParam) setQuoteProjectCode(obraParam.toUpperCase());

      if (params.get('orcamento_aprovado') === '1') {
        const raw = localStorage.getItem('construtor_approved_quote_cart');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed?.items) && parsed.items.length > 0) {
            setCartItems(parsed.items);
            if (parsed.deliveryMode) setDeliveryMode(parsed.deliveryMode);
          }
          localStorage.removeItem('construtor_approved_quote_cart');
        }
      }
    } catch (_) {}
  }, []);

  const handleGenerateQuote = async () => {
    if (cartItems.length === 0) return;
    setIsGeneratingQuote(true);
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3333';
      const res = await fetch(`${apiBase}/api/quotes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: quoteTitle.trim() || `Orçamento ${deliveryLocation.city}`,
          authorName: quoteAuthor.trim() || null,
          notes: quoteNotes.trim() || null,
          deliveryMode,
          projectCode: quoteProjectCode.trim() || null,
          items: cartItems.map((item) => ({
            offerId: item.offer.id,
            productName: item.offer.product?.name || 'Material',
            category: item.offer.product?.category || 'Material',
            storeId: item.offer.store?.id || item.offer.storeId || 'default',
            storeName: item.offer.store?.name || 'Depósito Parceiro',
            unitPrice: Number(item.offer.price),
            quantity: item.quantity,
            imageUrl: item.offer.customImageUrl || item.offer.product?.imageUrl || null,
          })),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setGeneratedQuote(data);
      }
    } catch (_) {}
    finally {
      setIsGeneratingQuote(false);
    }
  };

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState<'EXPRESS' | 'SCHEDULED' | 'PICKUP'>('EXPRESS');
  const [cartItems, setCartItems] = useState<Array<{ offer: any; quantity: number }>>([]);
  const [sortBy, setSortBy] = useState<'relevance' | 'price_asc' | 'price_desc'>('relevance');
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


  const handleAddOffer = (offer: any) => {
    setCartItems((prev) => {
      const idx = prev.findIndex((i) => i.offer.id === offer.id);
      if (idx > -1) {
        const updated = [...prev];
        const nextQty = Math.min(updated[idx].quantity + 1, Number(offer.stock) || 999);
        updated[idx] = { ...updated[idx], quantity: nextQty };
        return updated;
      }
      return [...prev, { offer, quantity: 1 }];
    });
    if (typeof addToCart === 'function') {
      try { addToCart(offer); } catch (_) {}
    }
  };

  const handleChangeQty = (offerId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) => {
          if (item.offer.id !== offerId) return item;
          const maxStock = Number(item.offer.stock) || 999;
          const newQty = Math.min(item.quantity + delta, maxStock);
          return { ...item, quantity: newQty };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveOffer = (offerId: string) => {
    setCartItems((prev) => prev.filter((item) => item.offer.id !== offerId));
  };

  const locationFilteredOffers = filterByCityOnly
    ? filteredOffers.filter((offer: any) =>
        (offer.store?.city || '').toLowerCase().includes(deliveryLocation.city.toLowerCase())
      )
    : filteredOffers;

  const sortedOffers = [...locationFilteredOffers].sort((a: any, b: any) => {
    const aSameCity = (a.store?.city || '').toLowerCase() === deliveryLocation.city.toLowerCase() ? 0 : 1;
    const bSameCity = (b.store?.city || '').toLowerCase() === deliveryLocation.city.toLowerCase() ? 0 : 1;
    if (aSameCity !== bSameCity) return aSameCity - bSameCity;

    if (sortBy === 'price_asc') return Number(a.price) - Number(b.price);
    if (sortBy === 'price_desc') return Number(b.price) - Number(a.price);
    return 0;
  });

  const totalCartUnits = cartItems.reduce((acc, item) => acc + item.quantity, 0);
  const itemsSubtotal = cartItems.reduce((acc, item) => acc + Number(item.offer.price) * item.quantity, 0);

  // Agrupa itens por depósito (loja)
  const groupedByStore = cartItems.reduce((acc: Record<string, { storeName: string; items: typeof cartItems }>, item) => {
    const storeId = item.offer.store?.id || item.offer.storeId || 'default';
    const storeName = item.offer.store?.name || 'Depósito Parceiro';
    if (!acc[storeId]) acc[storeId] = { storeName, items: [] };
    acc[storeId].items.push(item);
    return acc;
  }, {});

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 pb-16 md:pb-0">
      {/* 1. CABEÇALHO ESCURO UNIFICADO */}
      <header className="bg-gradient-to-r from-amber-600 via-orange-600 to-amber-600 text-white shadow-sm">
        <div className="hidden md:block border-b border-orange-700/50 bg-orange-700/40">
          <div className="max-w-[1440px] mx-auto px-4 py-1.5 flex items-center justify-end gap-5 text-[11px] font-semibold text-orange-100">
            <a href="/orcamentos" className="bg-slate-950/30 hover:bg-slate-950/50 text-white px-2.5 py-0.5 rounded-md transition-colors">📋 Orçamentos & Obras</a>
            <a href="/checkout?tab=pedidos" className="hover:text-white transition-colors">📦 Meus Pedidos</a>
            <a href="#ofertas" className="hover:text-white transition-colors">Depósitos Parceiros</a>
            <a href="/lojista" className="hover:text-white transition-colors">Portal do Lojista</a>
            <a href="/admin" className="hover:text-white transition-colors">Administração</a>
          </div>
        </div>

        <div className="max-w-[1440px] mx-auto px-4 py-3.5 flex flex-wrap lg:flex-nowrap items-center gap-4">
          <a href="/" className="shrink-0">
            <ConstrutorLogo onOrange />
          </a>

          <button
            type="button"
            onClick={() => {
              setCepError('');
              setCityInput(deliveryLocation.city);
              setStateInput(deliveryLocation.state);
              setIsLocationModalOpen(true);
            }}
            className="flex items-center gap-2 text-left text-xs text-white hover:bg-orange-700/40 rounded-xl px-2.5 py-1.5 lg:border-l lg:border-orange-400/50 lg:pl-4 transition-colors shrink-0"
          >
            <span className="text-slate-950 bg-amber-300/95 w-7 h-7 rounded-lg flex items-center justify-center text-sm shadow-2xs shrink-0">📍</span>
            <div className="leading-tight">
              <span className="block text-[10px] text-orange-100 font-medium">
                {deliveryLocation.cep ? `CEP ${deliveryLocation.cep}` : 'Entregar em:'}
              </span>
              <span className="font-extrabold text-white">
                {deliveryLocation.neighborhood ? `${deliveryLocation.neighborhood}, ` : ''}
                {deliveryLocation.city}, {deliveryLocation.state} ▾
              </span>
            </div>
          </button>

          <div className="order-3 lg:order-none w-full lg:flex-1">
            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-slate-400 text-sm">🔍</span>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por cimento, areia, tubos, fios, ferramentas..."
                className="w-full bg-white border-2 border-transparent focus:border-slate-950 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-xs outline-none transition-all"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-3 text-xs font-semibold text-slate-500 hover:text-slate-900"
                >
                  Limpar
                </button>
              )}
            </div>
          </div>

          <div className="ml-auto lg:ml-0 flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('painel-carrinho');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
                setIsCartOpen(true);
              }}
              className="relative inline-flex items-center gap-2 bg-slate-950 hover:bg-slate-900 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-xs transition-colors"
            >
              <span>🛒</span>
              <span>Carrinho ({totalCartUnits})</span>
              {totalCartUnits > 0 && (
                <span className="absolute -top-2 -right-2 bg-amber-300 text-slate-950 font-black text-[11px] w-5 h-5 rounded-full flex items-center justify-center shadow">
                  {totalCartUnits}
                </span>
              )}
            </button>

            <a
              href="/lojista"
              title="Área do Lojista"
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-slate-950 hover:bg-slate-900 text-white shadow-xs transition-colors"
            >
              👤
            </a>
          </div>
        </div>
      </header>

      {/* 2. BARRA SUPERIOR DE CATEGORIAS */}
      <nav aria-label="Categorias de materiais" className="bg-slate-900 text-slate-200 border-b border-slate-800 sticky top-0 z-30 shadow-sm">
        <div className="max-w-[1440px] mx-auto px-4 flex items-center gap-2 overflow-x-auto py-2.5 no-scrollbar">
          {NAV_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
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

      {/* 3. BANNER HERO */}
      <section className="max-w-[1440px] mx-auto w-full px-4 pt-6">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-100 via-white to-amber-50/80 border border-slate-200 shadow-xs p-6 sm:p-7 flex flex-col lg:flex-row items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-tight">
              TUDO PARA SUA OBRA EM UM SÓ LUGAR
            </h1>
            <p className="text-sm text-slate-600">
              Conectamos você aos depósitos de construção mais próximos da sua região
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-semibold px-3 py-1 rounded-lg">
                <span className="text-emerald-600 font-bold">✓</span> Entrega Rápida (Hoje)
              </span>
              <span className="inline-flex items-center gap-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-semibold px-3 py-1 rounded-lg">
                <span className="text-emerald-600 font-bold">✓</span> Entrega Agendada (-30% no frete)
              </span>
              <span className="inline-flex items-center gap-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-semibold px-3 py-1 rounded-lg">
                <span className="text-emerald-600 font-bold">✓</span> Frete Grátis Opcional
              </span>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2.5 bg-white/90 p-3 rounded-2xl border border-slate-200/80 shadow-xs shrink-0">
            <div className="flex flex-col items-center justify-center w-18 h-18 rounded-xl bg-amber-50 border border-amber-200 text-center p-1">
              <span className="text-xl">🧱</span>
              <span className="text-[10px] font-bold text-slate-700 mt-1">Alvenaria</span>
            </div>
            <div className="flex flex-col items-center justify-center w-18 h-18 rounded-xl bg-sky-50 border border-sky-200 text-center p-1">
              <span className="text-xl">🚰</span>
              <span className="text-[10px] font-bold text-slate-700 mt-1">Hidráulica</span>
            </div>
            <div className="flex flex-col items-center justify-center w-18 h-18 rounded-xl bg-slate-100 border border-slate-200 text-center p-1">
              <span className="text-xl">🚚</span>
              <span className="text-[10px] font-bold text-slate-700 mt-1">Frota Local</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4. ÁREA PRINCIPAL: VITRINE À ESQUERDA + CARRINHO FIXO À DIREITA */}
      <main id="ofertas" className="max-w-[1440px] mx-auto w-full px-4 py-7 flex-1">
        <div className="flex flex-col lg:flex-row items-start gap-6">
          {/* COLUNA ESQUERDA: GRADE DE PRODUTOS */}
          <div className="flex-1 w-full min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                  Ofertas em Destaque nos Depósitos Próximos
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {sortedOffers.length} {sortedOffers.length === 1 ? 'oferta disponível' : 'ofertas disponíveis'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-3 py-1.5 font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={filterByCityOnly}
                onChange={(e) => setFilterByCityOnly(e.target.checked)}
                className="accent-amber-600 rounded"
              />
              <span>Apenas depósitos em {deliveryLocation.city}</span>
            </label>
                <span className="text-slate-500 font-medium">Ordenar por:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 font-semibold text-slate-700 outline-none focus:border-amber-500"
                >
                  <option value="relevance">Mais Relevantes</option>
                  <option value="price_asc">Menor Preço</option>
                  <option value="price_desc">Maior Preço</option>
                </select>
              </div>
            </div>

            {sortedOffers.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-2">
                <p className="text-base font-bold text-slate-800">Nenhum material encontrado para este filtro.</p>
                <p className="text-xs text-slate-500">Tente selecionar "Todos os Produtos" ou limpar a busca.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
                {sortedOffers.map((offer: any) => {
                  const imgUrl = offer.customImageUrl || offer.product?.imageUrl;
                  const vehicleLabel =
                    offer.product?.vehicleCategory === 'TRUCK'
                      ? 'Caminhão'
                      : offer.product?.vehicleCategory === 'UTILITY'
                      ? 'Utilitário'
                      : 'Moto / Utilitário';

                  const inCartItem = cartItems.find((i) => i.offer.id === offer.id);

                  return (
                    <article
                      key={offer.id}
                      className="bg-white rounded-2xl border border-slate-200 hover:border-amber-400 hover:shadow-md transition-all flex flex-col overflow-hidden group"
                    >
                      <div className="relative h-40 bg-slate-50 border-b border-slate-100 flex items-center justify-center p-4 overflow-hidden">
                        {imgUrl ? (
                          <img
                            src={imgUrl}
                            alt={offer.product?.name}
                            className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform duration-200"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-slate-400 gap-1">
                            <span className="text-3xl opacity-60">📦</span>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {offer.product?.category || 'Material'}
                            </span>
                          </div>
                        )}
                        <span className="absolute top-2.5 left-2.5 bg-white/95 border border-slate-200 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded-md uppercase">
                          {offer.product?.category}
                        </span>
                      </div>

                      <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                            {offer.product?.name}
                          </h3>
                          <p className="text-lg font-black text-amber-600 mt-1.5">
                            R$ {Number(offer.price).toFixed(2).replace('.', ',')}
                          </p>
                          <p className="text-[11px] font-medium text-emerald-700">
                            {offer.stock} un. em estoque
                          </p>
                        </div>

                        <div className="pt-2 border-t border-slate-100 space-y-2">
                          <div className="text-[11px] text-slate-500 space-y-0.5">
                            <p className="font-semibold text-slate-700 truncate">
                              🏪 {offer.store?.name}
                            </p>
                            <p className="truncate text-slate-500">
                              🚚 {vehicleLabel}
                            </p>
                          </div>

                          {inCartItem ? (
                            <div className="flex items-center justify-between bg-amber-50 border border-amber-300 rounded-xl px-2 py-1">
                              <button
                                type="button"
                                onClick={() => handleChangeQty(offer.id, -1)}
                                className="w-7 h-7 rounded-lg bg-white border border-amber-300 font-black text-slate-800 hover:bg-amber-100"
                              >
                                -
                              </button>
                              <span className="text-xs font-extrabold text-slate-900">
                                {inCartItem.quantity} no carrinho
                              </span>
                              <button
                                type="button"
                                onClick={() => handleChangeQty(offer.id, 1)}
                                className="w-7 h-7 rounded-lg bg-amber-500 font-black text-slate-950 hover:bg-amber-400"
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAddOffer(offer)}
                              className="w-full bg-slate-900 hover:bg-amber-500 text-white hover:text-slate-950 font-bold text-xs py-2.5 rounded-xl transition-colors"
                            >
                              + Adicionar ao Carrinho
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* COLUNA DIREITA: CARRINHO PERSISTENTE POR DEPÓSITO */}
          <aside
            id="painel-carrinho"
            className="w-full lg:w-[360px] xl:w-[390px] shrink-0 lg:sticky lg:top-16 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
          >
            <div className="px-4 py-3.5 bg-slate-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-base">🛒</span>
                <h3 className="font-extrabold text-sm">Carrinho por Depósito</h3>
              </div>
              {cartItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCartItems([])}
                  className="text-[11px] text-slate-400 hover:text-red-400 font-semibold"
                >
                  Limpar tudo
                </button>
              )}
            </div>

            <div className="p-4 space-y-4 max-h-[calc(100vh-220px)] overflow-y-auto">
              {cartItems.length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <p className="text-sm font-bold text-slate-700">Seu carrinho está vazio</p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Clique em <strong>+ Adicionar ao Carrinho</strong> nos produtos ao lado para montar seu pedido e editar quantidades aqui.
                  </p>
                </div>
              ) : (
                <>
                  {Object.entries(groupedByStore).map(([storeId, group]) => (
                    <div key={storeId} className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 flex items-center justify-between">
                        <span className="text-xs font-extrabold text-slate-800 truncate">
                          🏪 {group.storeName}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {group.items.length} {group.items.length === 1 ? 'item' : 'itens'}
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100">
                        {group.items.map((item) => (
                          <div key={item.offer.id} className="p-3 flex items-start justify-between gap-2.5">
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-900 leading-snug">
                                {item.offer.product?.name}
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                Unit.: R$ {Number(item.offer.price).toFixed(2).replace('.', ',')}
                              </p>
                              <p className="text-xs font-black text-amber-600 mt-1">
                                Subtotal: R$ {(Number(item.offer.price) * item.quantity).toFixed(2).replace('.', ',')}
                              </p>
                            </div>

                            <div className="flex flex-col items-end gap-1.5 shrink-0">
                              <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-slate-50">
                                <button
                                  type="button"
                                  onClick={() => handleChangeQty(item.offer.id, -1)}
                                  aria-label="Diminuir quantidade"
                                  className="px-2 py-1 text-xs font-black text-slate-700 hover:bg-slate-200"
                                >
                                  -
                                </button>
                                <span className="px-2.5 py-1 text-xs font-extrabold text-slate-900 bg-white">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleChangeQty(item.offer.id, 1)}
                                  aria-label="Aumentar quantidade"
                                  className="px-2 py-1 text-xs font-black text-slate-700 hover:bg-slate-200"
                                >
                                  +
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleRemoveOffer(item.offer.id)}
                                className="text-[11px] font-semibold text-red-500 hover:text-red-700"
                              >
                                Excluir
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}

                  {/* Modo de Entrega */}
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-bold text-slate-800">Modalidade de Entrega</p>
                    <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setDeliveryMode('EXPRESS')}
                        className={`py-2 px-2 rounded-xl border font-bold text-center transition-colors ${
                          deliveryMode === 'EXPRESS'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Rápida
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryMode('SCHEDULED')}
                        className={`py-2 px-2 rounded-xl border font-bold text-center transition-colors ${
                          deliveryMode === 'SCHEDULED'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Agendada
                        <span className="block text-[9px] text-emerald-500 font-extrabold">-30% frete</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryMode('PICKUP')}
                        className={`py-2 px-2 rounded-xl border font-bold text-center transition-colors ${
                          deliveryMode === 'PICKUP'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Retirar
                        <span className="block text-[9px] text-emerald-500 font-extrabold">Grátis</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {cartItems.length > 0 && (
              <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>Subtotal dos materiais ({totalCartUnits} un.)</span>
                  <span className="font-bold text-slate-900">
                    R$ {itemsSubtotal.toFixed(2).replace('.', ',')}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm font-black text-slate-900 pt-1 border-t border-slate-200">
                  <span>Total Estimado</span>
                  <span className="text-lg text-amber-600">
                    R$ {itemsSubtotal.toFixed(2).replace('.', ',')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setGeneratedQuote(null);
                    setIsConfirmOrderModalOpen(true);
                  }}
                  className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs py-3 rounded-xl shadow-sm transition-colors"
                >
                  Finalizar Pedido ({Object.keys(groupedByStore).length} {Object.keys(groupedByStore).length === 1 ? 'loja' : 'lojas'})
                </button>
              </div>
            )}
          </aside>
        </div>
      </main>

      {/* 5. RODAPÉ INSTITUCIONAL */}
      <footer className="bg-slate-950 text-slate-300 border-t border-slate-800 mt-12">
        <div className="max-w-[1440px] mx-auto px-4 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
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
                <a href="#ofertas" className="hover:text-amber-400">Sobre Nós (About Us)</a>
              </li>
              <li>
                <a href="/lojista" className="hover:text-amber-400">Portal do Lojista — Venda seu Estoque</a>
              </li>
              <li>
                <a href="/admin" className="hover:text-amber-400">Curadoria e Administração</a>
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

      {/* 6. BARRA INFERIOR MOBILE */}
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
          onClick={() => {
            const el = document.getElementById('painel-carrinho');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
          className="flex flex-col items-center justify-center gap-0.5 hover:text-slate-900"
        >
          <span className="text-base">🛒</span>
          <span>Carrinho ({totalCartUnits})</span>
        </button>
        <a href="/lojista" className="flex flex-col items-center justify-center gap-0.5 hover:text-slate-900">
          <span className="text-base">🏪</span>
          <span>Lojista</span>
        </a>
        <a href="/orcamentos" className="flex flex-col items-center justify-center gap-0.5 hover:text-slate-900">
          <span className="text-base">📋</span>
          <span>Orçamentos</span>
        </a>
      </nav>
      {/* MODAL DE SELEÇÃO DE LOCALIZAÇÃO / CEP DA OBRA */}
      {isLocationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-2xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-slate-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span>📍</span>
                <h3 className="font-extrabold text-sm">Onde será a entrega da obra?</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsLocationModalOpen(false)}
                className="text-slate-400 hover:text-white font-bold px-2"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Opção 1: Buscar pelo CEP */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800">
                  Buscar pelo CEP da obra (automático)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={9}
                    value={cepInput}
                    onChange={(e) => setCepInput(e.target.value)}
                    placeholder="Ex: 06010-067"
                    className="flex-1 border border-slate-300 focus:border-amber-500 rounded-xl px-3.5 py-2 text-sm outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleLookupCep}
                    disabled={isLoadingCep}
                    className="bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs px-4 py-2 rounded-xl transition-colors"
                  >
                    {isLoadingCep ? 'Buscando...' : 'Aplicar CEP'}
                  </button>
                </div>
                {cepError && <p className="text-xs text-red-600 font-semibold">{cepError}</p>}
              </div>

              {/* Atalhos rápidos da Grande SP */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Cidades frequentes
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { city: 'São Paulo', state: 'SP' },
                    { city: 'Osasco', state: 'SP' },
                    { city: 'Guarulhos', state: 'SP' },
                    { city: 'Barueri', state: 'SP' },
                    { city: 'Santo André', state: 'SP' },
                    { city: 'São Bernardo do Campo', state: 'SP' },
                  ].map((preset) => (
                    <button
                      key={preset.city}
                      type="button"
                      onClick={() => saveDeliveryLocation(preset)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        deliveryLocation.city === preset.city
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-amber-400'
                      }`}
                    >
                      {preset.city}, {preset.state}
                    </button>
                  ))}
                </div>
              </div>

              {/* Opção 2: Digitar outra cidade manualmente */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!cityInput.trim()) return;
                  saveDeliveryLocation({ city: cityInput.trim(), state: stateInput.trim().toUpperCase() || 'SP' });
                }}
                className="pt-3 border-t border-slate-100 space-y-2"
              >
                <label className="block text-xs font-bold text-slate-800">
                  Ou informe outra cidade
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={cityInput}
                    onChange={(e) => setCityInput(e.target.value)}
                    placeholder="Nome da cidade (ex: Campinas)"
                    className="flex-1 border border-slate-300 focus:border-amber-500 rounded-xl px-3.5 py-2 text-sm outline-none"
                  />
                  <input
                    type="text"
                    maxLength={2}
                    value={stateInput}
                    onChange={(e) => setStateInput(e.target.value)}
                    placeholder="UF"
                    className="w-16 border border-slate-300 focus:border-amber-500 rounded-xl px-2.5 py-2 text-sm text-center uppercase outline-none"
                  />
                  <button
                    type="submit"
                    className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-4 py-2 rounded-xl"
                  >
                    Salvar
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      {/* MODAL DE CONFIRMAÇÃO DE COMPRA OU GERAÇÃO DE ORÇAMENTO */}
      {isConfirmOrderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-2xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 bg-slate-950 text-white flex items-center justify-between">
              <h3 className="font-extrabold text-sm">
                {generatedQuote ? '✓ Orçamento Gerado com Sucesso!' : 'Confirmar Pedido ou Gerar Orçamento'}
              </h3>
              <button
                type="button"
                onClick={() => setIsConfirmOrderModalOpen(false)}
                className="text-slate-400 hover:text-white font-bold px-2"
              >
                ✕
              </button>
            </div>

            {generatedQuote ? (
              <div className="p-6 space-y-4">
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-center space-y-1">
                  <span className="text-[11px] font-bold uppercase text-amber-800">Número do Orçamento</span>
                  <p className="text-2xl font-black text-slate-950 tracking-wider">{generatedQuote.code}</p>
                  <p className="text-xs text-slate-600">
                    Envie este código ou o link abaixo para o responsável pela obra aprovar.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        `${window.location.origin}/orcamentos?codigo=${generatedQuote.code}`
                      );
                    }}
                    className="flex-1 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-3 rounded-xl"
                  >
                    🔗 Copiar Link para WhatsApp
                  </button>
                  <a
                    href={`/orcamentos?codigo=${generatedQuote.code}`}
                    className="flex-1 text-center bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs py-3 rounded-xl"
                  >
                    📄 Abrir Orçamento / Baixar PDF
                  </a>
                </div>
              </div>
            ) : (
              <div className="p-5 space-y-5">
                {/* Resumo Rápido */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-slate-800">{totalCartUnits} unidades • {Object.keys(groupedByStore).length} depósito(s)</p>
                    <p className="text-slate-500">Entrega em {deliveryLocation.city}, {deliveryLocation.state}</p>
                  </div>
                  <p className="text-lg font-black text-amber-600">
                    R$ {itemsSubtotal.toFixed(2).replace('.', ',')}
                  </p>
                </div>

                {/* Opção A: Fechar Compra Agora */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.setItem("construtor_checkout_payload", JSON.stringify({
                        items: cartItems,
                        projectCode: quoteProjectCode,
                      }));
                      window.location.href = "/checkout";
                    }}
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs py-3.5 rounded-xl shadow-xs transition-colors"
                  >
                    ✓ Confirmar e Finalizar Compra Agora
                  </button>
                </div>

                {/* Divisor */}
                <div className="relative flex py-1 items-center">
                  <div className="flex-grow border-t border-slate-200"></div>
                  <span className="shrink mx-3 text-[11px] font-bold uppercase text-slate-400">
                    Ou envie para outra pessoa aprovar
                  </span>
                  <div className="flex-grow border-t border-slate-200"></div>
                </div>

                {/* Opção B: REGRA ORÇAMENTO */}
                <div className="space-y-2.5 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                  <p className="font-extrabold text-slate-900">📋 Gerar Orçamento Compartilhável (PDF + Link)</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={quoteTitle}
                      onChange={(e) => setQuoteTitle(e.target.value)}
                      placeholder="Título (ex: Material Elétrica)"
                      className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                    />
                    <input
                      type="text"
                      value={quoteAuthor}
                      onChange={(e) => setQuoteAuthor(e.target.value)}
                      placeholder="Seu nome (ex: Mestre Carlos)"
                      className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={quoteProjectCode}
                      onChange={(e) => setQuoteProjectCode(e.target.value)}
                      placeholder="Código da Obra (opcional)"
                      className="border border-slate-300 rounded-lg px-3 py-2 bg-white uppercase"
                    />
                    <input
                      type="text"
                      value={quoteNotes}
                      onChange={(e) => setQuoteNotes(e.target.value)}
                      placeholder="Observação para o cliente..."
                      className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isGeneratingQuote}
                    onClick={handleGenerateQuote}
                    className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs py-3 rounded-xl transition-colors"
                  >
                    {isGeneratingQuote ? 'Gerando código...' : 'Gerar Código e PDF do Orçamento'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
