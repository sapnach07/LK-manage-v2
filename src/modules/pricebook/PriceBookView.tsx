import React, { useMemo, useState } from 'react';
import { Plus, TrendingUp, X } from 'lucide-react';
import type { PriceBookDomain, PriceObservation, PriceReference } from '../../core/types';
import type { SnapshotData } from '../../core/storage/db';
import { analyzePriceVariation, filterByWorkspace, generateId } from '../../core/ledger/ledger';
import { formatMoney, getCurrencyMeta, parseToMinor } from '../../core/money/money';
import { GlassPanel, SectionHeader } from '../../ui/components/GlassPanel';

interface PriceBookViewProps {
  data: SnapshotData;
  masked: boolean;
  onAddReference: (ref: PriceReference) => Promise<void>;
  onAddObservation: (ref: PriceReference, obs: PriceObservation) => Promise<void>;
}

const DOMAIN_LABELS: Record<PriceBookDomain, string> = {
  transport: 'Transport',
  food: 'Alimentation',
  communication: 'Communication',
  services: 'Services',
  business_purchase: 'Achats pro',
  sale_price: 'Prix de vente',
};

const DAYS_FR = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

export const PriceBookView: React.FC<PriceBookViewProps> = ({
  data,
  masked,
  onAddReference,
  onAddObservation,
}) => {
  const [domainFilter, setDomainFilter] = useState<'all' | PriceBookDomain>('all');
  const [showNew, setShowNew] = useState(false);
  const [obsTarget, setObsTarget] = useState<PriceReference | null>(null);

  const [label, setLabel] = useState('');
  const [domain, setDomain] = useState<PriceBookDomain>('transport');
  const [currency, setCurrency] = useState('CDF');
  const [usualStr, setUsualStr] = useState('');
  const [unit, setUnit] = useState('Trajet');

  const [obsPrice, setObsPrice] = useState('');
  const [obsDate, setObsDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [obsCond, setObsCond] = useState('Normal');
  const [obsNote, setObsNote] = useState('');

  const defaultWs =
    data.settings.activeWorkspaceId === 'consolidated' ? data.workspaces[0]?.id ?? 'ws_personal' : data.settings.activeWorkspaceId;

  const refs = useMemo(() => {
    const base = filterByWorkspace(data.priceBook, data.settings.activeWorkspaceId);
    return domainFilter === 'all' ? base : base.filter((r) => r.domain === domainFilter);
  }, [data.priceBook, data.settings.activeWorkspaceId, domainFilter]);

  return (
    <div>
      <SectionHeader
        title="Référentiel des prix & trajets"
        subtitle="Conserve l’historique daté des prix habituels sans jamais écraser les anciens relevés."
        action={
          <button
            type="button"
            onClick={() => setShowNew(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Nouvelle référence
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl lk-glass mb-5 w-fit">
        <button
          type="button"
          onClick={() => setDomainFilter('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
            domainFilter === 'all' ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Tous
        </button>
        {(Object.entries(DOMAIN_LABELS) as [PriceBookDomain, string][]).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setDomainFilter(k)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
              domainFilter === k ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {refs.length === 0 ? (
          <GlassPanel className="p-10 text-center lg:col-span-2 space-y-2">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Aucune référence de prix enregistrée.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ajoutez vos trajets, articles ou tarifs réels pour suivre leur évolution dans le temps.
            </p>
          </GlassPanel>
        ) : (
        refs.map((ref) => {
          const stats = analyzePriceVariation(ref);
          return (
            <GlassPanel key={ref.id} className="p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">
                      {DOMAIN_LABELS[ref.domain]}{ref.unit ? ` · ${ref.unit}` : ''}
                    </p>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                      {ref.label}
                    </h3>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">Prix habituel</p>
                    <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                      {formatMoney(ref.usualAmountMinor, ref.currency, data.currencies, { masked })}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400 mt-3">
                  <span>Min : <strong className="font-mono">{formatMoney(stats.minMinor, ref.currency, data.currencies, { masked })}</strong></span>
                  <span>Moy : <strong className="font-mono">{formatMoney(stats.averageMinor, ref.currency, data.currencies, { masked })}</strong></span>
                  <span>Max : <strong className="font-mono">{formatMoney(stats.maxMinor, ref.currency, data.currencies, { masked })}</strong></span>
                  {stats.variationPercentFromUsual !== 0 && (
                    <span className={stats.isUnusual ? 'text-amber-700 dark:text-amber-400 font-medium inline-flex items-center gap-1' : ''}>
                      <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                      Dernier : {stats.variationPercentFromUsual > 0 ? '+' : ''}{stats.variationPercentFromUsual}%
                    </span>
                  )}
                </div>

                <ul className="mt-3 divide-y divide-slate-900/5 dark:divide-white/5 text-xs max-h-36 overflow-y-auto">
                  {[...ref.observations]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((obs) => (
                      <li key={obs.id} className="py-1.5 flex items-center justify-between gap-2">
                        <span className="text-slate-600 dark:text-slate-400 truncate">
                          {obs.date} ({obs.dayOfWeek}) · {obs.conditions ?? 'Normal'}
                          {obs.notes ? ` — ${obs.notes}` : ''}
                        </span>
                        <span className="font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatMoney(obs.amountMinor, obs.currency, data.currencies, { masked })}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-slate-900/10 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setObsTarget(ref);
                    setObsPrice(String(ref.usualAmountMinor / Math.pow(10, getCurrencyMeta(ref.currency, data.currencies).decimals)));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-900/15 dark:border-white/15 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Nouveau relevé de prix
                </button>
              </div>
            </GlassPanel>
          );
        })
        )}
      </div>

      {showNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const meta = getCurrencyMeta(currency, data.currencies);
              const usualAmountMinor = parseToMinor(usualStr, meta.decimals);
              if (!label.trim() || usualAmountMinor <= 0) return;
              const today = new Date();
              const isoDate = today.toISOString().slice(0, 10);
              await onAddReference({
                id: generateId('pb'),
                workspaceId: defaultWs,
                domain,
                label: label.trim(),
                unit: unit.trim() || undefined,
                currency,
                usualAmountMinor,
                observations: [
                  {
                    id: generateId('obs'),
                    date: isoDate,
                    dayOfWeek: DAYS_FR[today.getDay()],
                    amountMinor: usualAmountMinor,
                    currency,
                    conditions: 'Relevé initial',
                  },
                ],
                createdAt: today.toISOString(),
              });
              setLabel('');
              setUsualStr('');
              setShowNew(false);
            }}
            className="lk-glass-strong rounded-2xl max-w-md w-full p-6 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Nouvelle référence</h3>
              <button type="button" aria-label="Fermer" onClick={() => setShowNew(false)} className="p-1.5 rounded-lg hover:bg-slate-900/5 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Libellé / trajet</span>
              <input required value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Libellé ou trajet réel" className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Domaine</span>
                <select value={domain} onChange={(e) => setDomain(e.target.value as PriceBookDomain)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
                  {(Object.entries(DOMAIN_LABELS) as [PriceBookDomain, string][]).map(([k, lbl]) => (
                    <option key={k} value={k}>{lbl}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Unité</span>
                <input value={unit} onChange={(e) => setUnit(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Prix habituel</span>
                <input required type="text" inputMode="decimal" value={usualStr} onChange={(e) => setUsualStr(e.target.value)} className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Devise</span>
                <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm">
                  {data.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNew(false)} className="px-4 py-2 text-sm text-slate-600 cursor-pointer">Annuler</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-sm font-medium cursor-pointer">Enregistrer</button>
            </div>
          </form>
        </div>
      )}

      {obsTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const meta = getCurrencyMeta(obsTarget.currency, data.currencies);
              const amountMinor = parseToMinor(obsPrice, meta.decimals);
              if (amountMinor <= 0) return;
              const dObj = new Date(obsDate + 'T12:00:00');
              await onAddObservation(obsTarget, {
                id: generateId('obs'),
                date: obsDate,
                dayOfWeek: DAYS_FR[dObj.getDay()] ?? '—',
                amountMinor,
                currency: obsTarget.currency,
                conditions: obsCond.trim() || undefined,
                notes: obsNote.trim() || undefined,
              });
              setObsTarget(null);
              setObsNote('');
            }}
            className="lk-glass-strong rounded-2xl max-w-md w-full p-6 space-y-3.5"
          >
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Relevé — {obsTarget.label}
            </h3>
            <p className="text-xs text-slate-500">Ajouté à l’historique sans effacer les prix précédents.</p>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Prix constaté ({obsTarget.currency})</span>
                <input required type="text" inputMode="decimal" value={obsPrice} onChange={(e) => setObsPrice(e.target.value)} className="mt-1 w-full font-mono rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Date</span>
                <input type="date" value={obsDate} onChange={(e) => setObsDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
              </label>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Conditions</span>
              <input value={obsCond} onChange={(e) => setObsCond(e.target.value)} placeholder="Normal, Pluie, Heure de pointe..." className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Observation</span>
              <input value={obsNote} onChange={(e) => setObsNote(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setObsTarget(null)} className="px-4 py-2 text-sm text-slate-600 cursor-pointer">Annuler</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-sm font-medium cursor-pointer">Ajouter</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
