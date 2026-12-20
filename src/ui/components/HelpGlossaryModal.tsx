import React from 'react';
import { X } from 'lucide-react';

const GLOSSARY = [
  { term: 'Trésorerie disponible', def: 'Somme exacte des soldes des comptes et caisses confirmés, séparée par devise.' },
  { term: 'Prêt accordé / Emprunt reçu', def: 'Mouvements de capital qui modifient la trésorerie sans être comptés comme dépense ni revenu.' },
  { term: 'Remboursement', def: 'Séparé entre capital (neutre sur le résultat) et intérêts ou frais (pris en compte dans le résultat).' },
  { term: 'Transfert interne', def: 'Déplacement d’argent entre deux de vos comptes. Neutre pour les revenus et dépenses (seuls les frais éventuels sont enregistrés).' },
  { term: 'Épargne réservée', def: 'Somme affectée à un objectif précis sans créer artificiellement une seconde dépense.' },
  { term: 'Résultat net commercial', def: 'Ventes confirmées moins coût des ventes, charges d’exploitation et frais — distinct de la trésorerie encaissée.' },
  { term: 'Opération planifiée / En attente', def: 'Échéance ou saisie provisoire qui ne modifie jamais vos soldes réels avant confirmation.' },
  { term: 'Clôture financière', def: 'Verrouillage traçable d’une période avec historique de contrôle et réouverture motivée.' },
  { term: 'Empreinte SHA-256', def: 'Code de vérification cryptographique garantissant qu’une sauvegarde n’a été ni altérée ni corrompue.' },
];

export const HelpGlossaryModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true" aria-label="Guide et glossaire financier">
      <div className="lk-glass-strong rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-900/10 dark:border-white/10">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Guide & glossaire LK Manage
          </h2>
          <button
            type="button"
            aria-label="Fermer le guide"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-6 space-y-5">
          <section>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-2">
              Principes du Grand Livre unifié
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              LK Manage fonctionne hors ligne en local dans votre navigateur (IndexedDB) et conserve chaque devise (CDF, USD et autres) séparément sans jamais convertir silencieusement vos montants. Les opérations confirmées ne sont jamais supprimées discrètement : toute annulation reste traçable dans l’historique.
            </p>
          </section>
          <section>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Glossaire financier simple
            </h3>
            <dl className="divide-y divide-slate-900/10 dark:divide-white/10">
              {GLOSSARY.map((item) => (
                <div key={item.term} className="py-2.5">
                  <dt className="text-sm font-medium text-slate-900 dark:text-slate-100">{item.term}</dt>
                  <dd className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">{item.def}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
};
