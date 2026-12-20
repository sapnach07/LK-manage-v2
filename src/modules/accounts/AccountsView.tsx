import React, { useMemo, useState } from 'react';
import { Archive, Plus, Scale, X } from 'lucide-react';
import type { Account, AccountKind, LedgerEntry } from '../../core/types';
import type { SnapshotData } from '../../core/storage/db';
import { computeAccountBalances, filterByWorkspace, generateId } from '../../core/ledger/ledger';
import { formatMoney, getCurrencyMeta, parseToMinor } from '../../core/money/money';
import { GlassPanel, SectionHeader } from '../../ui/components/GlassPanel';

interface AccountsViewProps {
  data: SnapshotData;
  masked: boolean;
  onCreateAccount: (account: Account) => Promise<void>;
  onToggleArchive: (account: Account) => Promise<void>;
  onReconcile: (account: Account, actualMinor: number, diffEntry?: LedgerEntry) => Promise<void>;
}

const KIND_LABELS: Record<AccountKind, string> = {
  cash: 'Espèces',
  bank: 'Banque',
  mobile_money: 'Mobile Money',
  wallet: 'Portefeuille / Épargne',
  business_register: 'Caisse professionnelle',
  custom: 'Personnalisé',
};

export const AccountsView: React.FC<AccountsViewProps> = ({
  data,
  masked,
  onCreateAccount,
  onToggleArchive,
  onReconcile,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<AccountKind>('cash');
  const [currency, setCurrency] = useState('USD');
  const [workspaceId, setWorkspaceId] = useState(
    data.settings.activeWorkspaceId === 'consolidated' ? data.workspaces[0]?.id ?? 'ws_personal' : data.settings.activeWorkspaceId
  );
  const [initialStr, setInitialStr] = useState('0');
  const [institution, setInstitution] = useState('');

  const [reconcileTarget, setReconcileTarget] = useState<Account | null>(null);
  const [countedStr, setCountedStr] = useState('');

  const balances = useMemo(
    () => computeAccountBalances(data.accounts, data.ledgerEntries),
    [data.accounts, data.ledgerEntries]
  );

  const visibleAccounts = useMemo(
    () => filterByWorkspace(data.accounts, data.settings.activeWorkspaceId),
    [data.accounts, data.settings.activeWorkspaceId]
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const meta = getCurrencyMeta(currency, data.currencies);
    await onCreateAccount({
      id: generateId('acc'),
      workspaceId,
      name: name.trim(),
      kind,
      currency,
      initialBalanceMinor: parseToMinor(initialStr, meta.decimals),
      institution: institution.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    setName('');
    setInitialStr('0');
    setInstitution('');
    setShowAdd(false);
  };

  const handleReconcile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconcileTarget) return;
    const meta = getCurrencyMeta(reconcileTarget.currency, data.currencies);
    const countedMinor = parseToMinor(countedStr, meta.decimals);
    const currentMinor = balances[reconcileTarget.id]?.balanceMinor ?? 0;
    const diff = countedMinor - currentMinor;
    const nowIso = new Date().toISOString();

    let diffEntry: LedgerEntry | undefined;
    if (diff !== 0) {
      diffEntry = {
        id: generateId('adj'),
        workspaceId: reconcileTarget.workspaceId,
        type: 'adjustment',
        status: 'confirmed',
        amountMinor: Math.abs(diff),
        currency: reconcileTarget.currency,
        accountId: reconcileTarget.id,
        date: nowIso.slice(0, 10),
        category: 'Ajustement',
        subcategory: diff < 0 ? 'decrease' : 'increase',
        description: `Rapprochement physique — ${reconcileTarget.name}`,
        origin: 'reconciliation',
        history: [{ at: nowIso, action: 'reconciled', note: `Écart constaté : ${formatMoney(diff, reconcileTarget.currency, data.currencies, { signed: true })}` }],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    }
    await onReconcile(reconcileTarget, countedMinor, diffEntry);
    setReconcileTarget(null);
    setCountedStr('');
  };

  return (
    <div>
      <SectionHeader
        title="Comptes & caisses"
        subtitle="Espèces, banques, Mobile Money, coffres et caisses professionnelles avec comptage physique traçable."
        action={
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Nouveau compte
          </button>
        }
      />

      {visibleAccounts.length === 0 ? (
        <GlassPanel className="p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Aucun compte ni aucune caisse enregistré.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Créez votre premier compte (espèces, banque, Mobile Money ou caisse pro) avec son solde réel.
          </p>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Créer mon premier compte
          </button>
        </GlassPanel>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleAccounts.map((acc) => {
          const bal = balances[acc.id];
          const wsName = data.workspaces.find((w) => w.id === acc.workspaceId)?.name ?? '';
          return (
            <GlassPanel key={acc.id} className={`p-5 flex flex-col justify-between ${acc.archived ? 'opacity-60' : ''}`}>
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                      {acc.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {KIND_LABELS[acc.kind]} · {wsName}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
                    {acc.currency}
                  </span>
                </div>

                <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white mt-4">
                  {formatMoney(bal?.balanceMinor ?? 0, acc.currency, data.currencies, { masked })}
                </p>

                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                  {bal?.confirmedCount ?? 0} opération(s) confirmée(s)
                  {acc.lastReconciledAt ? ` · Pointé le ${acc.lastReconciledAt.slice(0, 10)}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2 mt-5 pt-3 border-t border-slate-900/10 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    const meta = getCurrencyMeta(acc.currency, data.currencies);
                    setReconcileTarget(acc);
                    setCountedStr(String((bal?.balanceMinor ?? 0) / Math.pow(10, meta.decimals)));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-900/10 dark:border-white/15 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                  Rapprocher
                </button>
                <button
                  type="button"
                  onClick={() => void onToggleArchive(acc)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  {acc.archived ? 'Restaurer' : 'Archiver'}
                </button>
              </div>
            </GlassPanel>
          );
        })}
      </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleAdd} className="lk-glass-strong rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Créer un compte ou une caisse
              </h3>
              <button type="button" aria-label="Fermer" onClick={() => setShowAdd(false)} className="p-1.5 rounded-lg hover:bg-slate-900/5 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Nom</span>
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom du compte ou de la caisse" className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Espace</span>
                <select value={workspaceId} onChange={(e) => setWorkspaceId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
                  {data.workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>{ws.name}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Devise</span>
                <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
                  {data.currencies.map((c) => (
                    <option key={c.code} value={c.code}>{c.code}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Type</span>
                <select value={kind} onChange={(e) => setKind(e.target.value as AccountKind)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
                  {Object.entries(KIND_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Solde initial</span>
                <input type="text" inputMode="decimal" value={initialStr} onChange={(e) => setInitialStr(e.target.value)} className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              </label>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Établissement (facultatif)</span>
              <input value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Banque ou opérateur" className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm text-slate-600 cursor-pointer">Annuler</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer">Créer</button>
            </div>
          </form>
        </div>
      )}

      {reconcileTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleReconcile} className="lk-glass-strong rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Rapprochement physique — {reconcileTarget.name}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Solde théorique dans le Grand Livre :{' '}
              <strong className="font-mono">
                {formatMoney(balances[reconcileTarget.id]?.balanceMinor ?? 0, reconcileTarget.currency, data.currencies)}
              </strong>
            </p>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Montant réellement compté ({reconcileTarget.currency})
              </span>
              <input
                required
                type="text"
                inputMode="decimal"
                value={countedStr}
                onChange={(e) => setCountedStr(e.target.value)}
                className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm"
              />
            </label>
            <p className="text-[11px] text-slate-500">
              Si un écart existe, une écriture d’ajustement traçable sera ajoutée dans le Grand Livre.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReconcileTarget(null)} className="px-4 py-2 text-sm text-slate-600 cursor-pointer">Annuler</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium cursor-pointer">Valider le rapprochement</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
