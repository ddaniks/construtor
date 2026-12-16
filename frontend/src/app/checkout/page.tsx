'use client';

import React, { useEffect, useState } from 'react';
import { ConstrutorLogo } from '@/components/ConstrutorLogo';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3333';

export default function CheckoutPage() {
  const [activeTab, setActiveTab] = useState<'CHECKOUT' | 'PEDIDOS' | 'CONTA'>('CHECKOUT');

  const [cartItems, setCartItems] = useState<any[]>([]);
  const [deliveryLocation, setDeliveryLocation] = useState<any>({
    cep: '02611-002',
    city: 'São Paulo',
    state: 'SP',
    address: 'São Paulo, SP',
    latitude: -23.4742,
    longitude: -46.6661,
  });

  const [simulation, setSimulation] = useState<any>(null);
  const [simLoading, setSimLoading] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [projectCode, setProjectCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'PIX_ONLINE' | 'CARD_DELIVERY' | 'STORE_PICKUP'>('PIX_ONLINE');
  const [cardType, setCardType] = useState<'DEBIT' | 'CREDIT'>('CREDIT');
  const [installments, setInstallments] = useState<number>(1);

  const [createdOrder, setCreatedOrder] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [copiedKeyId, setCopiedKeyId] = useState('');
  const [pixProofInput, setPixProofInput] = useState<Record<string, string>>({});

  const [ordersList, setOrdersList] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authRole, setAuthRole] = useState<'CUSTOMER' | 'MERCHANT'>('CUSTOMER');
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    try {
      const savedUser = localStorage.getItem('construtor_user');
      if (savedUser) {
        const parsedUser = JSON.parse(savedUser);
        setCurrentUser(parsedUser);
        setCustomerName(parsedUser.name || '');
        setCustomerPhone(parsedUser.phone || '');
      }

      const savedLoc = localStorage.getItem('construtor_delivery_location');
      if (savedLoc) {
        const loc = JSON.parse(savedLoc);
        setDeliveryLocation((prev: any) => ({ ...prev, ...loc }));
        if (loc.address) setDeliveryAddress(loc.address);
      }

      const savedCheckout = localStorage.getItem('construtor_checkout_payload');
      if (savedCheckout) {
        const payload = JSON.parse(savedCheckout);
        if (Array.isArray(payload.items)) setCartItems(payload.items);
        if (payload.projectCode) setProjectCode(payload.projectCode);
      }

      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'pedidos') setActiveTab('PEDIDOS');
      if (params.get('tab') === 'conta') setActiveTab('CONTA');
    } catch (_) {}
  }, []);

  useEffect(() => {
    if (cartItems.length === 0) return;
    setSimLoading(true);
    fetch(`${API_URL}/api/checkout/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        latitude: deliveryLocation.latitude || -23.5015,
        longitude: deliveryLocation.longitude || -46.6258,
        items: cartItems.map((it) => ({
          storeItemId: it.offer?.id || it.storeItemId,
          quantity: it.quantity,
          fulfillmentType: paymentMethod === 'STORE_PICKUP' ? 'PICKUP' : 'DELIVERY',
        })),
      }),
    })
      .then((r) => r.json())
      .then((data) => setSimulation(data))
      .catch(() => {})
      .finally(() => setSimLoading(false));
  }, [cartItems, deliveryLocation, paymentMethod]);

  const loadOrders = async (uid?: string) => {
    try {
      const q = uid ? `?customerId=${encodeURIComponent(uid)}` : '';
      const res = await fetch(`${API_URL}/api/orders${q}`);
      if (res.ok) setOrdersList(await res.json());
    } catch (_) {}
  };

  useEffect(() => {
    if (activeTab === 'PEDIDOS') {
      loadOrders(currentUser?.id);
    }
  }, [activeTab, currentUser]);

  // Calcula limite de parcelas respeitando a regra mais restritiva entre as lojas do carrinho
  const grandTotal = Number(simulation?.grandTotal || 0);
  const storeRules = simulation?.groups?.map((g: any) => g.paymentRules).filter(Boolean) || [];
  const allowDebit = storeRules.length === 0 ? true : storeRules.every((r: any) => r.acceptsDebitDelivery !== false);
  const allowCredit = storeRules.length === 0 ? true : storeRules.every((r: any) => r.acceptsCreditDelivery !== false);
  const maxAllowedInstallments =
    storeRules.length === 0
      ? 6
      : Math.min(...storeRules.map((r: any) => Number(r.maxInstallments) || 6));
  const minParcelValue =
    storeRules.length === 0
      ? 50
      : Math.max(...storeRules.map((r: any) => Number(r.minInstallmentValue) || 0));

  const validInstallmentOptions = Array.from({ length: maxAllowedInstallments }, (_, i) => i + 1).filter(
    (n) => n === 1 || grandTotal / n >= minParcelValue
  );

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) return;
    setSubmitting(true);
    setCheckoutError('');
    try {
      const res = await fetch(`${API_URL}/api/checkout/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: currentUser?.id || null,
          customerName: customerName || 'Cliente Construtor',
          customerPhone: customerPhone || '11999999999',
          deliveryAddress: deliveryAddress || `${deliveryLocation.city}, ${deliveryLocation.state}`,
          deliveryCep: deliveryLocation.cep || '02611-002',
          latitude: deliveryLocation.latitude || -23.5015,
          longitude: deliveryLocation.longitude || -46.6258,
          paymentMethod,
          cardType: paymentMethod === 'CARD_DELIVERY' ? cardType : null,
          installments: paymentMethod === 'CARD_DELIVERY' && cardType === 'CREDIT' ? installments : 1,
          projectCode: projectCode.trim() || null,
          items: cartItems.map((it) => ({
            storeItemId: it.offer?.id || it.storeItemId,
            quantity: it.quantity,
            fulfillmentType: paymentMethod === 'STORE_PICKUP' ? 'PICKUP' : 'DELIVERY',
          })),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setCreatedOrder(data);
        localStorage.removeItem('construtor_checkout_payload');
      } else {
        setCheckoutError(data.error || 'Erro ao registrar pedido no servidor.');
      }
    } catch (_) {
      setCheckoutError('Não foi possível conectar ao servidor backend (porta 3333).');
    } finally {
      setSubmitting(false);
    }
  };

  const handleNotifyPixPaid = async (subOrderId: string) => {
    try {
      const res = await fetch(`${API_URL}/api/suborders/${subOrderId}/notify-pix`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pixProofNote: pixProofInput[subOrderId] || 'Pix enviado pelo cliente' }),
      });
      if (res.ok) {
        const updatedSub = await res.json();
        setCreatedOrder((prev: any) => ({
          ...prev,
          subOrders: prev.subOrders.map((s: any) => (s.id === subOrderId ? updatedSub : s)),
        }));
      }
    } catch (_) {}
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const endpoint = authMode === 'LOGIN' ? '/api/auth/login' : '/api/auth/register';
    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: authName,
          email: authEmail,
          phone: authPhone,
          password: authPassword,
          role: authRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Não foi possível autenticar.');
      } else {
        localStorage.setItem('construtor_token', data.token);
        localStorage.setItem('construtor_user', JSON.stringify(data.user));
        setCurrentUser(data.user);
        setCustomerName(data.user.name);
        setCustomerPhone(data.user.phone);
      }
    } catch (_) {
      setAuthError('Erro de conexão com o servidor.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-gradient-to-r from-amber-600 via-orange-600 to-amber-600 text-white shadow-sm">
        <div className="max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between gap-4">
          <a href="/">
            <ConstrutorLogo onOrange />
          </a>
          <div className="flex items-center gap-2 text-xs font-bold">
            <a href="/pedidos-lojista" className="bg-white/15 hover:bg-white/25 px-3 py-2 rounded-xl">
              🏪 Painel Pedidos Lojista
            </a>
            <a href="/" className="bg-slate-950/90 hover:bg-slate-950 px-3.5 py-2 rounded-xl">
              ← Vitrine
            </a>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto w-full px-4 py-8 flex-1 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('CHECKOUT')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold ${
                activeTab === 'CHECKOUT' ? 'bg-amber-500 text-slate-950' : 'bg-slate-100 text-slate-600'
              }`}
            >
              🛒 Checkout & Pagamento
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('PEDIDOS')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold ${
                activeTab === 'PEDIDOS' ? 'bg-amber-500 text-slate-950' : 'bg-slate-100 text-slate-600'
              }`}
            >
              📦 Meus Pedidos
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('CONTA')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold ${
                activeTab === 'CONTA' ? 'bg-amber-500 text-slate-950' : 'bg-slate-100 text-slate-600'
              }`}
            >
              👤 {currentUser ? currentUser.name.split(' ')[0] : 'Entrar / Conta'}
            </button>
          </div>

          {currentUser && (
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
              ✓ Conectado como {currentUser.name}
            </span>
          )}
        </div>

        {activeTab === 'CHECKOUT' && (
          <>
            {createdOrder ? (
              <div className="space-y-6">
                <div className="bg-emerald-950 text-white p-6 rounded-2xl space-y-2">
                  <span className="bg-emerald-500 text-slate-950 font-black text-xs px-2.5 py-1 rounded">
                    PEDIDO #{createdOrder.id.slice(0, 8).toUpperCase()}
                  </span>
                  <h1 className="text-2xl font-black">Pedido Registrado com Sucesso!</h1>
                  <p className="text-xs text-emerald-200">
                    {createdOrder.subOrders?.some((s: any) => s.paymentMethod === 'PIX_ONLINE')
                      ? 'Realize o Pix diretamente para cada depósito abaixo usando a chave Copia e Cola e clique em "Já fiz o Pix" para o lojista confirmar.'
                      : 'Seu pedido foi encaminhado ao depósito parceiro com a opção de maquininha/retirada selecionada.'}
                  </p>
                </div>

                <div className="space-y-4">
                  {createdOrder.subOrders?.map((sub: any) => {
                    const subTotalWithFreight = Number(sub.subtotal) + Number(sub.freightCost);
                    return (
                      <div key={sub.id} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                          <div>
                            <h3 className="text-base font-black text-slate-900">{sub.store?.name}</h3>
                            <p className="text-xs text-slate-500">
                              Entrega via {sub.vehicleCategory} ({sub.vehicleTrips} viagem) • Status:{' '}
                              <strong className="text-amber-700">{sub.status}</strong>
                              {sub.paymentMethod === 'CARD_DELIVERY' && (
                                <span className="ml-2 font-bold text-slate-800">
                                  • Maquininha ({sub.cardType === 'DEBIT' ? 'Débito' : `Crédito ${sub.installments}x`})
                                </span>
                              )}
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="text-xs text-slate-500 block">Total deste depósito</span>
                            <span className="text-xl font-black text-amber-600">
                              R$ {subTotalWithFreight.toFixed(2).replace('.', ',')}
                            </span>
                          </div>
                        </div>

                        {sub.paymentMethod === 'PIX_ONLINE' && (
                          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <span className="text-[11px] font-black uppercase text-amber-900">
                                  Chave Pix do Depósito (Copia e Cola)
                                </span>
                                <p className="text-sm font-black text-slate-950 select-all mt-0.5">
                                  {sub.store?.pixKey || 'Chave Pix não cadastrada pela loja — pague na entrega'}
                                </p>
                                {sub.store?.pixHolder && (
                                  <p className="text-xs text-slate-600">
                                    Favorecido: <strong>{sub.store.pixHolder}</strong>
                                    {sub.store.pixBank ? ` (${sub.store.pixBank})` : ''}
                                  </p>
                                )}
                              </div>

                              {sub.store?.pixKey && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(sub.store.pixKey);
                                    setCopiedKeyId(sub.id);
                                    setTimeout(() => setCopiedKeyId(''), 3000);
                                  }}
                                  className="bg-slate-950 hover:bg-slate-800 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl shrink-0"
                                >
                                  {copiedKeyId === sub.id ? '✓ Chave Copiada!' : '📋 Copiar Chave Pix'}
                                </button>
                              )}
                            </div>

                            {sub.customerPixNotified ? (
                              <div className="p-3 rounded-lg bg-emerald-100 text-emerald-900 text-xs font-bold">
                                ✓ Você já sinalizou o pagamento Pix! O depósito está conferindo o recebimento.
                              </div>
                            ) : (
                              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                                <input
                                  type="text"
                                  value={pixProofInput[sub.id] || ''}
                                  onChange={(e) =>
                                    setPixProofInput((prev) => ({ ...prev, [sub.id]: e.target.value }))
                                  }
                                  placeholder="Opcional: nome do pagador ou ID da transação Pix"
                                  className="flex-1 border border-amber-300 rounded-lg px-3 py-2 text-xs bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleNotifyPixPaid(sub.id)}
                                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs px-4 py-2 rounded-lg shrink-0"
                                >
                                  ✓ Já fiz o Pix (Avisar Lojista)
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : cartItems.length === 0 ? (
              <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center space-y-3">
                <p className="text-base font-extrabold text-slate-800">Seu carrinho de checkout está vazio</p>
                <p className="text-xs text-slate-500">
                  Adicione materiais na vitrine e clique em &quot;Confirmar e Finalizar Compra Agora&quot; no carrinho.
                </p>
                <a
                  href="/"
                  className="inline-block bg-amber-500 text-slate-950 font-black text-xs px-5 py-3 rounded-xl"
                >
                  Voltar para Vitrine
                </a>
              </div>
            ) : (
              <form onSubmit={handleConfirmOrder} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
                    <h2 className="text-base font-black text-slate-900">1. Dados de Entrega & Vínculo com Obra</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Seu Nome *</label>
                        <input
                          type="text"
                          required
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="Ex: Daniel Santos"
                          className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">WhatsApp / Telefone *</label>
                        <input
                          type="text"
                          required
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="(11) 99999-9999"
                          className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-bold text-slate-700 mb-1">
                          Endereço Completo da Obra (CEP {deliveryLocation.cep}) *
                        </label>
                        <input
                          type="text"
                          required
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          placeholder="Rua, número, bairro e ponto de referência"
                          className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-bold text-slate-700 mb-1">
                          Código da Obra para registrar no Diário (opcional)
                        </label>
                        <input
                          type="text"
                          value={projectCode}
                          onChange={(e) => setProjectCode(e.target.value.toUpperCase())}
                          placeholder="Ex: OBRA-2026-4810"
                          className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 uppercase"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
                    <h2 className="text-base font-black text-slate-900">2. Forma de Pagamento</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('PIX_ONLINE')}
                        className={`p-4 rounded-xl border-2 text-left transition-all ${
                          paymentMethod === 'PIX_ONLINE'
                            ? 'border-amber-500 bg-amber-50'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <p className="font-black text-slate-900">💠 Pix Direto (Copia e Cola)</p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          Copie a chave Pix do depósito e confirme o pagamento.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('CARD_DELIVERY')}
                        className={`p-4 rounded-xl border-2 text-left transition-all ${
                          paymentMethod === 'CARD_DELIVERY'
                            ? 'border-amber-500 bg-amber-50'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <p className="font-black text-slate-900">💳 Maquininha na Entrega</p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          Débito ou Crédito parcelado na entrega.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('STORE_PICKUP')}
                        className={`p-4 rounded-xl border-2 text-left transition-all ${
                          paymentMethod === 'STORE_PICKUP'
                            ? 'border-amber-500 bg-amber-50'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <p className="font-black text-slate-900">🏪 Retirar no Balcão</p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          Frete zero retirando direto no depósito parceiro.
                        </p>
                      </button>
                    </div>

                    {/* Sub-opções da Maquininha na Entrega (Débito / Crédito / Parcelas) */}
                    {paymentMethod === 'CARD_DELIVERY' && (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                        <p className="font-extrabold text-slate-800">
                          Configuração da Maquininha (Regras do Depósito):
                        </p>
                        <div className="flex gap-2">
                          {allowDebit && (
                            <button
                              type="button"
                              onClick={() => {
                                setCardType('DEBIT');
                                setInstallments(1);
                              }}
                              className={`flex-1 py-2.5 rounded-xl font-extrabold border ${
                                cardType === 'DEBIT'
                                  ? 'bg-slate-950 text-white border-slate-950'
                                  : 'bg-white text-slate-700 border-slate-300'
                              }`}
                            >
                              Cartão de Débito (À Vista)
                            </button>
                          )}
                          {allowCredit && (
                            <button
                              type="button"
                              onClick={() => setCardType('CREDIT')}
                              className={`flex-1 py-2.5 rounded-xl font-extrabold border ${
                                cardType === 'CREDIT'
                                  ? 'bg-slate-950 text-white border-slate-950'
                                  : 'bg-white text-slate-700 border-slate-300'
                              }`}
                            >
                              Cartão de Crédito (Até {maxAllowedInstallments}x)
                            </button>
                          )}
                        </div>

                        {cardType === 'CREDIT' && allowCredit && (
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">
                              Escolha o Parcelamento (Parcela mínima R$ {minParcelValue.toFixed(2).replace('.', ',')})
                            </label>
                            <select
                              value={installments}
                              onChange={(e) => setInstallments(Number(e.target.value))}
                              className="w-full border border-slate-300 rounded-xl px-3 py-2.5 bg-white font-bold"
                            >
                              {validInstallmentOptions.map((n) => (
                                <option key={n} value={n}>
                                  {n}x de R$ {(grandTotal / n).toFixed(2).replace('.', ',')} sem juros na maquininha
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4 h-fit">
                  <h2 className="text-base font-black text-slate-900">Resumo por Depósito</h2>
                  {simLoading ? (
                    <p className="text-xs text-slate-500">Calculando frete e veículo ideal...</p>
                  ) : (
                    <>
                      <div className="space-y-3 divide-y divide-slate-100 text-xs">
                        {simulation?.groups?.map((g: any) => (
                          <div key={g.storeId} className="pt-3 first:pt-0 space-y-1">
                            <p className="font-extrabold text-slate-900">{g.storeName}</p>
                            <p className="text-[11px] text-slate-500">
                              Distância: {g.distanceKm} km • Veículo: <strong>{g.vehicleCategory}</strong>
                            </p>
                            <div className="flex justify-between text-slate-600">
                              <span>Materiais ({g.items.length} itens):</span>
                              <span>R$ {Number(g.itemsSubtotal).toFixed(2).replace('.', ',')}</span>
                            </div>
                            <div className="flex justify-between text-slate-600">
                              <span>Frete ({g.fulfillmentType === 'PICKUP' ? 'Retirada' : 'Entrega'}):</span>
                              <span>R$ {Number(g.freightCost).toFixed(2).replace('.', ',')}</span>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="pt-4 border-t-2 border-slate-200 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-600">Total Geral</span>
                        <span className="text-2xl font-black text-amber-600">
                          R$ {grandTotal.toFixed(2).replace('.', ',')}
                        </span>
                      </div>

                      {checkoutError && (
                        <p className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 p-2.5 rounded-xl break-words">
                          {checkoutError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs py-3.5 rounded-xl shadow-sm transition-colors"
                      >
                        {submitting ? 'Gerando Pedido...' : '✓ Confirmar Pedido Agora'}
                      </button>
                    </>
                  )}
                </div>
              </form>
            )}
          </>
        )}

        {activeTab === 'PEDIDOS' && (
          <div className="space-y-4">
            <h2 className="text-lg font-black text-slate-900">Histórico de Pedidos</h2>
            {ordersList.length === 0 ? (
              <p className="bg-white p-6 rounded-2xl border border-slate-200 text-xs text-slate-500">
                Nenhum pedido encontrado ainda.
              </p>
            ) : (
              ordersList.map((ord) => (
                <div key={ord.id} className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-black bg-slate-900 text-amber-400 px-2.5 py-1 rounded">
                        PEDIDO #{ord.id.slice(0, 8).toUpperCase()}
                      </span>
                      <span className="text-xs text-slate-500 ml-2">
                        {new Date(ord.createdAt).toLocaleDateString('pt-BR')} • {ord.deliveryAddress}
                      </span>
                    </div>
                    <span className="text-base font-black text-amber-600">
                      R$ {Number(ord.totalAmount).toFixed(2).replace('.', ',')}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {ord.subOrders?.map((sub: any) => (
                      <div key={sub.id} className="py-2 flex items-center justify-between">
                        <div>
                          <span className="font-bold text-slate-800">{sub.store?.name}</span>
                          <span className="text-slate-500 ml-2">
                            ({sub.items?.length || 0} itens •{' '}
                            {sub.paymentMethod === 'CARD_DELIVERY'
                              ? `Maquininha ${sub.cardType === 'DEBIT' ? 'Débito' : `Crédito ${sub.installments}x`}`
                              : sub.paymentMethod}
                            )
                          </span>
                        </div>
                        <span className="font-extrabold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800">
                          {sub.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'CONTA' && (
          <div className="max-w-md mx-auto bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <div className="flex gap-2 bg-slate-100 p-1 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => setAuthMode('LOGIN')}
                className={`flex-1 py-2 rounded-lg ${authMode === 'LOGIN' ? 'bg-white shadow-2xs' : ''}`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('REGISTER')}
                className={`flex-1 py-2 rounded-lg ${authMode === 'REGISTER' ? 'bg-white shadow-2xs' : ''}`}
              >
                Criar Conta
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3 text-xs">
              {authMode === 'REGISTER' && (
                <>
                  <div>
                    <label className="block font-bold mb-1">Nome Completo</label>
                    <input
                      type="text"
                      required
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2.5"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">Telefone / WhatsApp</label>
                    <input
                      type="text"
                      value={authPhone}
                      onChange={(e) => setAuthPhone(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2.5"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">Perfil</label>
                    <select
                      value={authRole}
                      onChange={(e) => setAuthRole(e.target.value as any)}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2.5 bg-white"
                    >
                      <option value="CUSTOMER">Cliente / Pedreiro / Dono de Obra</option>
                      <option value="MERCHANT">Lojista / Depósito de Materiais</option>
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="block font-bold mb-1">E-mail</label>
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Senha</label>
                <input
                  type="password"
                  required
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5"
                />
              </div>

              {authError && <p className="text-red-600 font-bold">{authError}</p>}

              <button
                type="submit"
                className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-3 rounded-xl"
              >
                {authMode === 'LOGIN' ? 'Entrar na Plataforma' : 'Finalizar Cadastro'}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
