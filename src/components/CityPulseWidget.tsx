import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Landmark,
  Megaphone,
  MessageSquare,
  ThumbsDown,
  ThumbsUp,
  Users,
  X,
} from 'lucide-react';
import { getChamberClimate } from '../engine/cityPulseEngine';
import { GameState, PulseCategory } from '../types/game';
import { MONTH_NAMES } from '../utils/format';

interface CityPulseWidgetProps {
  gameState: GameState;
}

export const CityPulseWidget: React.FC<CityPulseWidgetProps> = ({ gameState }) => {
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState<'all' | PulseCategory>('all');
  const [tickerIdx, setTickerIdx] = useState(0);

  const feed = gameState.pulseFeed;
  const recentPool = feed.slice(0, 6);

  useEffect(() => {
    setTickerIdx(0);
  }, [feed[0]?.id]);

  useEffect(() => {
    if (expanded || recentPool.length <= 1) return;
    const timer = window.setInterval(() => {
      setTickerIdx((prev) => (prev + 1) % recentPool.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [expanded, recentPool.length]);

  const currentItem = recentPool[tickerIdx % Math.max(1, recentPool.length)] ?? feed[0];
  const climateInfo = getChamberClimate(
    gameState.chamberSupport,
    gameState.approval,
    gameState.tceViolations
  );

  const filteredFeed =
    filter === 'all' ? feed : feed.filter((item) => item.category === filter);

  const climateTextColor =
    climateInfo.tone === 'emerald'
      ? 'text-emerald-700'
      : climateInfo.tone === 'sky'
        ? 'text-sky-700'
        : climateInfo.tone === 'amber'
          ? 'text-amber-700'
          : 'text-rose-700';

  const climateBgBar =
    climateInfo.tone === 'emerald'
      ? 'bg-emerald-50 border-emerald-200'
      : climateInfo.tone === 'sky'
        ? 'bg-sky-50 border-sky-200'
        : climateInfo.tone === 'amber'
          ? 'bg-amber-50 border-amber-200'
          : 'bg-rose-50 border-rose-200';

  return (
    <div className="pointer-events-auto flex flex-col items-start gap-2">
      {/* Compact Live Ticker Bar (always accessible on Map) */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="group flex w-[260px] max-w-[82vw] flex-col rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-left shadow-sm backdrop-blur-xs transition-colors hover:border-sky-300 hover:bg-white sm:w-[320px]"
      >
        <div className="flex w-full items-center justify-between gap-2 text-[11px]">
          <div className="flex min-w-0 items-center gap-1.5 font-semibold text-slate-800">
            <Megaphone className="h-3.5 w-3.5 shrink-0 text-sky-600" />
            <span className="truncate">Pulso da Cidade &amp; Plenário</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className={`font-semibold ${climateTextColor} hidden sm:inline`}>
              {climateInfo.climate}
            </span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            )}
          </div>
        </div>

        {currentItem && !expanded && (
          <div className="mt-1 flex items-start gap-1.5 text-[11px] leading-snug text-slate-600">
            {currentItem.category === 'plenario' ? (
              <Landmark className="mt-0.5 h-3 w-3 shrink-0 text-indigo-600" />
            ) : (
              <Users className="mt-0.5 h-3 w-3 shrink-0 text-sky-600" />
            )}
            <span className="line-clamp-2">
              <strong className="text-slate-800">{currentItem.speaker}:</strong> “{currentItem.message}”
            </span>
          </div>
        )}
      </button>

      {/* Expandable Full Feed Panel */}
      {expanded && (
        <div className="w-[310px] max-w-[90vw] rounded-xl border border-slate-200 bg-white shadow-xl sm:w-[380px]">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Pulso da Cidade &amp; Plenário
              </h3>
              <p className="text-[11px] text-slate-500">
                Opinião dos bairros e reações dos vereadores a cada mês
              </p>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="Fechar painel do Pulso da Cidade"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Legislative Climate Thermometer */}
          <div className="px-3.5 pt-3">
            <div className={`rounded-lg border px-3 py-2 ${climateBgBar}`}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-slate-900">
                  <Landmark className={`h-3.5 w-3.5 shrink-0 ${climateTextColor}`} />
                  <span>Clima na Câmara:</span>
                  <span className={climateTextColor}>{climateInfo.climate}</span>
                </div>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-slate-600">{climateInfo.summary}</p>
              <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-600">
                <span>
                  Câmara <strong className="font-mono-num text-slate-900">{gameState.chamberSupport}%</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Aprovação <strong className="font-mono-num text-slate-900">{gameState.approval}%</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Infrações TCE{' '}
                  <strong className="font-mono-num text-slate-900">{gameState.tceViolations}</strong>
                </span>
              </div>
            </div>

            {/* Segmented Filter Controls */}
            <div className="mt-2.5 flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'all', label: 'Tudo' },
                  { id: 'rua', label: 'Voz das Ruas' },
                  { id: 'plenario', label: 'Plenário' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`flex-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    filter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Chronological Feed */}
          <div className="mt-2 max-h-64 divide-y divide-slate-100 overflow-y-auto px-3.5 pb-3 sm:max-h-72">
            {filteredFeed.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                Nenhuma manifestação registrada nesta categoria ainda.
              </div>
            ) : (
              filteredFeed.map((item) => (
                <div key={item.id} className="flex items-start gap-2.5 py-2.5">
                  <div className="mt-0.5 shrink-0">
                    {item.sentiment === 'positive' ? (
                      <ThumbsUp className="h-3.5 w-3.5 text-emerald-600" />
                    ) : item.sentiment === 'negative' ? (
                      <ThumbsDown className="h-3.5 w-3.5 text-rose-600" />
                    ) : (
                      <MessageSquare className="h-3.5 w-3.5 text-sky-600" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500">
                      <span className="font-bold text-slate-800">{item.speaker}</span>
                      <span className="font-mono-num">
                        A{item.year}/{MONTH_NAMES[item.month - 1]}
                      </span>
                    </div>
                    <div className="text-[10px] font-medium text-slate-500">
                      {item.category === 'plenario' ? 'Câmara Municipal' : 'Ruas e Bairros'} ·{' '}
                      {item.roleTag}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">
                      “{item.message}”
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
