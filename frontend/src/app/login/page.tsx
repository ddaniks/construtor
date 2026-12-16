'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConstrutorLogo } from '@/components/ConstrutorLogo';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3333';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('admin@construtor.com');
  const [password, setPassword] = useState('Admin@2026');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Credenciais inválidas.');
      } else {
        localStorage.setItem('token', data.token);
        localStorage.setItem('construtor_token', data.token);
        localStorage.setItem('construtor_user', JSON.stringify(data.user));
        if (data.user?.role === 'ADMIN') router.push('/admin');
        else if (data.user?.role === 'MERCHANT') router.push('/pedidos-lojista');
        else router.push('/checkout');
      }
    } catch (_) {
      setError('Erro de conexão com o backend na porta 3333.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 p-8 rounded-2xl space-y-6 shadow-xl">
        <div className="flex flex-col items-center text-center space-y-2">
          <ConstrutorLogo />
          <h1 className="text-lg font-black pt-2">Acesso Administrativo & Lojista</h1>
          <p className="text-xs text-slate-400">Entre com suas credenciais para gerenciar o marketplace.</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-300 mb-1">E-mail</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1">Senha</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white"
            />
          </div>

          {error && <p className="text-red-400 font-bold bg-red-950/50 p-2.5 rounded-lg">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-3 rounded-xl transition-colors"
          >
            {loading ? 'Entrando...' : 'Entrar no Painel'}
          </button>
        </form>

        <div className="text-center">
          <a href="/" className="text-xs text-slate-400 hover:text-amber-400">
            ← Voltar para a Vitrine
          </a>
        </div>
      </div>
    </div>
  );
}
