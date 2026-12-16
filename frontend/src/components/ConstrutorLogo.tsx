'use client';

import React from 'react';

interface ConstrutorLogoProps {
  compact?: boolean;
  darkText?: boolean;
  onOrange?: boolean;
}

export function ConstrutorLogo({
  compact = false,
  darkText = false,
  onOrange = false,
}: ConstrutorLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      {/* Símbolo: Tenda de Obra + Pá de Pedreiro */}
      <svg
        width={compact ? 36 : 46}
        height={compact ? 36 : 46}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-xs"
        aria-hidden="true"
      >
        {/* Fundo/Sombra interna da tenda */}
        <path d="M18 42L50 16L82 42V82H18V42Z" fill="#0F172A" />
        {/* Cobertura da Tenda */}
        <path
          d="M12 42L50 12L88 42H12Z"
          fill="#FBBF24"
          stroke="#0F172A"
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
        <path
          d="M50 12L32 42H68L50 12Z"
          fill="#FEF3C7"
          stroke="#0F172A"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        {/* Aba frontal da tenda */}
        <rect
          x="14"
          y="42"
          width="72"
          height="9"
          rx="1.5"
          fill="#F59E0B"
          stroke="#0F172A"
          strokeWidth="3.5"
        />
        {/* Pilares e Abertura */}
        <path d="M18 51H34V82H18V51Z" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3.5" />
        <path d="M66 51H82V82H66V51Z" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3.5" />
        {/* Base da tenda */}
        <line x1="10" y1="83" x2="90" y2="83" stroke="#0F172A" strokeWidth="5" strokeLinecap="round" />

        {/* Pá de Pedreiro Centralizada */}
        <path
          d="M50 28L37 54L45 58H55L63 54L50 28Z"
          fill="#E2E8F0"
          stroke="#0F172A"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <line x1="50" y1="30" x2="50" y2="57" stroke="#94A3B8" strokeWidth="2" />
        <path d="M47 58H53V65H47V58Z" fill="#94A3B8" stroke="#0F172A" strokeWidth="3" />
        <rect
          x="45.5"
          y="65"
          width="9"
          height="16"
          rx="4.5"
          fill="#F59E0B"
          stroke="#0F172A"
          strokeWidth="3.5"
        />
      </svg>

      {/* Tipografia da Marca */}
      <div className="flex flex-col leading-none">
        <span
          className={`font-black tracking-tight ${
            compact ? 'text-lg' : 'text-xl sm:text-2xl'
          } ${darkText ? 'text-slate-900' : 'text-white drop-shadow-2xs'}`}
        >
          CONSTRUTOR
        </span>
        {!compact && (
          <span
            className={`text-[9px] sm:text-[10px] font-extrabold tracking-[0.16em] uppercase mt-1 ${
              onOrange ? 'text-amber-100' : 'text-amber-400'
            }`}
          >
            MARKETPLACE DE MATERIAIS
          </span>
        )}
      </div>
    </div>
  );
}
