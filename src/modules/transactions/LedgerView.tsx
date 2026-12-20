import React, { useMemo, useState } from 'react';
import { Check, Ban, History, Plus, Search, X } from 'lucide-react';
import type { LedgerEntry, LedgerStatus } from '../../core/types';
import type { SnapshotData } from '../../core/storage/db';
import { filterByWorkspace } from '../../core/ledger/ledger';
import { formatMoney } from '../../core/money/money';
import { GlassPanel, LK_ENTRY_TYPE_LABELS, LK_STATUS_LABELS, SectionHeader } from '../../ui/components/GlassPanel';

interface LedgerViewProps {
  data: SnapshotData;
  masked: boolean;
  onQuickAdd: () => void;
  onConfirmEntry: (entry: LedgerEntry) => Promise<void>;
  onCancelEntry: (entry: LedgerEntry, reason: string) => Promise<void>;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  data,
  masked,
  onQuickAdd,
  onConfirmEntry,
  onCancelEntry,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LedgerStatus>('all');
  const [currencyFilter, setCurrencyFilter] = useState<'all' | string>('all');
  const [historyEntry, setHistoryEntry] = useState<LedgerEntry | null>(null);
  const [cancelTarget, setCancelTarget] = useState<LedgerEntry | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const wsName = (id: string) => data.workspaces.find((w) => w.id === id)?.name ?? id;
  const accName = (id: string) => data.accounts.find((a) => a.id === id)?.name ?? id;

  const filtered = useMemo(() => {
    const base = filterByWorkspace(data.ledgerEntries, data.settings.activeWorkspaceId);
    const q = search.trim().toLowerCase();
    return base.filter((e) => {
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (currencyFilter !== 'all' && e.currency !== currencyFilter) return false;
      if (q) {
        const hit =
          e.description.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          (e.counterparty ?? '').toLowerCase().includes(q) ||
          LK_ENTRY_TYPE_LABELS[e.type]?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [data.ledgerEntries, data.settings.activeWorkspaceId, search, statusFilter, currencyFilter]);

  return (
    <div>
      <SectionHeader
        title="Grand Livre unifié"
        subtitle="Aucune opération confirmée n’est supprimée silencieusement : toute annulation reste traçable."
        action={
          <button
            type="button"
            onClick={onQuickAdd}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-semibold text-white transition whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Nouvelle opération
          </button>
        }
      />

      <GlassPanel className="p-4 mb-5">
        <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <label htmlFor="ledger-search" className="sr-only">
              Filtrer le Grand Livre
            </label>
            <input
              id="ledger-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Description, catégorie, tiers..."
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/70 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-0.5 rounded-lg bg-slate-900/5 dark:bg-white/10">
              {(['all', 'confirmed', 'pending', 'planned', 'cancelled'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition whitespace-nowrap cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {st === 'all' ? 'Toutes' : LK_STATUS_LABELS[st].label}
                </button>
              ))}
            </div>
            <select
              aria-label="Filtrer par devise"
              value={currencyFilter}
              onChange={(e) => setCurrencyFilter(e.target.value)}
              className="rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/70 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              <option value="all">Toutes devises</option>
              {data.currencies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
        </div>
      </GlassPanel>

      <GlassPanel className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-900/10 dark:border-white/10 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Opération & espace</th>
                <th className="py-3 px-4">Nature</th>
                <th className="py-3 px-4">Compte</th>
                <th className="py-3 px-4">Statut</th>
                <th className="py-3 px-4 text-right">Montant</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/5 dark:divide-white/5 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Aucune écriture ne correspond aux critères sélectionnés.
                  </td>
                </tr>
              ) : (
                filtered.map((e) => {
                  const st = LK_STATUS_LABELS[e.status];
                  const isIn = e.type === 'income' || e.type === 'sale_payment' || e.type === 'loan_received' || e.type === 'repayment_in';
                  return (
                    <tr key={e.id} className="hover:bg-slate-900/[0.02] dark:hover:bg-white/[0.03] transition">
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {e.date}
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {e.description}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {wsName(e.workspaceId)} · {e.category}
                          {e.counterparty ? ` · ${e.counterparty}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {LK_ENTRY_TYPE_LABELS[e.type]}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {accName(e.accountId)}
                        {e.targetAccountId ? ` → ${accName(e.targetAccountId)}` : ''}
                      </td>
                      <td className={`py-3 px-4 text-xs font-medium whitespace-nowrap ${st.colorClass}`}>
                        {st.label}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            e.status === 'cancelled'
                              ? 'text-slate-400 line-through'
                              : isIn
                                ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                : e.type === 'transfer' || e.type === 'savings_allocation'
                                  ? 'text-slate-700 dark:text-slate-300 font-medium'
                                  : 'text-rose-700 dark:text-rose-400 font-semibold'
                          }
                        >
                          {formatMoney(
                            isIn ? e.amountMinor : e.type === 'transfer' || e.type === 'savings_allocation' ? e.amountMinor : -e.amountMinor,
                            e.currency,
                            data.currencies,
                            { signed: isIn, masked }
                          )}
                        </span>
                        {(e.interestMinor ?? 0) > 0 && (
                          <div className="text-[11px] text-slate-500">
                            Intérêt : {formatMoney(e.interestMinor ?? 0, e.currency, data.currencies, { masked })}
                          </div>
                        )}
                        {(e.feeMinor ?? 0) > 0 && (
                          <div className="text-[11px] text-slate-500">
                            Frais : {formatMoney(e.feeMinor ?? 0, e.currency, data.currencies, { masked })}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {(e.status === 'pending' || e.status === 'planned') && (
                            <button
                              type="button"
                              aria-label={`Confirmer ${e.description}`}
                              title="Confirmer"
                              onClick={() => void onConfirmEntry(e)}
                              className="p-1.5 rounded-lg text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                          )}
                          {e.status !== 'cancelled' && (
                            <button
                              type="button"
                              aria-label={`Annuler ${e.description}`}
                              title="Annulation traçable"
                              onClick={() => {
                                setCancelTarget(e);
                                setCancelReason('');
                              }}
                              className="p-1.5 rounded-lg text-rose-700 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`Historique de ${e.description}`}
                            title="Historique"
                            onClick={() => setHistoryEntry(e)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <History className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </GlassPanel>

      {historyEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="lk-glass-strong rounded-2xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Historique d’audit
              </h3>
              <button type="button" aria-label="Fermer" onClick={() => setHistoryEntry(null)} className="p-1.5 rounded-lg hover:bg-slate-900/5 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              {historyEntry.description} · ID {historyEntry.id}
            </p>
            <ul className="divide-y divide-slate-900/10 dark:divide-white/10 text-xs">
              {historyEntry.history.map((h, i) => (
                <li key={i} className="py-2">
                  <span className="font-medium text-slate-900 dark:text-slate-100">{h.action}</span>
                  <span className="text-slate-500 ml-2 font-mono">{h.at.slice(0, 16).replace('T', ' ')}</span>
                  <p className="text-slate-600 dark:text-slate-400 mt-0.5">{h.note}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="lk-glass-strong rounded-2xl max-w-md w-full p-6">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Annulation traçable
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
              L’opération <strong>« {cancelTarget.description} »</strong> restera visible dans le Grand Livre avec le statut Annulée et ne modifiera plus les soldes.
            </p>
            <label className="block mt-4">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Motif de l’annulation</span>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="ex. Doublon, erreur de saisie..."
                className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2 mt-5">
              <button type="button" onClick={() => setCancelTarget(null)} className="px-4 py-2 text-sm text-slate-600 dark:text-slate-300 cursor-pointer">
                Retour
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onCancelEntry(cancelTarget, cancelReason.trim() || 'Annulation manuelle');
                  setCancelTarget(null);
                }}
                className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-sm font-medium cursor-pointer"
              >
                Confirmer l’annulation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
