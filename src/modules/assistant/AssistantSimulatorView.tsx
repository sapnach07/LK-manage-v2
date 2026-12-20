import React, { useMemo, useState } from 'react';
import { Send, Plus } from 'lucide-react';
import type { LedgerEntryType } from '../../core/types';
import type { SnapshotData } from '../../core/storage/db';
import {
  computeBusinessPnLByCurrency,
  computeFinancialSummaryByCurrency,
  filterByWorkspace,
} from '../../core/ledger/ledger';
import { formatMoney } from '../../core/money/money';
import { GlassPanel, SectionHeader } from '../../ui/components/GlassPanel';

interface AssistantSimulatorViewProps {
  data: SnapshotData;
  masked: boolean;
  onProposeEntry: (draft: Partial<{ type: LedgerEntryType; amount: string; description: string; category: string }>) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  source?: 'local' | 'gemini-helium';
  draftProposal?: { type: LedgerEntryType; amount: string; description: string; category: string };
}

const SUGGESTED_QUESTIONS = [
  'Combien ai-je dépensé ce mois-ci ?',
  'Quel est mon bénéfice professionnel ?',
  'Combien me reste-t-il à récupérer ?',
  'Combien puis-je raisonnablement utiliser par jour ?',
  'Simule une augmentation de 25% de mes dépenses de transport.',
];

export const AssistantSimulatorView: React.FC<AssistantSimulatorViewProps> = ({
  data,
  masked,
  onProposeEntry,
}) => {
  const [input, setInput] = useState('');
  const [providerMode, setProviderMode] = useState<'local' | 'remote'>('local');
  const [loading, setLoading] = useState(false);
  const [transportDeltaPct, setTransportDeltaPct] = useState(20);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      source: 'local',
      text: 'Bonjour. Je travaille exclusivement sur vos données réelles stockées dans LK Manage, sans jamais inventer de chiffre. Posez une question financière ou demandez une simulation.',
    },
  ]);

  const wsId = data.settings.activeWorkspaceId;
  const wsAccounts = useMemo(() => filterByWorkspace(data.accounts, wsId), [data.accounts, wsId]);
  const wsEntries = useMemo(() => filterByWorkspace(data.ledgerEntries, wsId), [data.ledgerEntries, wsId]);
  const wsDebts = useMemo(() => filterByWorkspace(data.debts, wsId), [data.debts, wsId]);
  const wsGoals = useMemo(() => filterByWorkspace(data.savingsGoals, wsId), [data.savingsGoals, wsId]);
  const wsSales = useMemo(() => filterByWorkspace(data.sales, wsId), [data.sales, wsId]);

  const monthStart = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  }, []);

  const periodEntries = useMemo(() => wsEntries.filter((e) => e.date >= monthStart), [wsEntries, monthStart]);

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

  const businessWorkspaceIds = useMemo(
    () => new Set(data.workspaces.filter((w) => w.type === 'business').map((w) => w.id)),
    [data.workspaces]
  );

  const bizPnL = useMemo(() => {
    const bizEntries = periodEntries.filter((e) => businessWorkspaceIds.has(e.workspaceId));
    return computeBusinessPnLByCurrency(wsSales, bizEntries);
  }, [wsSales, periodEntries, businessWorkspaceIds]);

  const transportCDF = useMemo(
    () =>
      periodEntries
        .filter((e) => e.status === 'confirmed' && e.type === 'expense' && e.currency === 'CDF' && e.category.toLowerCase().includes('transport'))
        .reduce((acc, e) => acc + e.amountMinor, 0),
    [periodEntries]
  );

  const transportUSD = useMemo(
    () =>
      periodEntries
        .filter((e) => e.status === 'confirmed' && e.type === 'expense' && e.currency === 'USD' && e.category.toLowerCase().includes('transport'))
        .reduce((acc, e) => acc + e.amountMinor, 0),
    [periodEntries]
  );

  const answerLocally = (question: string): ChatMessage => {
    const INSUFFICIENT = 'Je ne dispose pas encore de données suffisantes pour répondre à cette question.';
    const q = question.toLowerCase();
    const usd = summaries.USD;
    const cdf = summaries.CDF;
    const confirmedEntries = periodEntries.filter((e) => e.status === 'confirmed');
    const hasAnyAccounts = wsAccounts.length > 0;
    const hasAnyEntries = confirmedEntries.length > 0;

    if (q.includes('dépens') || q.includes('depens') || q.includes('spent')) {
      const hasExpenses = confirmedEntries.some(
        (e) => e.type === 'expense' || e.type === 'purchase_payment' || e.type === 'fee'
      );
      if (!hasExpenses) {
        return { id: `a_${Date.now()}`, role: 'assistant', source: 'local', text: INSUFFICIENT };
      }
      const parts = [
        usd && usd.expenseMinor + usd.feesMinor > 0
          ? `USD : ${formatMoney(usd.expenseMinor + usd.feesMinor, 'USD', data.currencies, { masked })}`
          : null,
        cdf && cdf.expenseMinor + cdf.feesMinor > 0
          ? `CDF : ${formatMoney(cdf.expenseMinor + cdf.feesMinor, 'CDF', data.currencies, { masked })}`
          : null,
      ].filter(Boolean);
      return {
        id: `a_${Date.now()}`,
        role: 'assistant',
        source: 'local',
        text: `Faits enregistrés sur les 30 derniers jours (opérations confirmées, hors prêts et transferts) : ${parts.join(' · ')}`,
      };
    }

    if (q.includes('bénéfice') || q.includes('benefice') || q.includes('profit') || q.includes('commercial')) {
      const pnlCurrencies = Object.values(bizPnL).filter(
        (p) => p.revenueMinor > 0 || p.operatingExpensesMinor > 0 || p.feesMinor > 0
      );
      if (pnlCurrencies.length === 0) {
        return { id: `a_${Date.now()}`, role: 'assistant', source: 'local', text: INSUFFICIENT };
      }
      const lines = pnlCurrencies.map(
        (p) =>
          `${p.currency} — Bénéfice net : ${formatMoney(p.netProfitMinor, p.currency, data.currencies, { masked })} sur un chiffre d’affaires de ${formatMoney(p.revenueMinor, p.currency, data.currencies, { masked })} (encaissé : ${formatMoney(p.cashCollectedMinor, p.currency, data.currencies, { masked })}, créances clients : ${formatMoney(p.creditOutstandingMinor, p.currency, data.currencies, { masked })}).`
      );
      return {
        id: `a_${Date.now()}`,
        role: 'assistant',
        source: 'local',
        text: `Faits enregistrés (espace commercial) :\n${lines.join('\n')}`,
      };
    }

    if (q.includes('récupérer') || q.includes('recuperer') || q.includes('créance') || q.includes('creance')) {
      if (wsDebts.length === 0) {
        return { id: `a_${Date.now()}`, role: 'assistant', source: 'local', text: INSUFFICIENT };
      }
      const parts = Object.values(summaries).map(
        (s) =>
          `${s.currency} — À récupérer : ${formatMoney(s.receivablesMinor, s.currency, data.currencies, { masked })} · À rembourser : ${formatMoney(s.payablesMinor, s.currency, data.currencies, { masked })}`
      );
      return {
        id: `a_${Date.now()}`,
        role: 'assistant',
        source: 'local',
        text: `Faits enregistrés (dettes et créances) : ${parts.join(' · ')}`,
      };
    }

    if (q.includes('par jour') || q.includes('raisonnable') || q.includes('daily')) {
      if (!hasAnyAccounts && !hasAnyEntries) {
        return { id: `a_${Date.now()}`, role: 'assistant', source: 'local', text: INSUFFICIENT };
      }
      const daysLeft = Math.max(1, 30 - new Date().getDate() + 1);
      const parts = Object.values(summaries).map((s) => {
        const free = Math.max(0, s.cashMinor - s.reservedSavingsMinor - s.payablesMinor);
        return `${s.currency} : ${formatMoney(Math.round(free / daysLeft), s.currency, data.currencies, { masked })} / jour`;
      });
      return {
        id: `a_${Date.now()}`,
        role: 'assistant',
        source: 'local',
        text: `Estimation indicative (distincte des faits enregistrés) sur les ${daysLeft} jours restants du mois, calculée à partir de vos soldes réels moins épargne réservée et dettes actives : ${parts.join(' · ')}.`,
      };
    }

    if (q.includes('simul') || q.includes('transport')) {
      if (transportCDF === 0 && transportUSD === 0) {
        return { id: `a_${Date.now()}`, role: 'assistant', source: 'local', text: INSUFFICIENT };
      }
      const pctMatch = q.match(/(\d+)\s*%/);
      const pct = pctMatch ? Number(pctMatch[1]) : transportDeltaPct;
      const lines: string[] = [];
      if (transportCDF > 0) {
        const nextCdf = Math.round(transportCDF * (1 + pct / 100));
        lines.push(`CDF : ${formatMoney(transportCDF, 'CDF', data.currencies, { masked })} → ${formatMoney(nextCdf, 'CDF', data.currencies, { masked })} (écart ${formatMoney(nextCdf - transportCDF, 'CDF', data.currencies, { signed: true, masked })})`);
      }
      if (transportUSD > 0) {
        const nextUsd = Math.round(transportUSD * (1 + pct / 100));
        lines.push(`USD : ${formatMoney(transportUSD, 'USD', data.currencies, { masked })} → ${formatMoney(nextUsd, 'USD', data.currencies, { masked })} (écart ${formatMoney(nextUsd - transportUSD, 'USD', data.currencies, { signed: true, masked })})`);
      }
      return {
        id: `a_${Date.now()}`,
        role: 'assistant',
        source: 'local',
        text: `Simulation hypothétique (+${pct}% sur les dépenses de transport enregistrées — séparée de vos données réelles) :\n${lines.join('\n')}`,
      };
    }

    if (q.includes('ajoute') || q.includes('enregistr') || q.includes('note')) {
      return {
        id: `a_${Date.now()}`,
        role: 'assistant',
        source: 'local',
        text: 'Je n’enregistre ni n’invente aucune opération automatiquement. Ouvrez le formulaire de saisie rapide pour renseigner vos propres montants et justificatifs réels.',
      };
    }

    if (!hasAnyAccounts && !hasAnyEntries && wsDebts.length === 0 && wsSales.length === 0) {
      return { id: `a_${Date.now()}`, role: 'assistant', source: 'local', text: INSUFFICIENT };
    }

    const overview = Object.values(summaries).map(
      (s) =>
        `${s.currency} — disponible : ${formatMoney(s.cashMinor, s.currency, data.currencies, { masked })}, résultat (30j) : ${formatMoney(s.netResultMinor, s.currency, data.currencies, { signed: true, masked })}`
    );
    return {
      id: `a_${Date.now()}`,
      role: 'assistant',
      source: 'local',
      text: `Synthèse des données réellement enregistrées :\n${overview.join('\n')}`,
    };
  };

  const handleSend = async (textOverride?: string) => {
    const q = (textOverride ?? input).trim();
    if (!q || loading) return;
    setInput('');
    const userMsg: ChatMessage = { id: `u_${Date.now()}`, role: 'user', text: q };
    setMessages((prev) => [...prev, userMsg]);

    if (providerMode === 'local') {
      setMessages((prev) => [...prev, answerLocally(q)]);
      return;
    }

    setLoading(true);
    try {
      const summaryContext = JSON.stringify({
        workspace: wsId,
        period: `${monthStart} -> today`,
        summaries,
        businessPnL: bizPnL,
        transport30d: { CDF: transportCDF, USD: transportUSD },
        recentEntriesCount: periodEntries.length,
      });
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, summaryContext, language: data.settings.language }),
      });
      const json = (await res.json()) as { reply?: string; message?: string; provider?: string };
      if (!res.ok || !json.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: 'assistant',
            source: 'local',
            text: `${json.message ?? 'Fournisseur distant indisponible.'} Analyse locale de secours : ${answerLocally(q).text}`,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { id: `ai_${Date.now()}`, role: 'assistant', source: 'gemini-helium', text: json.reply! },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          source: 'local',
          text: `Mode hors ligne détecté. Analyse locale : ${answerLocally(q).text}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const simCdf = Math.round(transportCDF * (1 + transportDeltaPct / 100));

  return (
    <div>
      <SectionHeader
        title="Assistant LK AI & Simulateur"
        subtitle="Analyse strictement basée sur vos données réelles. L’application reste 100 % utilisable sans IA distante."
        action={
          <div className="flex items-center p-0.5 rounded-xl lk-glass">
            <button
              type="button"
              onClick={() => setProviderMode('local')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                providerMode === 'local' ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Moteur local hors ligne
            </button>
            <button
              type="button"
              onClick={() => setProviderMode('remote')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                providerMode === 'remote' ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              LK AI distant (facultatif)
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <GlassPanel className="lg:col-span-2 flex flex-col h-[540px] overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-blue-700 text-white'
                      : 'bg-white/80 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/10 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <p className="whitespace-pre-line">{m.text}</p>
                  {m.draftProposal && (
                    <button
                      type="button"
                      onClick={() => onProposeEntry(m.draftProposal!)}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 text-white px-3 py-1.5 text-xs font-medium cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" /> Vérifier & valider ce brouillon
                    </button>
                  )}
                </div>
              </div>
            ))}
            {loading && <p className="text-xs text-slate-500">Analyse en cours…</p>}
          </div>

          <div className="px-4 py-2 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap gap-1.5">
            {SUGGESTED_QUESTIONS.map((sq) => (
              <button
                key={sq}
                type="button"
                onClick={() => void handleSend(sq)}
                className="text-xs text-slate-700 dark:text-slate-300 border border-slate-900/10 dark:border-white/10 rounded-lg px-2.5 py-1 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
              >
                {sq}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="p-3 border-t border-slate-900/10 dark:border-white/10 flex gap-2"
          >
            <label htmlFor="lk-ai-input" className="sr-only">
              Question financière
            </label>
            <input
              id="lk-ai-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Posez une question sur vos chiffres réels..."
              className="flex-1 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-4 text-white inline-flex items-center gap-1.5 text-sm font-medium cursor-pointer"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              Envoyer
            </button>
          </form>
        </GlassPanel>

        <GlassPanel className="p-5 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Simulateur d’impact transport
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Scénario hypothétique, strictement séparé de vos données réelles.
            </p>
          </div>

          {transportCDF === 0 && transportUSD === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Données insuffisantes</p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Enregistrez au moins une dépense de transport confirmée pour activer la simulation.
              </p>
            </div>
          ) : (
            <>
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-slate-600 dark:text-slate-300">Variation simulée</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {transportDeltaPct > 0 ? `+${transportDeltaPct}` : transportDeltaPct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={-30}
                  max={100}
                  step={5}
                  value={transportDeltaPct}
                  onChange={(e) => setTransportDeltaPct(Number(e.target.value))}
                  className="w-full accent-blue-700"
                />
              </div>

              <dl className="divide-y divide-slate-900/10 dark:divide-white/10 text-sm">
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-400">Transport réel (30j)</dt>
                  <dd className="font-mono font-medium">{formatMoney(transportCDF, 'CDF', data.currencies, { masked })}</dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-400">Transport simulé</dt>
                  <dd className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                    {formatMoney(simCdf, 'CDF', data.currencies, { masked })}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-400">Écart mensuel estimé</dt>
                  <dd className="font-mono font-semibold">
                    {formatMoney(simCdf - transportCDF, 'CDF', data.currencies, { signed: true, masked })}
                  </dd>
                </div>
              </dl>
            </>
          )}

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Aucune donnée financière n’est modifiée par ce simulateur. Les calculs sont effectués localement.
          </p>
        </GlassPanel>
      </div>
    </div>
  );
};
