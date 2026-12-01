import React from 'react';
import { BookOpen, Check, Lightbulb, X } from 'lucide-react';
import { GabineteTutorial } from '../data/gabineteTips';

interface ContextualTipBannerProps {
  tutorial: GabineteTutorial;
  isFirstVisit: boolean;
  onDismiss: () => void;
}

export const ContextualTipBanner: React.FC<ContextualTipBannerProps> = ({
  tutorial,
  isFirstVisit,
  onDismiss,
}) => {
  return (
    <section
      aria-label={`Dica de jogo: ${tutorial.title}`}
      className="mt-5 rounded-xl border border-sky-200 bg-sky-50/85 p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-600 text-white">
            <Lightbulb className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-sky-700">
              <span>{tutorial.kicker}</span>
              {isFirstVisit && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-sky-600">Primeiro acesso</span>
                </>
              )}
            </div>
            <h3 className="mt-0.5 font-display text-base font-bold text-slate-900">
              {tutorial.title}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
              {tutorial.summary}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fechar dica"
          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-sky-100 hover:text-slate-700 shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {tutorial.points.map((point) => (
          <div
            key={point.label}
            className="rounded-lg border border-sky-100 bg-white p-3"
          >
            <div className="text-xs font-bold text-slate-900">{point.label}</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">{point.text}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-3 border-t border-sky-200/80 pt-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2 text-xs text-slate-700">
          <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-700" />
          <span>
            <strong className="font-semibold text-slate-900">Impacto fiscal:</strong>{' '}
            {tutorial.fiscalRule}
          </span>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
        >
          <Check className="h-3.5 w-3.5" />
          <span>{isFirstVisit ? 'Entendi, não mostrar novamente' : 'Fechar dica'}</span>
        </button>
      </div>
    </section>
  );
};
