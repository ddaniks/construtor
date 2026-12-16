'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

const API_URL = 'http://localhost:3333';

export default function LoginPage() {
  const router = useRouter();
  const [isRegister, setIsRegister] = useState(false);
  const [role, setRole] = useState<'CUSTOMER' | 'MERCHANT'>('MERCHANT');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  // Campos extras para cadastro de depósito
  const [storeName, setStoreName] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [cep, setCep] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const endpoint = isRegister ? '/auth/register' : '/auth/login';
    const payload = isRegister
      ? {
          name,
          email,
          phone,
          password,
          role,
          ...(role === 'MERCHANT'
            ? { storeData: { name: storeName, cnpj, cep, address } }
            : {}),
        }
      : { email, password };

    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao autenticar.');
        return;
      }

      localStorage.setItem('construtor_token', data.token);
      localStorage.setItem('construtor_user', JSON.stringify(data.user));

      if (data.user.role === 'ADMIN') {
        router.push('/admin');
      } else if (data.user.role === 'MERCHANT') {
        router.push('/lojista');
      } else {
        router.push('/');
      }
    } catch {
      setError('Não foi possível conectar ao servidor.');
    }
  };

  const fillTestMerchant = (testEmail: string) => {
    setIsRegister(false);
    setEmail(testEmail);
    setPassword('123456');
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 text-slate-900">
      <div className="bg-white max-w-md w-full p-6 rounded-lg shadow border border-slate-200 space-y-5">
        <div className="flex justify-between items-center border-b pb-3">
          <div>
            <h1 className="text-xl font-bold text-amber-700">Construtor</h1>
            <p className="text-xs text-slate-500">
              {isRegister ? 'Criar nova conta' : 'Acesse sua conta'}
            </p>
          </div>
          <Link href="/" className="text-xs text-slate-500 hover:underline">
            ← Voltar à loja
          </Link>
        </div>

        {!isRegister && (
          <div className="bg-amber-50 border border-amber-200 p-3 rounded text-xs space-y-1.5">
            <p className="font-semibold text-amber-900">Acesso rápido (contas de teste — senha 123456):</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fillTestMerchant('deposito.norte@construtor.com')}
                className="bg-white border border-amber-300 px-2 py-1 rounded hover:bg-amber-100"
              >
                Depósito Zona Norte
              </button>
              <button
                type="button"
                onClick={() => fillTestMerchant('casa.obra@construtor.com')}
                className="bg-white border border-amber-300 px-2 py-1 rounded hover:bg-amber-100"
              >
                Casa & Obra Express
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 p-2.5 rounded text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {isRegister && (
            <>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setRole('CUSTOMER')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded border ${
                    role === 'CUSTOMER' ? 'bg-amber-600 text-white border-amber-600' : 'bg-white'
                  }`}
                >
                  Sou Cliente
                </button>
                <button
                  type="button"
                  onClick={() => setRole('MERCHANT')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded border ${
                    role === 'MERCHANT' ? 'bg-amber-600 text-white border-amber-600' : 'bg-white'
                  }`}
                >
                  Sou Depósito / Lojista
                </button>
              </div>
              <input
                required
                placeholder="Nome completo"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full border rounded px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="WhatsApp / Telefone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full border rounded px-3 py-2 text-sm"
              />
            </>
          )}

          <input
            required
            type="email"
            placeholder="E-mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full border rounded px-3 py-2 text-sm"
          />
          <input
            required
            type="password"
            placeholder="Senha"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full border rounded px-3 py-2 text-sm"
          />

          {isRegister && role === 'MERCHANT' && (
            <div className="pt-2 border-t space-y-2">
              <p className="text-xs font-semibold text-slate-600">Dados do Depósito</p>
              <input
                required
                placeholder="Nome Fantasia da Loja"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full border rounded px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="CNPJ (somente números)"
                value={cnpj}
                onChange={(e) => setCnpj(e.target.value)}
                className="w-full border rounded px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="CEP"
                value={cep}
                onChange={(e) => setCep(e.target.value)}
                className="w-full border rounded px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Endereço completo"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full border rounded px-3 py-2 text-sm"
              />
            </div>
          )}

          <button
            type="submit"
            className="w-full bg-amber-600 hover:bg-amber-700 text-white font-bold py-2 rounded text-sm"
          >
            {isRegister ? 'Finalizar Cadastro' : 'Entrar'}
          </button>
        </form>

        <div className="text-center pt-2 border-t">
          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister);
              setError('');
            }}
            className="text-xs text-amber-700 font-medium hover:underline"
          >
            {isRegister ? 'Já tem conta? Faça login' : 'Não tem conta? Cadastre-se ou registre seu depósito'}
          </button>
        </div>
      </div>
    </div>
  );
}
