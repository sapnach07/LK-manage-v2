import React, { useMemo, useState } from 'react';
import { Calendar as CalIcon, Check, Ban, Plus } from 'lucide-react';
import type { CalendarEventItem } from '../../core/types';
import type { SnapshotData } from '../../core/storage/db';
import { filterByWorkspace, generateId } from '../../core/ledger/ledger';
import { formatMoney, getCurrencyMeta, parseToMinor } from '../../core/money/money';
import { GlassPanel, SectionHeader } from '../../ui/components/GlassPanel';

interface CalendarViewProps {
  data: SnapshotData;
  masked: boolean;
  onAddEvent: (ev: CalendarEventItem) => Promise<void>;
  onUpdateStatus: (ev: CalendarEventItem, status: CalendarEventItem['status']) => Promise<void>;
}

const KIND_LABELS: Record<CalendarEventItem['kind'], string> = {
  deadline: 'Échéance',
  repayment: 'Remboursement',
  expected_income: 'Revenu attendu',
  planned_expense: 'Dépense prévue',
  subscription: 'Abonnement',
  goal: 'Objectif',
  note: 'Rappel',
};

export const CalendarView: React.FC<CalendarViewProps> = ({ data, masked, onAddEvent, onUpdateStatus }) => {
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<CalendarEventItem['kind']>('planned_expense');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [amountStr, setAmountStr] = useState('');
  const [currency, setCurrency] = useState('USD');

  const defaultWs =
    data.settings.activeWorkspaceId === 'consolidated' ? data.workspaces[0]?.id ?? 'ws_personal' : data.settings.activeWorkspaceId;

  const events = useMemo(
    () => filterByWorkspace(data.calendarEvents, data.settings.activeWorkspaceId),
    [data.calendarEvents, data.settings.activeWorkspaceId]
  );

  return (
    <div>
      <SectionHeader
        title="Calendrier financier unifié"
        subtitle="Une échéance planifiée ne devient jamais automatiquement une opération confirmée."
      />

      <GlassPanel className="p-5 mb-5">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!title.trim()) return;
            const meta = getCurrencyMeta(currency, data.currencies);
            const amt = amountStr ? parseToMinor(amountStr, meta.decimals) : undefined;
            await onAddEvent({
              id: generateId('ev'),
              workspaceId: defaultWs,
              title: title.trim(),
              kind,
              date,
              amountMinor: amt && amt > 0 ? amt : undefined,
              currency: amt && amt > 0 ? currency : undefined,
              status: 'scheduled',
              createdAt: new Date().toISOString(),
            });
            setTitle('');
            setAmountStr('');
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3"
        >
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titre de l’échéance" className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm lg:col-span-2" />
          <select value={kind} onChange={(e) => setKind(e.target.value as CalendarEventItem['kind'])} className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
            {Object.entries(KIND_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
          <div className="flex gap-1.5">
            <input type="text" inputMode="decimal" value={amountStr} onChange={(e) => setAmountStr(e.target.value)} placeholder="Montant" className="flex-1 min-w-0 font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2.5 py-2 text-sm" />
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2 py-2 text-xs">
              {data.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
            </select>
          </div>
          <button type="submit" className="rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium px-4 py-2 cursor-pointer inline-flex items-center justify-center gap-1.5">
            <Plus className="h-4 w-4" /> Planifier
          </button>
        </form>
      </GlassPanel>

      <GlassPanel className="overflow-hidden">
        {events.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            <CalIcon className="h-7 w-7 mx-auto mb-2 opacity-60" />
            Aucun événement financier planifié.
          </div>
        ) : (
          <ul className="divide-y divide-slate-900/10 dark:divide-white/10">
            {events.map((ev) => (
              <li key={ev.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className={`text-sm font-semibold ${ev.status === 'cancelled' ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                    {ev.title}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {ev.date} · {KIND_LABELS[ev.kind]} · {ev.status === 'scheduled' ? 'Planifiée' : ev.status === 'completed' ? 'Traitée' : 'Annulée'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {ev.amountMinor && ev.currency && (
                    <span className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {formatMoney(ev.amountMinor, ev.currency, data.currencies, { masked })}
                    </span>
                  )}
                  {ev.status === 'scheduled' && (
                    <div className="flex items-center gap-1">
                      <button type="button" aria-label={`Marquer ${ev.title} comme traité`} onClick={() => void onUpdateStatus(ev, 'completed')} className="p-1.5 rounded-lg text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer">
                        <Check className="h-4 w-4" />
                      </button>
                      <button type="button" aria-label={`Annuler ${ev.title}`} onClick={() => void onUpdateStatus(ev, 'cancelled')} className="p-1.5 rounded-lg text-rose-700 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer">
                        <Ban className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </GlassPanel>
    </div>
  );
};
