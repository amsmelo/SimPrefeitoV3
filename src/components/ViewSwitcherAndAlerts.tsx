import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  Info,
  Landmark,
  Map as MapIcon,
  ShieldAlert,
  X,
} from 'lucide-react';
import { ActiveBudgetDeadline } from '../engine/budgetCalendar';
import { ActiveView, AlertItem } from '../types/game';
import { MONTH_NAMES } from '../utils/format';

interface ViewSwitcherAndAlertsProps {
  activeView: ActiveView;
  alerts: AlertItem[];
  urgentDeadline: ActiveBudgetDeadline | null;
  onSwitchView: (view: ActiveView) => void;
  onMarkAlertsRead: () => void;
}

export const ViewSwitcherAndAlerts: React.FC<ViewSwitcherAndAlertsProps> = ({
  activeView,
  alerts,
  urgentDeadline,
  onSwitchView,
  onMarkAlertsRead,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const unreadCount = alerts.filter((a) => !a.read).length;
  const latestUrgent = alerts.find((a) => !a.read && (a.severity === 'danger' || a.severity === 'warning'));

  const toggleDrawer = () => {
    const next = !drawerOpen;
    setDrawerOpen(next);
    if (next && unreadCount > 0) {
      onMarkAlertsRead();
    }
  };

  return (
    <>
      {/* Floating Centered View Switcher + Alert Bell */}
      <div className="pointer-events-none fixed top-[58px] left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5 sm:top-[62px]">
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-md">
          <button
            type="button"
            onClick={() => onSwitchView('map')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'map'
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            <span>Mapa da Cidade</span>
          </button>

          <button
            type="button"
            onClick={() => onSwitchView('gabinete')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'gabinete'
                ? 'bg-sky-600 text-white'
                : urgentDeadline
                  ? urgentDeadline.severity === 'overdue'
                    ? 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                    : 'bg-amber-50 text-amber-900 hover:bg-amber-100'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Landmark className="h-3.5 w-3.5" />
            <span>Gabinete &amp; Planejamento</span>
            {urgentDeadline && (
              <span
                className={`ml-0.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                  activeView === 'gabinete'
                    ? 'bg-white/20 text-white'
                    : urgentDeadline.severity === 'overdue'
                      ? 'bg-rose-600 text-white'
                      : 'bg-amber-500 text-white'
                }`}
              >
                <CalendarClock className="h-2.5 w-2.5" />
                <span>
                  {urgentDeadline.severity === 'overdue'
                    ? 'Atraso'
                    : urgentDeadline.monthsRemaining === 0
                      ? 'Último mês'
                      : 'Prazo 1m'}
                </span>
              </span>
            )}
          </button>

          <span className="mx-0.5 h-5 w-px bg-slate-200" aria-hidden="true" />

          <button
            type="button"
            onClick={toggleDrawer}
            aria-label="Alertas do TCE e Câmara Municipal"
            className={`relative flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              drawerOpen
                ? 'bg-slate-900 text-white'
                : unreadCount > 0
                  ? 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Bell className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">TCE / Câmara</span>
            {unreadCount > 0 && (
              <span className="font-mono-num text-[11px] font-bold">({unreadCount})</span>
            )}
          </button>
        </div>

        {/* Dynamic urgent alert banner (clickable to open full TCE/Câmara drawer) */}
        {latestUrgent && !drawerOpen && (
          <button
            type="button"
            onClick={toggleDrawer}
            className={`pointer-events-auto flex max-w-[92vw] items-center gap-2 rounded-lg border px-3 py-1.5 text-left text-xs font-medium shadow-sm transition-colors ${
              latestUrgent.severity === 'danger'
                ? 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                : 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
            }`}
          >
            {latestUrgent.severity === 'danger' ? (
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">
              <strong>{latestUrgent.source}:</strong> {latestUrgent.title}
            </span>
          </button>
        )}
      </div>

      {/* Alert History Drawer */}
      {drawerOpen && (
        <div className="fixed top-[108px] right-3 left-3 z-40 mx-auto max-w-md rounded-xl border border-slate-200 bg-white shadow-xl sm:right-6 sm:left-auto sm:mx-0">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Notificações do TCE e Câmara Municipal
              </h3>
              <p className="text-[11px] text-slate-500">
                Pareceres fiscais, alertas da LRF e movimentações legislativas
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto px-4 py-2">
            {alerts.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                Nenhuma notificação registrada até o momento.
              </div>
            ) : (
              alerts.map((alert) => (
                <div key={alert.id} className="flex items-start gap-2.5 py-2.5">
                  <div className="mt-0.5 shrink-0">
                    {alert.severity === 'danger' ? (
                      <ShieldAlert className="h-4 w-4 text-rose-600" />
                    ) : alert.severity === 'warning' ? (
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                    ) : alert.severity === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Info className="h-4 w-4 text-sky-600" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-700">{alert.source}</span>
                      <span className="font-mono-num">
                        Ano {alert.year} · {MONTH_NAMES[alert.month - 1]}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-slate-900">{alert.title}</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{alert.message}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </>
  );
};
