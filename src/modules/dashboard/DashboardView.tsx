import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  AlertTriangle,
} from 'lucide-react';
import type { DashboardWidgetConfig } from '../../core/types';
import type { SnapshotData } from '../../core/storage/db';
import {
  computeBusinessPnLByCurrency,
  computeDebtPosition,
  computeFinancialSummaryByCurrency,
  filterByWorkspace,
  filterEntriesByDateRange,
} from '../../core/ledger/ledger';
import { formatMoney, minorToDecimalNumber, getCurrencyMeta } from '../../core/money/money';
import { GlassPanel, LK_ENTRY_TYPE_LABELS, LK_STATUS_LABELS, SectionHeader } from '../../ui/components/GlassPanel';

type PeriodKey = 'day' | 'week' | 'month' | 'quarter' | 'semester' | 'year' | 'all';

interface DashboardViewProps {
  data: SnapshotData;
  masked: boolean;
  onQuickAdd: () => void;
  onNavigate: (view: string) => void;
  onUpdateWidgets: (widgets: DashboardWidgetConfig[]) => Promise<void>;
}

const PERIOD_LABELS: Record<PeriodKey, string> = {
  day: 'Jour',
  week: 'Semaine',
  month: 'Mois',
  quarter: 'Trim.',
  semester: 'Sem.',
  year: 'Année',
  all: 'Tout',
};

const WIDGET_NAMES: Record<string, string> = {
  kpis: 'Indicateurs clés',
  cashflow_chart: 'Évolution des flux',
  recent_ledger: 'Dernières opérations',
  deadlines: 'Échéances à venir',
  budgets_snapshot: 'Budgets suivis',
  debts_snapshot: 'Dettes & créances',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  masked,
  onQuickAdd,
  onNavigate,
  onUpdateWidgets,
}) => {
  const [period, setPeriod] = useState<PeriodKey>('month');
  const [chartCurrency, setChartCurrency] = useState<string>('USD');
  const [editingWidgets, setEditingWidgets] = useState(false);

  const wsId = data.settings.activeWorkspaceId;
  const activeWs = data.workspaces.find((w) => w.id === wsId);

  const startDate = useMemo(() => {
    const d = new Date();
    if (period === 'all') return undefined;
    if (period === 'day') return d.toISOString().slice(0, 10);
    if (period === 'week') d.setDate(d.getDate() - 7);
    if (period === 'month') d.setDate(d.getDate() - 30);
    if (period === 'quarter') d.setDate(d.getDate() - 90);
    if (period === 'semester') d.setDate(d.getDate() - 180);
    if (period === 'year') d.setDate(d.getDate() - 365);
    return d.toISOString().slice(0, 10);
  }, [period]);

  const wsAccounts = useMemo(() => filterByWorkspace(data.accounts, wsId), [data.accounts, wsId]);
  const wsEntries = useMemo(() => filterByWorkspace(data.ledgerEntries, wsId), [data.ledgerEntries, wsId]);
  const periodEntries = useMemo(() => filterEntriesByDateRange(wsEntries, startDate), [wsEntries, startDate]);
  const wsDebts = useMemo(() => filterByWorkspace(data.debts, wsId), [data.debts, wsId]);
  const wsSavings = useMemo(() => filterByWorkspace(data.savingsGoals, wsId), [data.savingsGoals, wsId]);
  const wsSales = useMemo(() => filterByWorkspace(data.sales, wsId), [data.sales, wsId]);
  const wsBudgets = useMemo(() => filterByWorkspace(data.budgets, wsId), [data.budgets, wsId]);
  const wsEvents = useMemo(
    () => filterByWorkspace(data.calendarEvents, wsId).filter((e) => e.status === 'scheduled'),
    [data.calendarEvents, wsId]
  );

  const summaries = useMemo(
    () =>
      computeFinancialSummaryByCurrency({
        accounts: wsAccounts,
        entries: wsEntries,
        periodEntries,
        debts: wsDebts,
        savingsGoals: wsSavings,
      }),
    [wsAccounts, wsEntries, periodEntries, wsDebts, wsSavings]
  );

  const businessWorkspaceIds = useMemo(
    () => new Set(data.workspaces.filter((w) => w.type === 'business').map((w) => w.id)),
    [data.workspaces]
  );

  const businessPnL = useMemo(() => {
    const bizEntries = periodEntries.filter((e) => businessWorkspaceIds.has(e.workspaceId));
    return computeBusinessPnLByCurrency(wsSales, bizEntries);
  }, [wsSales, periodEntries, businessWorkspaceIds]);

  const currencyList = useMemo(() => {
    const keys = Object.keys(summaries).filter((k) => {
      const s = summaries[k];
      return s.cashMinor !== 0 || s.incomeMinor !== 0 || s.expenseMinor !== 0 || s.receivablesMinor !== 0 || s.payablesMinor !== 0;
    });
    return keys.length > 0 ? keys.sort((a, b) => (a === 'USD' ? -1 : b === 'USD' ? 1 : a.localeCompare(b))) : ['USD'];
  }, [summaries]);

  const chartData = useMemo(() => {
    const curMeta = getCurrencyMeta(chartCurrency, data.currencies);
    const byDate: Record<string, { date: string; revenus: number; depenses: number }> = {};
    for (const e of periodEntries) {
      if (e.status !== 'confirmed' || e.currency !== chartCurrency) continue;
      if (!byDate[e.date]) {
        byDate[e.date] = { date: e.date.slice(5), revenus: 0, depenses: 0 };
      }
      if (e.type === 'income' || e.type === 'sale_payment') {
        byDate[e.date].revenus += minorToDecimalNumber(e.amountMinor, curMeta.decimals);
      } else if (e.type === 'expense' || e.type === 'purchase_payment' || e.type === 'fee') {
        byDate[e.date].depenses += minorToDecimalNumber(e.amountMinor + (e.feeMinor ?? 0), curMeta.decimals);
      }
    }
    return Object.entries(byDate)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, val]) => val);
  }, [periodEntries, chartCurrency, data.currencies]);

  const orderedWidgets = useMemo(
    () => [...data.settings.widgets].sort((a, b) => a.order - b.order),
    [data.settings.widgets]
  );

  const moveWidget = async (id: string, dir: -1 | 1) => {
    const list = [...orderedWidgets];
    const idx = list.findIndex((w) => w.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    await onUpdateWidgets(list.map((w, i) => ({ ...w, order: i })));
  };

  const toggleWidgetVis = async (id: string) => {
    await onUpdateWidgets(
      orderedWidgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w))
    );
  };

  const toggleWidgetSpan = async (id: string) => {
    await onUpdateWidgets(
      orderedWidgets.map((w) => (w.id === id ? { ...w, span: w.span === 2 ? 1 : 2 } : w))
    );
  };

  const renderWidgetBody = (widgetId: string) => {
    switch (widgetId) {
      case 'kpis':
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {wsId === 'consolidated'
                  ? 'Vue consolidée · Devises strictement séparées'
                  : `Espace : ${activeWs?.name ?? ''} · Devises séparées`}
              </span>
              {Object.values(summaries).reduce((acc, item) => acc + item.pendingCount, 0) > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('ledger')}
                  className="text-amber-700 dark:text-amber-400 font-medium hover:underline cursor-pointer"
                >
                  {Object.values(summaries).reduce((acc, item) => acc + item.pendingCount, 0)} opération(s) en attente à valider
                </button>
              )}
            </div>

            {wsAccounts.length === 0 && wsEntries.length === 0 && wsDebts.length === 0 && (
              <GlassPanel className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Aucune opération enregistrée
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    Votre base locale est vierge et ne contient aucune donnée fictive. Créez votre premier compte ou caisse pour commencer le suivi réel.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onNavigate('accounts')}
                    className="rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                  >
                    Créer mon premier compte
                  </button>
                  <button
                    type="button"
                    onClick={onQuickAdd}
                    className="rounded-xl border border-slate-900/15 dark:border-white/15 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap"
                  >
                    Ajouter une opération
                  </button>
                </div>
              </GlassPanel>
            )}

            {currencyList.map((cur) => {
              const s = summaries[cur] ?? {
                currency: cur,
                cashMinor: 0,
                reservedSavingsMinor: 0,
                incomeMinor: 0,
                expenseMinor: 0,
                feesMinor: 0,
                interestIncomeMinor: 0,
                interestExpenseMinor: 0,
                netResultMinor: 0,
                receivablesMinor: 0,
                payablesMinor: 0,
                pendingCount: 0,
              };
              const pnl = businessPnL[cur];
              return (
                <div key={cur} className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span>Devise {cur}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      {PERIOD_LABELS[period]}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <GlassPanel className="p-4">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Trésorerie disponible</p>
                      <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white mt-1.5">
                        {formatMoney(s.cashMinor, cur, data.currencies, { masked })}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        Épargne réservée : {formatMoney(s.reservedSavingsMinor, cur, data.currencies, { masked })}
                      </p>
                    </GlassPanel>

                    <GlassPanel className="p-4">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Revenus / Dépenses</p>
                      <p className="font-mono tabular-nums text-base font-semibold text-emerald-700 dark:text-emerald-400 mt-1.5">
                        {formatMoney(s.incomeMinor, cur, data.currencies, { signed: true, masked })}
                      </p>
                      <p className="font-mono tabular-nums text-sm font-medium text-rose-700 dark:text-rose-400 mt-0.5">
                        {formatMoney(-s.expenseMinor - s.feesMinor, cur, data.currencies, { masked })}
                      </p>
                    </GlassPanel>

                    <GlassPanel className="p-4">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Résultat net (hors prêts)</p>
                      <p
                        className={`font-mono tabular-nums text-xl font-semibold mt-1.5 ${
                          s.netResultMinor >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {formatMoney(s.netResultMinor, cur, data.currencies, { signed: true, masked })}
                      </p>
                      {pnl && pnl.revenueMinor > 0 && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          Bénéfice pro : {formatMoney(pnl.netProfitMinor, cur, data.currencies, { masked })}
                        </p>
                      )}
                    </GlassPanel>

                    <GlassPanel className="p-4">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Créances / Dettes</p>
                      <div className="mt-1.5 space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs text-slate-500 dark:text-slate-400">À recevoir</span>
                          <span className="font-mono tabular-nums text-sm font-semibold text-sky-700 dark:text-sky-400">
                            {formatMoney(s.receivablesMinor, cur, data.currencies, { masked })}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs text-slate-500 dark:text-slate-400">À payer</span>
                          <span className="font-mono tabular-nums text-sm font-semibold text-amber-700 dark:text-amber-400">
                            {formatMoney(s.payablesMinor, cur, data.currencies, { masked })}
                          </span>
                        </div>
                      </div>
                    </GlassPanel>
                  </div>
                </div>
              );
            })}
          </div>
        );

      case 'cashflow_chart':
        return (
          <GlassPanel className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Évolution des revenus et dépenses ({chartCurrency})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Opérations confirmées uniquement · Hors prêts et transferts internes
                </p>
              </div>
              <div className="flex items-center p-0.5 rounded-lg bg-slate-900/5 dark:bg-white/10">
                {currencyList.map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setChartCurrency(cur)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition cursor-pointer ${
                      chartCurrency === cur
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            </div>
            {chartData.length === 0 ? (
              <div className="h-56 flex flex-col items-center justify-center text-center gap-1.5 text-slate-500 dark:text-slate-400">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Données insuffisantes</p>
                <p className="text-xs">Aucune opération confirmée en {chartCurrency} sur cette période.</p>
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(100,116,139,0.16)" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={58} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: 'rgba(100,116,139,0.08)' }}
                      formatter={(val: unknown) =>
                        masked ? '••••' : `${Number(val).toLocaleString('fr-FR')} ${chartCurrency}`
                      }
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid rgba(100,116,139,0.2)',
                        background: 'rgba(15,23,42,0.92)',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="revenus" name="Revenus" fill="#15803d" radius={[6, 6, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="depenses" name="Dépenses" fill="#be123c" radius={[6, 6, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </GlassPanel>
        );

      case 'recent_ledger':
        return (
          <GlassPanel className="p-5 h-full">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Dernières opérations
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('ledger')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Tout voir
              </button>
            </div>
            {wsEntries.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">Aucune opération enregistrée.</p>
            ) : (
              <ul className="divide-y divide-slate-900/10 dark:divide-white/10">
                {wsEntries.slice(0, 6).map((e) => {
                  const st = LK_STATUS_LABELS[e.status];
                  const isIn = e.type === 'income' || e.type === 'sale_payment' || e.type === 'loan_received' || e.type === 'repayment_in';
                  return (
                    <li key={e.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {e.description}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {e.date} · {LK_ENTRY_TYPE_LABELS[e.type]} · <span className={st.colorClass}>{st.label}</span>
                        </p>
                      </div>
                      <span
                        className={`font-mono tabular-nums text-sm font-semibold whitespace-nowrap shrink-0 ${
                          e.status === 'cancelled'
                            ? 'text-slate-400 line-through'
                            : isIn
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : e.type === 'transfer' || e.type === 'savings_allocation'
                                ? 'text-slate-700 dark:text-slate-300'
                                : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {formatMoney(isIn ? e.amountMinor : e.type === 'transfer' || e.type === 'savings_allocation' ? e.amountMinor : -e.amountMinor, e.currency, data.currencies, {
                          signed: isIn,
                          masked,
                        })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </GlassPanel>
        );

      case 'deadlines':
        return (
          <GlassPanel className="p-5 h-full">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Échéances à venir
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Calendrier
              </button>
            </div>
            {wsEvents.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">Aucune échéance planifiée.</p>
            ) : (
              <ul className="divide-y divide-slate-900/10 dark:divide-white/10">
                {wsEvents.slice(0, 5).map((ev) => (
                  <li key={ev.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {ev.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {ev.date} · {ev.kind === 'subscription' ? 'Abonnement' : ev.kind === 'repayment' ? 'Remboursement' : 'Prévu'}
                      </p>
                    </div>
                    {ev.amountMinor && ev.currency && (
                      <span className="font-mono tabular-nums text-sm font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0">
                        {formatMoney(ev.amountMinor, ev.currency, data.currencies, { masked })}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </GlassPanel>
        );

      case 'budgets_snapshot':
        return (
          <GlassPanel className="p-5 h-full">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Budgets suivis
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('planning')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Gérer
              </button>
            </div>
            <div className="space-y-3.5">
              {wsBudgets.slice(0, 4).map((b) => {
                const spent = wsEntries
                  .filter(
                    (e) =>
                      e.status === 'confirmed' &&
                      e.currency === b.currency &&
                      (e.type === 'expense' || e.type === 'purchase_payment') &&
                      (b.category === '*' || e.category === b.category)
                  )
                  .reduce((acc, e) => acc + e.amountMinor, 0);
                const pct = b.limitMinor > 0 ? Math.min(100, Math.round((spent / b.limitMinor) * 100)) : 0;
                const warn = pct >= b.alertThresholdPercent;
                const over = spent > b.limitMinor;
                return (
                  <div key={b.id}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        {b.name}
                        {warn && <AlertTriangle className={`h-3.5 w-3.5 ${over ? 'text-rose-600' : 'text-amber-600'}`} />}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {formatMoney(spent, b.currency, data.currencies, { masked })} / {formatMoney(b.limitMinor, b.currency, data.currencies, { masked })}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${over ? 'bg-rose-600' : warn ? 'bg-amber-500' : 'bg-blue-600'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              {wsBudgets.length === 0 && (
                <p className="text-sm text-slate-500 py-4 text-center">Aucun budget défini.</p>
              )}
            </div>
          </GlassPanel>
        );

      case 'debts_snapshot':
        return (
          <GlassPanel className="p-5 h-full">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Dettes & créances actives
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('debts')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Détails
              </button>
            </div>
            {wsDebts.filter((d) => d.status === 'active' || d.status === 'overdue').length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">Aucune dette ni créance enregistrée.</p>
            ) : (
              <ul className="divide-y divide-slate-900/10 dark:divide-white/10">
                {wsDebts
                  .filter((d) => d.status === 'active' || d.status === 'overdue')
                  .slice(0, 4)
                  .map((d) => {
                    const pos = computeDebtPosition(d);
                    const isLent = d.direction !== 'borrowed';
                    return (
                      <li key={d.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {d.counterpartyName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {isLent ? 'À récupérer' : 'À rembourser'} · {d.title}
                          </p>
                        </div>
                        <span
                          className={`font-mono tabular-nums text-sm font-semibold whitespace-nowrap shrink-0 ${
                            isLent ? 'text-sky-700 dark:text-sky-400' : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {formatMoney(pos.totalDueRemainingMinor, d.currency, data.currencies, { masked })}
                        </span>
                      </li>
                    );
                  })}
              </ul>
            )}
          </GlassPanel>
        );

      default:
        return null;
    }
  };

  return (
    <div>
      <SectionHeader
        title="Tableau de bord"
        subtitle={
          wsId === 'consolidated'
            ? 'Situation personnelle et pro consolidée — devises séparées.'
            : `Pilotage financier — espace ${activeWs?.name ?? ''}.`
        }
        action={
          <>
            <div className="flex items-center p-0.5 rounded-xl lk-glass">
              {(['day', 'week', 'month', 'quarter', 'year', 'all'] as PeriodKey[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition whitespace-nowrap cursor-pointer ${
                    period === p
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {PERIOD_LABELS[p]}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setEditingWidgets((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl lk-glass px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white/90 dark:hover:bg-slate-800/80 transition whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              {editingWidgets ? 'Terminer' : 'Personnaliser'}
            </button>
          </>
        }
      />

      {editingWidgets && (
        <GlassPanel className="p-4 mb-5">
          <p className="text-xs font-medium text-slate-700 dark:text-slate-200 mb-3">
            Réorganisez, masquez ou redimensionnez les widgets de votre tableau de bord :
          </p>
          <div className="flex flex-wrap gap-2">
            {orderedWidgets.map((w, idx) => (
              <div
                key={w.id}
                className="flex items-center gap-1 rounded-xl border border-slate-900/10 dark:border-white/15 bg-white/70 dark:bg-slate-900/60 px-2.5 py-1.5 text-xs"
              >
                <span className="font-medium text-slate-800 dark:text-slate-100 mr-1">
                  {WIDGET_NAMES[w.id] ?? w.id}
                </span>
                <button
                  type="button"
                  aria-label={`Monter ${WIDGET_NAMES[w.id]}`}
                  disabled={idx === 0}
                  onClick={() => void moveWidget(w.id, -1)}
                  className="p-1 rounded hover:bg-slate-900/10 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-label={`Descendre ${WIDGET_NAMES[w.id]}`}
                  disabled={idx === orderedWidgets.length - 1}
                  onClick={() => void moveWidget(w.id, 1)}
                  className="p-1 rounded hover:bg-slate-900/10 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-label={`Redimensionner ${WIDGET_NAMES[w.id]}`}
                  onClick={() => void toggleWidgetSpan(w.id)}
                  className="p-1 rounded hover:bg-slate-900/10 cursor-pointer"
                >
                  {w.span === 2 ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  aria-label={`${w.visible ? 'Masquer' : 'Afficher'} ${WIDGET_NAMES[w.id]}`}
                  onClick={() => void toggleWidgetVis(w.id)}
                  className="p-1 rounded hover:bg-slate-900/10 cursor-pointer"
                >
                  {w.visible ? <Eye className="h-3 w-3 text-emerald-700" /> : <EyeOff className="h-3 w-3 text-slate-400" />}
                </button>
              </div>
            ))}
          </div>
        </GlassPanel>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {orderedWidgets
          .filter((w) => w.visible)
          .map((w) => (
            <div key={w.id} className={w.span === 2 ? 'lg:col-span-2' : 'lg:col-span-1'}>
              {renderWidgetBody(w.id)}
            </div>
          ))}
      </div>
    </div>
  );
};
