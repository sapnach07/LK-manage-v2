import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileDown, Printer, Lock, RotateCcw } from 'lucide-react';
import type { FinancialClosing } from '../../core/types';
import type { SnapshotData } from '../../core/storage/db';
import {
  computeFinancialSummaryByCurrency,
  filterByWorkspace,
  filterEntriesByDateRange,
  generateId,
} from '../../core/ledger/ledger';
import { exportBackupJSON, exportLedgerCSV, exportLedgerExcel } from '../../core/backup/backup';
import { formatMoney } from '../../core/money/money';
import { GlassPanel, SectionHeader } from '../../ui/components/GlassPanel';

interface ReportsClosingsViewProps {
  data: SnapshotData;
  masked: boolean;
  onCreateClosing: (closing: FinancialClosing) => Promise<void>;
  onReopenClosing: (closing: FinancialClosing, reason: string) => Promise<void>;
  onDataChanged: () => Promise<void>;
}

export const ReportsClosingsView: React.FC<ReportsClosingsViewProps> = ({
  data,
  masked,
  onCreateClosing,
  onReopenClosing,
  onDataChanged,
}) => {
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [closingType, setClosingType] = useState<FinancialClosing['periodType']>('monthly');
  const [reopenReason, setReopenReason] = useState('');
  const [reopenTarget, setReopenTarget] = useState<FinancialClosing | null>(null);

  const wsId = data.settings.activeWorkspaceId;
  const wsAccounts = useMemo(() => filterByWorkspace(data.accounts, wsId), [data.accounts, wsId]);
  const wsEntries = useMemo(() => filterByWorkspace(data.ledgerEntries, wsId), [data.ledgerEntries, wsId]);
  const periodEntries = useMemo(() => filterEntriesByDateRange(wsEntries, startDate, endDate), [wsEntries, startDate, endDate]);
  const wsDebts = useMemo(() => filterByWorkspace(data.debts, wsId), [data.debts, wsId]);
  const wsGoals = useMemo(() => filterByWorkspace(data.savingsGoals, wsId), [data.savingsGoals, wsId]);

  const summaries = useMemo(
    () =>
      computeFinancialSummaryByCurrency({
        accounts: wsAccounts,
        entries: wsEntries,
        periodEntries,
        debts: wsDebts,
        savingsGoals: wsGoals,
      }),
    [wsAccounts, wsEntries, periodEntries, wsDebts, wsGoals]
  );

  const wsNameMap = useMemo(() => Object.fromEntries(data.workspaces.map((w) => [w.id, w.name])), [data.workspaces]);
  const accNameMap = useMemo(() => Object.fromEntries(data.accounts.map((a) => [a.id, a.name])), [data.accounts]);

  const handleClosePeriod = async () => {
    const totalsByCurrency: FinancialClosing['totalsByCurrency'] = {};
    for (const [cur, s] of Object.entries(summaries)) {
      totalsByCurrency[cur] = {
        cashMinor: s.cashMinor,
        incomeMinor: s.incomeMinor + s.interestIncomeMinor,
        expenseMinor: s.expenseMinor + s.feesMinor + s.interestExpenseMinor,
        netResultMinor: s.netResultMinor,
        entriesCount: periodEntries.filter((e) => e.currency === cur && e.status === 'confirmed').length,
      };
    }
    const closing: FinancialClosing = {
      id: generateId('cls'),
      workspaceId: wsId,
      periodType: closingType,
      periodLabel: `${startDate} → ${endDate}`,
      startDate,
      endDate,
      totalsByCurrency,
      status: 'closed',
      closedAt: new Date().toISOString(),
    };
    await onCreateClosing(closing);
  };

  return (
    <div>
      <SectionHeader
        title="Rapports, exports & clôtures"
        subtitle="Distinction claire entre Trésorerie, Revenus, Dépenses, Dettes, Créances et Résultats."
        action={
          <>
            <button
              type="button"
              onClick={() => exportLedgerCSV(periodEntries, data.currencies, wsNameMap, accNameMap)}
              className="no-print inline-flex items-center gap-1.5 rounded-xl lk-glass px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={() => exportLedgerExcel(periodEntries, data.currencies, wsNameMap, accNameMap)}
              className="no-print inline-flex items-center gap-1.5 rounded-xl lk-glass px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={async () => {
                await exportBackupJSON(data, { reason: 'manual' });
                await onDataChanged();
              }}
              className="no-print inline-flex items-center gap-1.5 rounded-xl lk-glass px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" /> JSON
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" /> PDF
            </button>
          </>
        }
      />

      <GlassPanel className="p-5 mb-5">
        <div className="flex flex-wrap items-end gap-4">
          <label className="block">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Du</span>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1 block rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Au</span>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="mt-1 block rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Périodicité clôture</span>
            <select value={closingType} onChange={(e) => setClosingType(e.target.value as FinancialClosing['periodType'])} className="mt-1 block rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
              <option value="daily">Journalière</option>
              <option value="monthly">Mensuelle</option>
              <option value="quarterly">Trimestrielle</option>
              <option value="annual">Annuelle</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => void handleClosePeriod()}
            className="no-print inline-flex items-center gap-1.5 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-800/80 px-4 py-2 text-sm font-medium text-slate-900 dark:text-white cursor-pointer"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            Clôturer la période
          </button>
        </div>
      </GlassPanel>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        {Object.values(summaries).length === 0 ? (
          <GlassPanel className="p-8 text-center lg:col-span-2 space-y-1.5">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Données insuffisantes</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aucune opération ni aucun compte n’est encore enregistré sur cette période.
            </p>
          </GlassPanel>
        ) : (
        Object.values(summaries).map((s) => (
          <GlassPanel key={s.currency} className="p-5">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
              Synthèse {s.currency} ({startDate} → {endDate})
            </h3>
            <dl className="divide-y divide-slate-900/10 dark:divide-white/10 text-sm">
              <div className="py-2 flex justify-between"><dt className="text-slate-600 dark:text-slate-400">Trésorerie disponible</dt><dd className="font-mono font-semibold">{formatMoney(s.cashMinor, s.currency, data.currencies, { masked })}</dd></div>
              <div className="py-2 flex justify-between"><dt className="text-slate-600 dark:text-slate-400">Revenus (incl. intérêts reçus)</dt><dd className="font-mono text-emerald-700 dark:text-emerald-400">{formatMoney(s.incomeMinor + s.interestIncomeMinor, s.currency, data.currencies, { masked })}</dd></div>
              <div className="py-2 flex justify-between"><dt className="text-slate-600 dark:text-slate-400">Dépenses, frais & intérêts versés</dt><dd className="font-mono text-rose-700 dark:text-rose-400">{formatMoney(s.expenseMinor + s.feesMinor + s.interestExpenseMinor, s.currency, data.currencies, { masked })}</dd></div>
              <div className="py-2 flex justify-between font-semibold"><dt>Résultat net de la période</dt><dd className="font-mono">{formatMoney(s.netResultMinor, s.currency, data.currencies, { signed: true, masked })}</dd></div>
              <div className="py-2 flex justify-between"><dt className="text-slate-600 dark:text-slate-400">Créances à récupérer</dt><dd className="font-mono text-sky-700 dark:text-sky-400">{formatMoney(s.receivablesMinor, s.currency, data.currencies, { masked })}</dd></div>
              <div className="py-2 flex justify-between"><dt className="text-slate-600 dark:text-slate-400">Dettes à rembourser</dt><dd className="font-mono text-amber-700 dark:text-amber-400">{formatMoney(s.payablesMinor, s.currency, data.currencies, { masked })}</dd></div>
            </dl>
          </GlassPanel>
        ))
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <GlassPanel className="p-5">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
            Historique des clôtures
          </h3>
          {data.closings.length === 0 ? (
            <p className="text-sm text-slate-500">Aucune clôture enregistrée.</p>
          ) : (
            <ul className="divide-y divide-slate-900/10 dark:divide-white/10 text-xs">
              {data.closings.map((c) => (
                <li key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {c.periodLabel} · {c.periodType}
                    </p>
                    <p className="text-slate-500">
                      {c.status === 'closed' ? 'Clôturée' : `Réouverte (${c.reopenReason ?? '—'})`} · {c.closedAt.slice(0, 10)}
                    </p>
                  </div>
                  {c.status === 'closed' && (
                    <button type="button" onClick={() => setReopenTarget(c)} className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
                      <RotateCcw className="h-3.5 w-3.5" /> Réouvrir
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>

        <GlassPanel className="p-5">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
            Journal d’audit récent
          </h3>
          <ul className="divide-y divide-slate-900/10 dark:divide-white/10 text-xs max-h-64 overflow-y-auto">
            {data.auditLog.slice(0, 20).map((a) => (
              <li key={a.id} className="py-2">
                <span className="font-medium text-slate-900 dark:text-slate-100">{a.action}</span>
                <span className="font-mono text-slate-400 ml-2">{a.at.slice(0, 16).replace('T', ' ')}</span>
                <p className="text-slate-500 mt-0.5">{a.details}</p>
              </li>
            ))}
          </ul>
        </GlassPanel>
      </div>

      {reopenTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="lk-glass-strong rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Réouverture contrôlée — {reopenTarget.periodLabel}
            </h3>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Justification obligatoire</span>
              <input required value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} placeholder="ex. Correction pièce justificative" className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReopenTarget(null)} className="px-4 py-2 text-sm text-slate-600 cursor-pointer">Annuler</button>
              <button
                type="button"
                disabled={!reopenReason.trim()}
                onClick={async () => {
                  await onReopenClosing(reopenTarget, reopenReason.trim());
                  setReopenTarget(null);
                  setReopenReason('');
                }}
                className="px-4 py-2 rounded-xl bg-blue-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
              >
                Confirmer la réouverture
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
