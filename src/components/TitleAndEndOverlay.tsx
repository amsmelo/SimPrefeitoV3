import React, { useState } from 'react';
import { Award, CheckCircle2, Play, RotateCcw, ShieldAlert } from 'lucide-react';
import { GameState } from '../types/game';
import { formatCurrency, formatInt, formatPct } from '../utils/format';

interface TitleScreenProps {
  defaultCityName: string;
  onStart: (cityName: string) => void;
}

export const TitleScreenOverlay: React.FC<TitleScreenProps> = ({
  defaultCityName,
  onStart,
}) => {
  const [cityName, setCityName] = useState(defaultCityName);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onStart(cityName.trim() || 'Nova Esperança');
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center p-4 sm:justify-start sm:p-10 lg:p-16">
      <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white/95 p-6 shadow-xl sm:p-8">
        {/* Bespoke inline SVG Civic Lockup */}
        <div className="flex items-center gap-3.5">
          <svg
            viewBox="0 0 48 48"
            className="h-12 w-12 shrink-0"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <rect width="48" height="48" rx="12" fill="#0284c7" />
            <path d="M24 8L38 15V19H10V15L24 8Z" fill="#facc15" />
            <rect x="13" y="21" width="5" height="14" rx="1" fill="#ffffff" />
            <rect x="21.5" y="21" width="5" height="14" rx="1" fill="#ffffff" />
            <rect x="30" y="21" width="5" height="14" rx="1" fill="#ffffff" />
            <rect x="10" y="36" width="28" height="3.5" rx="1.5" fill="#bae6fd" />
          </svg>
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900">
              SimPrefeito
            </h1>
            <p className="text-xs font-medium text-slate-500">
              Simulação Urbana e Gestão Fiscal Municipal
            </p>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          Assuma a prefeitura por um mandato de <strong>4 anos</strong>. Planeje o{' '}
          <strong>PPA</strong>, negocie a <strong>LDO</strong> com a Câmara, execute a{' '}
          <strong>LOA</strong> e expanda a cidade sem romper os limites da{' '}
          <strong>Lei de Responsabilidade Fiscal (LRF)</strong>.
        </p>

        <div className="mt-4 grid grid-cols-3 gap-2 border-y border-slate-100 py-3 text-center text-xs">
          <div>
            <div className="font-mono-num font-bold text-rose-600">15%</div>
            <div className="text-[11px] text-slate-500">Mín. Saúde</div>
          </div>
          <div>
            <div className="font-mono-num font-bold text-amber-600">25%</div>
            <div className="text-[11px] text-slate-500">Mín. Educação</div>
          </div>
          <div>
            <div className="font-mono-num font-bold text-sky-700">54% RCL</div>
            <div className="text-[11px] text-slate-500">Teto Pessoal</div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="city-name-input"
              className="block text-xs font-semibold text-slate-700"
            >
              Nome do Município
            </label>
            <input
              id="city-name-input"
              type="text"
              maxLength={28}
              value={cityName}
              onChange={(e) => setCityName(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
              placeholder="Ex.: Nova Esperança"
            />
          </div>

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-sky-700 active:scale-[0.99]"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Iniciar Mandato</span>
          </button>
        </form>

        <div className="mt-4 text-center text-[11px] font-medium text-slate-400">
          Arrastar Mover · Scroll Zoom · Clique Construir · Espaço Avançar Mês
        </div>
      </div>
    </div>
  );
};

interface MandateEndModalProps {
  gameState: GameState;
  onRestart: () => void;
}

export const MandateEndModal: React.FC<MandateEndModalProps> = ({
  gameState,
  onRestart,
}) => {
  const {
    cityName,
    mandateEndReason,
    approval,
    chamberSupport,
    cash,
    fiscal,
    metrics,
    yearsApprovedByTce,
    tceViolations,
  } = gameState;

  const isImpeached = mandateEndReason === 'impeachment';
  const reelected = !isImpeached && approval >= 55 && yearsApprovedByTce >= 3 && fiscal.lrfStatus !== 'Excedido';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-8">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-xl ${
              isImpeached
                ? 'bg-rose-100 text-rose-600'
                : reelected
                  ? 'bg-emerald-100 text-emerald-600'
                  : 'bg-amber-100 text-amber-600'
            }`}
          >
            {isImpeached ? (
              <ShieldAlert className="h-6 w-6" />
            ) : reelected ? (
              <Award className="h-6 w-6" />
            ) : (
              <CheckCircle2 className="h-6 w-6" />
            )}
          </div>
          <div>
            <h2 className="font-display text-2xl font-extrabold text-slate-900">
              {isImpeached
                ? 'Mandato Interrompido'
                : reelected
                  ? 'Reeleição Conquistada!'
                  : 'Mandato Concluído'}
            </h2>
            <p className="text-xs font-medium text-slate-500">
              Prestação Final de Contas · Prefeitura de {cityName}
            </p>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          {isImpeached
            ? 'A perda de apoio na Câmara somada às infrações recorrentes apontadas pelo Tribunal de Contas resultou na cassação do mandato.'
            : reelected
              ? 'Sua gestão equilibrou expansão urbana, serviços públicos de qualidade e responsabilidade fiscal, conquistando a confiança da população e do TCE.'
              : 'Você completou os 4 anos de mandato. Avalie o equilíbrio entre investimentos de capital, custeio permanente e arrecadação própria para a próxima eleição.'}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-3">
          <div>
            <div className="text-slate-500">População Final</div>
            <div className="mt-0.5 font-mono-num text-base font-bold text-slate-900">
              {formatInt(metrics.population)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Caixa Final</div>
            <div
              className={`mt-0.5 font-mono-num text-base font-bold ${
                cash >= 0 ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              {formatCurrency(cash, true)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Aprovação</div>
            <div className="mt-0.5 font-mono-num text-base font-bold text-sky-700">
              {approval}%
            </div>
          </div>
          <div>
            <div className="text-slate-500">Pessoal / RCL</div>
            <div className="mt-0.5 font-mono-num text-base font-bold text-slate-900">
              {formatPct(fiscal.lrfPersonnelPct)} ({fiscal.lrfStatus})
            </div>
          </div>
          <div>
            <div className="text-slate-500">Contas TCE</div>
            <div className="mt-0.5 font-mono-num text-base font-bold text-slate-900">
              {yearsApprovedByTce}/4 anos OK
            </div>
          </div>
          <div>
            <div className="text-slate-500">Apoio Câmara</div>
            <div className="mt-0.5 font-mono-num text-base font-bold text-slate-900">
              {chamberSupport}% ({tceViolations} alertas)
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onRestart}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-sky-700"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Iniciar Novo Mandato</span>
        </button>
      </div>
    </div>
  );
};
