import React, { useMemo, useState } from 'react';
import { Plus, Layers, Banknote, X } from 'lucide-react';
import type { DebtDirection, DebtPayment, DebtRecord, DebtTranche, LedgerEntry } from '../../core/types';
import type { SnapshotData } from '../../core/storage/db';
import { computeDebtPosition, filterByWorkspace, generateId } from '../../core/ledger/ledger';
import { formatMoney, getCurrencyMeta, parseToMinor } from '../../core/money/money';
import { GlassPanel, SectionHeader } from '../../ui/components/GlassPanel';

interface DebtsViewProps {
  data: SnapshotData;
  masked: boolean;
  onCreateDebt: (debt: DebtRecord, ledgerEntry?: LedgerEntry) => Promise<void>;
  onAddTranche: (debt: DebtRecord, tranche: DebtTranche, ledgerEntry?: LedgerEntry) => Promise<void>;
  onRecordPayment: (debt: DebtRecord, payment: DebtPayment, ledgerEntry: LedgerEntry) => Promise<void>;
}

const DIRECTION_LABELS: Record<DebtDirection, string> = {
  lent: 'Argent prêté',
  borrowed: 'Argent emprunté',
  advance: 'Avance accordée',
  entrusted: 'Argent confié',
  shared_advance: 'Dépense avancée pour autrui',
};

export const DebtsView: React.FC<DebtsViewProps> = ({
  data,
  masked,
  onCreateDebt,
  onAddTranche,
  onRecordPayment,
}) => {
  const [filterDir, setFilterDir] = useState<'all' | 'receivable' | 'payable'>('all');
  const [showNew, setShowNew] = useState(false);
  const [trancheDebt, setTrancheDebt] = useState<DebtRecord | null>(null);
  const [payDebt, setPayDebt] = useState<DebtRecord | null>(null);

  // New debt state
  const [workspaceId, setWorkspaceId] = useState(
    data.settings.activeWorkspaceId === 'consolidated' ? data.workspaces[0]?.id ?? 'ws_personal' : data.settings.activeWorkspaceId
  );
  const [direction, setDirection] = useState<DebtDirection>('lent');
  const [counterpartyName, setCounterpartyName] = useState('');
  const [title, setTitle] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [amountStr, setAmountStr] = useState('');
  const [rateStr, setRateStr] = useState('0');
  const [accountId, setAccountId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [postToLedger, setPostToLedger] = useState(true);

  // Tranche modal
  const [tAmountStr, setTAmountStr] = useState('');
  const [tRateStr, setTRateStr] = useState('0');
  const [tDate, setTDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [tNote, setTNote] = useState('');
  const [tAccId, setTAccId] = useState('');

  // Payment modal
  const [pPrincipalStr, setPPrincipalStr] = useState('');
  const [pInterestStr, setPInterestStr] = useState('0');
  const [pFeeStr, setPFeeStr] = useState('0');
  const [pDate, setPDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pAccId, setPAccId] = useState('');
  const [pNote, setPNote] = useState('');

  const debts = useMemo(() => {
    const base = filterByWorkspace(data.debts, data.settings.activeWorkspaceId);
    return base.filter((d) => {
      if (filterDir === 'receivable') return d.direction !== 'borrowed';
      if (filterDir === 'payable') return d.direction === 'borrowed';
      return true;
    });
  }, [data.debts, data.settings.activeWorkspaceId, filterDir]);

  const matchingAccountsFor = (wsId: string, cur: string) =>
    data.accounts.filter((a) => !a.archived && a.workspaceId === wsId && a.currency === cur);

  const handleCreateDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    const meta = getCurrencyMeta(currency, data.currencies);
    const principalMinor = parseToMinor(amountStr, meta.decimals);
    if (principalMinor <= 0 || !counterpartyName.trim() || !title.trim()) return;
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const debtId = generateId('debt');

    const debt: DebtRecord = {
      id: debtId,
      workspaceId,
      direction,
      counterpartyName: counterpartyName.trim(),
      currency,
      title: title.trim(),
      dueDate: dueDate || undefined,
      status: 'active',
      tranches: [
        {
          id: generateId('tr'),
          date: today,
          principalMinor,
          interestRatePercent: Number(rateStr) || 0,
          note: 'Tranche initiale',
        },
      ],
      payments: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    let ledgerEntry: LedgerEntry | undefined;
    const chosenAcc = matchingAccountsFor(workspaceId, currency).find((a) => a.id === accountId) ?? matchingAccountsFor(workspaceId, currency)[0];
    if (postToLedger && chosenAcc) {
      ledgerEntry = {
        id: generateId('tx'),
        workspaceId,
        type: direction === 'borrowed' ? 'loan_received' : 'loan_granted',
        status: 'confirmed',
        amountMinor: principalMinor,
        currency,
        accountId: chosenAcc.id,
        date: today,
        category: 'Dettes & créances',
        description: `${DIRECTION_LABELS[direction]} — ${counterpartyName.trim()} (${title.trim()})`,
        counterparty: counterpartyName.trim(),
        referenceId: debtId,
        origin: 'debt',
        history: [{ at: nowIso, action: 'created', note: 'Mouvement de capital neutre sur revenu/dépense' }],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    }

    await onCreateDebt(debt, ledgerEntry);
    setCounterpartyName('');
    setTitle('');
    setAmountStr('');
    setRateStr('0');
    setShowNew(false);
  };

  const handleAddTranche = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trancheDebt) return;
    const meta = getCurrencyMeta(trancheDebt.currency, data.currencies);
    const principalMinor = parseToMinor(tAmountStr, meta.decimals);
    if (principalMinor <= 0) return;
    const nowIso = new Date().toISOString();

    const tranche: DebtTranche = {
      id: generateId('tr'),
      date: tDate,
      principalMinor,
      interestRatePercent: Number(tRateStr) || 0,
      note: tNote.trim() || undefined,
    };

    const chosenAcc = matchingAccountsFor(trancheDebt.workspaceId, trancheDebt.currency).find((a) => a.id === tAccId);
    const ledgerEntry: LedgerEntry | undefined = chosenAcc
      ? {
          id: generateId('tx'),
          workspaceId: trancheDebt.workspaceId,
          type: trancheDebt.direction === 'borrowed' ? 'loan_received' : 'loan_granted',
          status: 'confirmed',
          amountMinor: principalMinor,
          currency: trancheDebt.currency,
          accountId: chosenAcc.id,
          date: tDate,
          category: 'Dettes & créances',
          description: `Ajout capital — ${trancheDebt.counterpartyName} (${trancheDebt.title})`,
          counterparty: trancheDebt.counterpartyName,
          referenceId: trancheDebt.id,
          origin: 'debt',
          history: [{ at: nowIso, action: 'created', note: `Tranche datée du ${tDate} sans calcul rétroactif` }],
          createdAt: nowIso,
          updatedAt: nowIso,
        }
      : undefined;

    await onAddTranche(trancheDebt, tranche, ledgerEntry);
    setTrancheDebt(null);
    setTAmountStr('');
    setTNote('');
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payDebt) return;
    const meta = getCurrencyMeta(payDebt.currency, data.currencies);
    const principalMinor = parseToMinor(pPrincipalStr, meta.decimals);
    const interestMinor = parseToMinor(pInterestStr, meta.decimals);
    const feeMinor = parseToMinor(pFeeStr, meta.decimals);
    if (principalMinor + interestMinor <= 0) return;

    const accs = matchingAccountsFor(payDebt.workspaceId, payDebt.currency);
    const chosenAcc = accs.find((a) => a.id === pAccId) ?? accs[0];
    if (!chosenAcc) return;

    const nowIso = new Date().toISOString();
    const entryId = generateId('tx');

    const ledgerEntry: LedgerEntry = {
      id: entryId,
      workspaceId: payDebt.workspaceId,
      type: payDebt.direction === 'borrowed' ? 'repayment_out' : 'repayment_in',
      status: 'confirmed',
      amountMinor: principalMinor,
      interestMinor: interestMinor > 0 ? interestMinor : undefined,
      feeMinor: feeMinor > 0 ? feeMinor : undefined,
      currency: payDebt.currency,
      accountId: chosenAcc.id,
      date: pDate,
      category: 'Dettes & créances',
      description: `Remboursement ${payDebt.direction === 'borrowed' ? 'versé à' : 'reçu de'} ${payDebt.counterpartyName}`,
      counterparty: payDebt.counterpartyName,
      referenceId: payDebt.id,
      origin: 'debt',
      history: [{ at: nowIso, action: 'created', note: `Capital ${principalMinor} / Intérêt ${interestMinor} / Frais ${feeMinor}` }],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const payment: DebtPayment = {
      id: generateId('pay'),
      date: pDate,
      principalMinor,
      interestMinor,
      feeMinor,
      accountId: chosenAcc.id,
      ledgerEntryId: entryId,
      note: pNote.trim() || undefined,
    };

    await onRecordPayment(payDebt, payment, ledgerEntry);
    setPayDebt(null);
    setPPrincipalStr('');
    setPInterestStr('0');
    setPFeeStr('0');
    setPNote('');
  };

  return (
    <div>
      <SectionHeader
        title="Dettes, créances & prêts"
        subtitle="Capital et intérêts strictement séparés. Les ajouts de capital conservent leur propre date sans recalcul rétroactif."
        action={
          <>
            <div className="flex items-center p-0.5 rounded-xl lk-glass">
              {([
                ['all', 'Toutes'],
                ['receivable', 'Créances'],
                ['payable', 'Dettes'],
              ] as const).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilterDir(k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition cursor-pointer ${
                    filterDir === k ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowNew(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Nouveau dossier
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {debts.length === 0 ? (
          <GlassPanel className="p-8 text-center text-sm text-slate-500 lg:col-span-2">
            Aucun dossier de dette ou créance enregistré dans cet espace.
          </GlassPanel>
        ) : (
          debts.map((d) => {
            const pos = computeDebtPosition(d);
            const isReceivable = d.direction !== 'borrowed';
            const progress =
              pos.totalPrincipalMinor > 0
                ? Math.min(100, Math.round((pos.principalPaidMinor / pos.totalPrincipalMinor) * 100))
                : 100;
            return (
              <GlassPanel key={d.id} className="p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {DIRECTION_LABELS[d.direction]} · {d.status === 'settled' ? 'Soldé' : 'En cours'}
                        {d.dueDate ? ` · Échéance ${d.dueDate}` : ''}
                      </p>
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                        {d.counterpartyName} — {d.title}
                      </h3>
                    </div>
                    <span
                      className={`font-mono tabular-nums text-lg font-semibold whitespace-nowrap shrink-0 ${
                        isReceivable ? 'text-sky-700 dark:text-sky-400' : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {formatMoney(pos.totalDueRemainingMinor, d.currency, data.currencies, { masked })}
                    </span>
                  </div>

                  <div className="mt-3">
                    <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                      <span>Capital remboursé : {progress}%</span>
                      <span className="font-mono">
                        {formatMoney(pos.principalPaidMinor, d.currency, data.currencies, { masked })} /{' '}
                        {formatMoney(pos.totalPrincipalMinor, d.currency, data.currencies, { masked })}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${isReceivable ? 'bg-sky-600' : 'bg-amber-500'}`}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                    <p>
                      {d.tranches.length} tranche(s) de capital · Intérêts calculés (non rétroactifs) :{' '}
                      <span className="font-mono">
                        {formatMoney(pos.simpleInterestAccruedMinor, d.currency, data.currencies, { masked })}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Tranches :{' '}
                      {d.tranches
                        .map((t) => `${t.date} (${formatMoney(t.principalMinor, d.currency, data.currencies, { masked })}${t.interestRatePercent ? `, ${t.interestRatePercent}%` : ''})`)
                        .join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-900/10 dark:border-white/10">
                  {d.status !== 'settled' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setPayDebt(d);
                          const acc = matchingAccountsFor(d.workspaceId, d.currency)[0];
                          setPAccId(acc?.id ?? '');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                      >
                        <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                        Remboursement
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTrancheDebt(d);
                          const acc = matchingAccountsFor(d.workspaceId, d.currency)[0];
                          setTAccId(acc?.id ?? '');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-900/15 dark:border-white/15 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        Ajouter capital
                      </button>
                    </>
                  )}
                </div>
              </GlassPanel>
            );
          })
        )}
      </div>

      {showNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleCreateDebt} className="lk-glass-strong rounded-2xl max-w-md w-full p-6 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Nouveau prêt / dette</h3>
              <button type="button" aria-label="Fermer" onClick={() => setShowNew(false)} className="p-1.5 rounded-lg hover:bg-slate-900/5 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Type</span>
                <select value={direction} onChange={(e) => setDirection(e.target.value as DebtDirection)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
                  {Object.entries(DIRECTION_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Espace</span>
                <select value={workspaceId} onChange={(e) => setWorkspaceId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
                  {data.workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>{ws.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Personne / tiers</span>
              <input required value={counterpartyName} onChange={(e) => setCounterpartyName(e.target.value)} placeholder="Nom de la personne ou du tiers" className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Objet</span>
              <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Objet du prêt ou de la dette" className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="block col-span-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Devise</span>
                <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2.5 py-2 text-sm">
                  {data.currencies.map((c) => (
                    <option key={c.code} value={c.code}>{c.code}</option>
                  ))}
                </select>
              </label>
              <label className="block col-span-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Capital</span>
                <input required type="text" inputMode="decimal" value={amountStr} onChange={(e) => setAmountStr(e.target.value)} className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2.5 py-2 text-sm" />
              </label>
              <label className="block col-span-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Intérêt %</span>
                <input type="number" step="0.5" min="0" value={rateStr} onChange={(e) => setRateStr(e.target.value)} className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2.5 py-2 text-sm" />
              </label>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Date d’échéance (facultative)</span>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={postToLedger} onChange={(e) => setPostToLedger(e.target.checked)} />
              Impact immédiat sur le compte sélectionné
            </label>
            {postToLedger && (
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
                {matchingAccountsFor(workspaceId, currency).map((a) => (
                  <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                ))}
              </select>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNew(false)} className="px-4 py-2 text-sm text-slate-600 cursor-pointer">Annuler</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer">Enregistrer</button>
            </div>
          </form>
        </div>
      )}

      {trancheDebt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleAddTranche} className="lk-glass-strong rounded-2xl max-w-md w-full p-6 space-y-3.5">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Nouvelle tranche de capital
            </h3>
            <p className="text-xs text-slate-500">
              {trancheDebt.counterpartyName} — Cette tranche conserve sa propre date et n’affecte jamais rétroactivement les intérêts précédents.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Montant ({trancheDebt.currency})</span>
                <input required type="text" inputMode="decimal" value={tAmountStr} onChange={(e) => setTAmountStr(e.target.value)} className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Intérêt %</span>
                <input type="number" step="0.5" min="0" value={tRateStr} onChange={(e) => setTRateStr(e.target.value)} className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              </label>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Date propre de la tranche</span>
              <input type="date" value={tDate} onChange={(e) => setTDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Compte mouvementé (facultatif)</span>
              <select value={tAccId} onChange={(e) => setTAccId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
                <option value="">Sans mouvement caisse</option>
                {matchingAccountsFor(trancheDebt.workspaceId, trancheDebt.currency).map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Note</span>
              <input value={tNote} onChange={(e) => setTNote(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTrancheDebt(null)} className="px-4 py-2 text-sm text-slate-600 cursor-pointer">Annuler</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-sm font-medium cursor-pointer">Ajouter</button>
            </div>
          </form>
        </div>
      )}

      {payDebt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleRecordPayment} className="lk-glass-strong rounded-2xl max-w-md w-full p-6 space-y-3.5">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Enregistrer un remboursement
            </h3>
            <p className="text-xs text-slate-500">
              {payDebt.counterpartyName} · Reste dû :{' '}
              <strong className="font-mono">
                {formatMoney(computeDebtPosition(payDebt).totalDueRemainingMinor, payDebt.currency, data.currencies)}
              </strong>
            </p>
            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Capital</span>
                <input required type="text" inputMode="decimal" value={pPrincipalStr} onChange={(e) => setPPrincipalStr(e.target.value)} className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2.5 py-2 text-sm" />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Intérêt</span>
                <input type="text" inputMode="decimal" value={pInterestStr} onChange={(e) => setPInterestStr(e.target.value)} className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2.5 py-2 text-sm" />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Frais</span>
                <input type="text" inputMode="decimal" value={pFeeStr} onChange={(e) => setPFeeStr(e.target.value)} className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2.5 py-2 text-sm" />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Date</span>
                <input type="date" value={pDate} onChange={(e) => setPDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Compte</span>
                <select value={pAccId} onChange={(e) => setPAccId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
                  {matchingAccountsFor(payDebt.workspaceId, payDebt.currency).map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Note</span>
              <input value={pNote} onChange={(e) => setPNote(e.target.value)} placeholder="ex. Versement partiel 2" className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayDebt(null)} className="px-4 py-2 text-sm text-slate-600 cursor-pointer">Annuler</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium cursor-pointer">Enregistrer le paiement</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
