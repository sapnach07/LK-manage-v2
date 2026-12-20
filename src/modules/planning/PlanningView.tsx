import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus } from 'lucide-react';
import type {
  Budget,
  BudgetPeriod,
  CreditPurchase,
  FinancialObjective,
  SavingsGoal,
  SharedExpense,
  SubscriptionItem,
} from '../../core/types';
import type { SnapshotData } from '../../core/storage/db';
import { filterByWorkspace, generateId } from '../../core/ledger/ledger';
import { formatMoney, getCurrencyMeta, parseToMinor } from '../../core/money/money';
import { GlassPanel, SectionHeader } from '../../ui/components/GlassPanel';

interface PlanningViewProps {
  data: SnapshotData;
  masked: boolean;
  onAddBudget: (b: Budget) => Promise<void>;
  onAddGoal: (g: SavingsGoal) => Promise<void>;
  onContributeGoal: (g: SavingsGoal, amountMinor: number) => Promise<void>;
  onAddSubscription: (s: SubscriptionItem) => Promise<void>;
  onToggleSubStatus: (s: SubscriptionItem, status: SubscriptionItem['status']) => Promise<void>;
  onAddObjective: (o: FinancialObjective) => Promise<void>;
}

type TabKey = 'budgets' | 'savings' | 'subscriptions' | 'credit' | 'shared' | 'objectives';

export const PlanningView: React.FC<PlanningViewProps> = ({
  data,
  masked,
  onAddBudget,
  onAddGoal,
  onContributeGoal,
  onAddSubscription,
  onToggleSubStatus,
  onAddObjective,
}) => {
  const [tab, setTab] = useState<TabKey>('budgets');
  const wsId = data.settings.activeWorkspaceId;
  const defaultWs = wsId === 'consolidated' ? data.workspaces[0]?.id ?? 'ws_personal' : wsId;

  // Quick inline forms
  const [bName, setBName] = useState('');
  const [bCat, setBCat] = useState('Alimentation');
  const [bLimit, setBLimit] = useState('');
  const [bCur, setBCur] = useState('CDF');
  const [bPeriod, setBPeriod] = useState<BudgetPeriod>('monthly');

  const [gName, setGName] = useState('');
  const [gTarget, setGTarget] = useState('');
  const [gCur, setGCur] = useState('USD');

  const [sName, setSName] = useState('');
  const [sProvider, setSProvider] = useState('');
  const [sAmount, setSAmount] = useState('');
  const [sCur, setSCur] = useState('USD');
  const [sNext, setSNext] = useState(() => new Date().toISOString().slice(0, 10));

  const [oTitle, setOTitle] = useState('');
  const [oTarget, setOTarget] = useState('');
  const [oCur, setOCur] = useState('USD');

  const budgets = useMemo(() => filterByWorkspace(data.budgets, wsId), [data.budgets, wsId]);
  const entries = useMemo(() => filterByWorkspace(data.ledgerEntries, wsId), [data.ledgerEntries, wsId]);
  const goals = useMemo(() => filterByWorkspace(data.savingsGoals, wsId), [data.savingsGoals, wsId]);
  const subs = useMemo(() => filterByWorkspace(data.subscriptions, wsId), [data.subscriptions, wsId]);
  const credits: CreditPurchase[] = useMemo(() => filterByWorkspace(data.creditPurchases, wsId), [data.creditPurchases, wsId]);
  const shared: SharedExpense[] = useMemo(() => filterByWorkspace(data.sharedExpenses, wsId), [data.sharedExpenses, wsId]);
  const objectives = useMemo(() => filterByWorkspace(data.objectives, wsId), [data.objectives, wsId]);

  // Duplicate subscription detection
  const duplicateSubNames = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of subs) {
      if (s.status === 'cancelled') continue;
      const key = s.name.trim().toLowerCase();
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return new Set(Object.keys(counts).filter((k) => counts[k] > 1));
  }, [subs]);

  return (
    <div>
      <SectionHeader
        title="Budgets, épargne & engagements"
        subtitle="Aucune dépense d’abonnement n’est confirmée automatiquement ; l’épargne réservée n’est jamais double-comptée."
      />

      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl lk-glass mb-5 w-fit max-w-full overflow-x-auto">
        {([
          ['budgets', 'Budgets'],
          ['savings', 'Épargne'],
          ['subscriptions', 'Abonnements'],
          ['credit', 'Achats à crédit'],
          ['shared', 'Dépenses partagées'],
          ['objectives', 'Objectifs'],
        ] as [TabKey, string][]).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition whitespace-nowrap cursor-pointer ${
              tab === k ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'budgets' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {budgets.length === 0 ? (
              <GlassPanel className="p-8 text-center text-sm text-slate-500 md:col-span-2 lg:col-span-3">
                Aucun budget défini pour le moment.
              </GlassPanel>
            ) : (
            budgets.map((b) => {
              const spent = entries
                .filter(
                  (e) =>
                    e.status === 'confirmed' &&
                    e.currency === b.currency &&
                    (e.type === 'expense' || e.type === 'purchase_payment') &&
                    (b.category === '*' || e.category === b.category)
                )
                .reduce((acc, e) => acc + e.amountMinor, 0);
              const pct = b.limitMinor > 0 ? Math.min(100, Math.round((spent / b.limitMinor) * 100)) : 0;
              const over = spent > b.limitMinor;
              const warn = pct >= b.alertThresholdPercent;
              return (
                <GlassPanel key={b.id} className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">{b.name}</h3>
                      <p className="text-xs text-slate-500">{b.category} · {b.period}</p>
                    </div>
                    {warn && <AlertTriangle className={`h-4 w-4 ${over ? 'text-rose-600' : 'text-amber-600'}`} />}
                  </div>
                  <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white mt-3">
                    {formatMoney(spent, b.currency, data.currencies, { masked })}
                    <span className="text-xs font-normal text-slate-500">
                      {' '}/ {formatMoney(b.limitMinor, b.currency, data.currencies, { masked })}
                    </span>
                  </p>
                  <div className="h-2 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden mt-2.5">
                    <div className={`h-full rounded-full ${over ? 'bg-rose-600' : warn ? 'bg-amber-500' : 'bg-blue-600'}`} style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    {over ? 'Dépassement détecté' : warn ? `Seuil d’alerte atteint (${pct}%)` : `Consommation : ${pct}%`}
                  </p>
                </GlassPanel>
              );
            })
            )}
          </div>

          <GlassPanel className="p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">Ajouter un budget</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const meta = getCurrencyMeta(bCur, data.currencies);
                const limitMinor = parseToMinor(bLimit, meta.decimals);
                if (!bName.trim() || limitMinor <= 0) return;
                await onAddBudget({
                  id: generateId('bud'),
                  workspaceId: defaultWs,
                  name: bName.trim(),
                  category: bCat,
                  period: bPeriod,
                  limitMinor,
                  currency: bCur,
                  alertThresholdPercent: 75,
                  active: true,
                  createdAt: new Date().toISOString(),
                });
                setBName('');
                setBLimit('');
              }}
              className="grid grid-cols-1 sm:grid-cols-5 gap-3"
            >
              <input required value={bName} onChange={(e) => setBName(e.target.value)} placeholder="Nom du budget" className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <select value={bCat} onChange={(e) => setBCat(e.target.value)} className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
                <option value="*">Toutes catégories</option>
                {data.categories.filter((c) => c.kind !== 'income').map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
              <select value={bPeriod} onChange={(e) => setBPeriod(e.target.value as BudgetPeriod)} className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
                <option value="daily">Quotidien</option>
                <option value="weekly">Hebdomadaire</option>
                <option value="monthly">Mensuel</option>
                <option value="quarterly">Trimestriel</option>
                <option value="semiannual">Semestriel</option>
                <option value="annual">Annuel</option>
              </select>
              <div className="flex gap-1.5">
                <input required type="text" inputMode="decimal" value={bLimit} onChange={(e) => setBLimit(e.target.value)} placeholder="Plafond" className="flex-1 min-w-0 font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
                <select value={bCur} onChange={(e) => setBCur(e.target.value)} className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2 py-2 text-xs">
                  {data.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                </select>
              </div>
              <button type="submit" className="rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium px-4 py-2 cursor-pointer inline-flex items-center justify-center gap-1.5">
                <Plus className="h-4 w-4" /> Créer
              </button>
            </form>
          </GlassPanel>
        </div>
      )}

      {tab === 'savings' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {goals.length === 0 ? (
              <GlassPanel className="p-8 text-center text-sm text-slate-500 md:col-span-2">
                Aucun objectif d’épargne enregistré pour le moment.
              </GlassPanel>
            ) : (
            goals.map((g) => {
              const pct = g.targetMinor > 0 ? Math.min(100, Math.round((g.reservedMinor / g.targetMinor) * 100)) : 0;
              return (
                <GlassPanel key={g.id} className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">{g.name}</h3>
                      <p className="text-xs text-slate-500">
                        {g.kind === 'emergency' ? 'Réserve d’urgence' : g.kind === 'business' ? 'Épargne pro' : 'Épargne personnelle'}
                        {g.targetDate ? ` · Cible ${g.targetDate}` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">{pct}%</span>
                  </div>
                  <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white mt-3">
                    {formatMoney(g.reservedMinor, g.currency, data.currencies, { masked })}
                    <span className="text-xs font-normal text-slate-500"> / {formatMoney(g.targetMinor, g.currency, data.currencies, { masked })}</span>
                  </p>
                  <div className="h-2 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden mt-2.5">
                    <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const meta = getCurrencyMeta(g.currency, data.currencies);
                      const add = g.currency === 'CDF' ? 25000 : 25 * Math.pow(10, meta.decimals);
                      void onContributeGoal(g, add);
                    }}
                    className="mt-4 rounded-lg border border-slate-900/15 dark:border-white/15 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    + Réserver {g.currency === 'CDF' ? '25 000 FC' : '25 $'} (sans double comptage)
                  </button>
                </GlassPanel>
              );
            })
            )}
          </div>
          <GlassPanel className="p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">Nouvel objectif d’épargne</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const meta = getCurrencyMeta(gCur, data.currencies);
                const targetMinor = parseToMinor(gTarget, meta.decimals);
                if (!gName.trim() || targetMinor <= 0) return;
                await onAddGoal({
                  id: generateId('goal'),
                  workspaceId: defaultWs,
                  name: gName.trim(),
                  kind: 'personal',
                  currency: gCur,
                  targetMinor,
                  reservedMinor: 0,
                  createdAt: new Date().toISOString(),
                });
                setGName('');
                setGTarget('');
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3"
            >
              <input required value={gName} onChange={(e) => setGName(e.target.value)} placeholder="Nom de la réserve" className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm sm:col-span-2" />
              <div className="flex gap-1.5">
                <input required type="text" inputMode="decimal" value={gTarget} onChange={(e) => setGTarget(e.target.value)} placeholder="Cible" className="flex-1 min-w-0 font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
                <select value={gCur} onChange={(e) => setGCur(e.target.value)} className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2 py-2 text-xs">
                  {data.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                </select>
              </div>
              <button type="submit" className="rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium px-4 py-2 cursor-pointer">Créer</button>
            </form>
          </GlassPanel>
        </div>
      )}

      {tab === 'subscriptions' && (
        <div className="space-y-5">
          <GlassPanel className="overflow-hidden">
            {subs.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">Aucun abonnement suivi pour le moment.</p>
            ) : (
            <ul className="divide-y divide-slate-900/10 dark:divide-white/10">
              {subs.map((s) => {
                const isDup = duplicateSubNames.has(s.name.trim().toLowerCase());
                return (
                  <li key={s.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        {s.name}
                        {isDup && <span className="text-xs font-medium text-amber-700 dark:text-amber-400">Doublon potentiel</span>}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {s.provider} · {s.frequency} · Prochaine échéance : {s.nextDueDate} · Statut : {s.status}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-white">
                        {formatMoney(s.amountMinor, s.currency, data.currencies, { masked })}
                      </span>
                      {s.status === 'active' ? (
                        <button type="button" onClick={() => void onToggleSubStatus(s, 'paused')} className="text-xs px-2.5 py-1 rounded-lg border border-slate-900/15 dark:border-white/15 cursor-pointer">Suspendre</button>
                      ) : (
                        <button type="button" onClick={() => void onToggleSubStatus(s, 'active')} className="text-xs px-2.5 py-1 rounded-lg border border-emerald-600/30 text-emerald-700 dark:text-emerald-400 cursor-pointer">Réactiver</button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            )}
          </GlassPanel>

          <GlassPanel className="p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">Suivre un abonnement</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const meta = getCurrencyMeta(sCur, data.currencies);
                const amountMinor = parseToMinor(sAmount, meta.decimals);
                if (!sName.trim() || amountMinor <= 0) return;
                await onAddSubscription({
                  id: generateId('sub'),
                  workspaceId: defaultWs,
                  name: sName.trim(),
                  provider: sProvider.trim() || sName.trim(),
                  amountMinor,
                  currency: sCur,
                  frequency: 'monthly',
                  nextDueDate: sNext,
                  status: 'active',
                  category: 'Communication & Internet',
                  priceHistory: [{ date: new Date().toISOString().slice(0, 10), amountMinor }],
                  createdAt: new Date().toISOString(),
                });
                setSName('');
                setSProvider('');
                setSAmount('');
              }}
              className="grid grid-cols-1 sm:grid-cols-5 gap-3"
            >
              <input required value={sName} onChange={(e) => setSName(e.target.value)} placeholder="Nom" className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <input value={sProvider} onChange={(e) => setSProvider(e.target.value)} placeholder="Fournisseur" className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <div className="flex gap-1.5">
                <input required type="text" inputMode="decimal" value={sAmount} onChange={(e) => setSAmount(e.target.value)} placeholder="Prix" className="flex-1 min-w-0 font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
                <select value={sCur} onChange={(e) => setSCur(e.target.value)} className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2 py-2 text-xs">
                  {data.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                </select>
              </div>
              <input type="date" value={sNext} onChange={(e) => setSNext(e.target.value)} className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              <button type="submit" className="rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium px-4 py-2 cursor-pointer">Ajouter</button>
            </form>
          </GlassPanel>
        </div>
      )}

      {tab === 'credit' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {credits.length === 0 ? (
            <GlassPanel className="p-8 text-center text-sm text-slate-500 md:col-span-2">Aucun achat à crédit en cours.</GlassPanel>
          ) : (
            credits.map((cp) => {
              const remaining = Math.max(0, cp.totalAmountMinor + cp.feesMinor - cp.paidMinor);
              return (
                <GlassPanel key={cp.id} className="p-5">
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">{cp.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{cp.vendor} · {cp.installmentsCount} échéances · Prochaine : {cp.nextDueDate ?? '—'}</p>
                  <div className="grid grid-cols-3 gap-2 mt-4 text-xs">
                    <div>
                      <p className="text-slate-500">Total + frais</p>
                      <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                        {formatMoney(cp.totalAmountMinor + cp.feesMinor, cp.currency, data.currencies, { masked })}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Déjà versé</p>
                      <p className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                        {formatMoney(cp.paidMinor, cp.currency, data.currencies, { masked })}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Solde restant</p>
                      <p className="font-mono font-semibold text-amber-700 dark:text-amber-400 mt-0.5">
                        {formatMoney(remaining, cp.currency, data.currencies, { masked })}
                      </p>
                    </div>
                  </div>
                </GlassPanel>
              );
            })
          )}
        </div>
      )}

      {tab === 'shared' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {shared.length === 0 ? (
            <GlassPanel className="p-8 text-center text-sm text-slate-500 md:col-span-2">
              Aucune dépense partagée enregistrée.
            </GlassPanel>
          ) : (
          shared.map((sh) => (
            <GlassPanel key={sh.id} className="p-5">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">{sh.title}</h3>
                  <p className="text-xs text-slate-500">{sh.date}</p>
                </div>
                <span className="font-mono font-semibold text-sm text-slate-900 dark:text-white">
                  {formatMoney(sh.totalMinor, sh.currency, data.currencies, { masked })}
                </span>
              </div>
              <ul className="mt-3 divide-y divide-slate-900/5 dark:divide-white/5 text-xs">
                {sh.participants.map((p) => {
                  const owed = Math.max(0, p.shareMinor - p.settledMinor);
                  return (
                    <li key={p.name} className="py-1.5 flex items-center justify-between">
                      <span className="text-slate-700 dark:text-slate-300">{p.name}</span>
                      <span className={`font-mono ${owed === 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                        {owed === 0 ? (
                          <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Réglé</span>
                        ) : (
                          `Reste ${formatMoney(owed, sh.currency, data.currencies, { masked })}`
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </GlassPanel>
          ))
          )}
        </div>
      )}

      {tab === 'objectives' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {objectives.length === 0 ? (
              <GlassPanel className="p-8 text-center text-sm text-slate-500 md:col-span-2">
                Aucun objectif financier défini pour le moment.
              </GlassPanel>
            ) : (
            objectives.map((o) => {
              const pct = o.targetMinor > 0 ? Math.min(100, Math.round((o.currentMinor / o.targetMinor) * 100)) : 0;
              return (
                <GlassPanel key={o.id} className="p-5">
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">{o.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{o.kind} · Cible : {o.targetDate ?? 'Libre'}</p>
                  <p className="font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-white mt-3">
                    {formatMoney(o.currentMinor, o.currency, data.currencies, { masked })} / {formatMoney(o.targetMinor, o.currency, data.currencies, { masked })} ({pct}%)
                  </p>
                  <div className="h-2 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden mt-2">
                    <div className="h-full rounded-full bg-blue-600" style={{ width: `${pct}%` }} />
                  </div>
                </GlassPanel>
              );
            })
            )}
          </div>
          <GlassPanel className="p-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const meta = getCurrencyMeta(oCur, data.currencies);
                const targetMinor = parseToMinor(oTarget, meta.decimals);
                if (!oTitle.trim() || targetMinor <= 0) return;
                await onAddObjective({
                  id: generateId('obj'),
                  workspaceId: defaultWs,
                  title: oTitle.trim(),
                  kind: 'project',
                  currency: oCur,
                  targetMinor,
                  currentMinor: 0,
                  status: 'active',
                  createdAt: new Date().toISOString(),
                });
                setOTitle('');
                setOTarget('');
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3"
            >
              <input required value={oTitle} onChange={(e) => setOTitle(e.target.value)} placeholder="Nouvel objectif financier" className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm sm:col-span-2" />
              <div className="flex gap-1.5">
                <input required type="text" inputMode="decimal" value={oTarget} onChange={(e) => setOTarget(e.target.value)} placeholder="Montant cible" className="flex-1 min-w-0 font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
                <select value={oCur} onChange={(e) => setOCur(e.target.value)} className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2 py-2 text-xs">
                  {data.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                </select>
              </div>
              <button type="submit" className="rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium px-4 py-2 cursor-pointer">Créer</button>
            </form>
          </GlassPanel>
        </div>
      )}
    </div>
  );
};
