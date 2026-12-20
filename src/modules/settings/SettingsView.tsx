import React, { useState } from 'react';
import { Shield, Download, Upload, Lock, Sun, Moon, Plus } from 'lucide-react';
import type {
  AppSettings,
  CurrencyDefinition,
  ExchangeRateRecord,
  ModuleToggleMap,
  Workspace,
} from '../../core/types';
import type { SnapshotData } from '../../core/storage/db';
import { generateId } from '../../core/ledger/ledger';
import { generateSaltHex, hashSecretPBKDF2, isWeakPin } from '../../core/security/crypto';
import { exportBackupJSON, inspectBackupText, restoreFromPayload, type ImportInspectionResult } from '../../core/backup/backup';
import { defaultLKCoreAdapter } from '../../core/lkcore/adapter';
import { GlassPanel, SectionHeader } from '../../ui/components/GlassPanel';
import { PWAInstallButton } from '../../ui/components/PWAInstallButton';

interface SettingsViewProps {
  data: SnapshotData;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onAddWorkspace: (ws: Workspace) => Promise<void>;
  onAddCurrency: (cur: CurrencyDefinition) => Promise<void>;
  onAddRate: (rate: ExchangeRateRecord) => Promise<void>;
  onLockNow: () => void;
  onRefreshAll: () => Promise<void>;
}

const MODULE_LABELS: Record<keyof ModuleToggleMap, string> = {
  debts: 'Dettes & créances',
  budgets: 'Budgets',
  savings: 'Épargne',
  subscriptions: 'Abonnements',
  business: 'Espace commercial',
  pricebook: 'Référentiel prix',
  documents: 'Documents',
  calendar: 'Calendrier',
  closings: 'Clôtures',
  assistant: 'LK AI & Simulateur',
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  data,
  onUpdateSettings,
  onAddWorkspace,
  onAddCurrency,
  onAddRate,
  onLockNow,
  onRefreshAll,
}) => {
  const { settings } = data;
  const lkCoreStatus = defaultLKCoreAdapter.getStatus();

  // PIN config
  const [newPin, setNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState('');
  const [pinErr, setPinErr] = useState('');

  // Backup / Restore
  const [encPassphrase, setEncPassphrase] = useState('');
  const [importPassphrase, setImportPassphrase] = useState('');
  const [importInspection, setImportInspection] = useState<ImportInspectionResult | null>(null);
  const [importFileText, setImportFileText] = useState('');
  const [restoreMsg, setRestoreMsg] = useState('');

  // New workspace / currency / FX rate
  const [wsName, setWsName] = useState('');
  const [curCode, setCurCode] = useState('');
  const [curName, setCurName] = useState('');
  const [curSym, setCurSym] = useState('');
  const [fxRate, setFxRate] = useState('');

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinErr('');
    setPinMsg('');
    const check = isWeakPin(newPin);
    if (check.weak) {
      setPinErr(check.reason ?? 'PIN refusé.');
      return;
    }
    const salt = generateSaltHex();
    const hash = await hashSecretPBKDF2(newPin, salt);
    await onUpdateSettings({
      security: {
        ...settings.security,
        pinEnabled: true,
        pinSalt: salt,
        pinHash: hash,
        failedAttempts: 0,
        lockedUntil: undefined,
      },
    });
    setNewPin('');
    setPinMsg('Code PIN enregistré avec hachage PBKDF2-SHA256.');
  };

  const handleDisablePin = async () => {
    await onUpdateSettings({
      security: {
        ...settings.security,
        pinEnabled: false,
        pinSalt: undefined,
        pinHash: undefined,
        failedAttempts: 0,
        lockedUntil: undefined,
      },
    });
    setPinMsg('Verrouillage PIN désactivé.');
  };

  const handleFileInspect = async (file: File) => {
    const text = await file.text();
    setImportFileText(text);
    setRestoreMsg('');
    const res = await inspectBackupText(text, data.ledgerEntries, importPassphrase || undefined);
    setImportInspection(res);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Paramètres, sécurité & sauvegardes"
        subtitle="Personnalisation complète, chiffrement Web Crypto API et transfert manuel Android ↔ Windows vérifié par SHA-256."
        action={<PWAInstallButton label="Installer sur cet appareil" />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Appearance & Language */}
        <GlassPanel className="p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Apparence & langue
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void onUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-900/15 dark:border-white/15 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              Thème : {settings.theme === 'dark' ? 'Sombre' : 'Clair'}
            </button>
            <button
              type="button"
              onClick={() => void onUpdateSettings({ language: settings.language === 'fr' ? 'en' : 'fr' })}
              className="rounded-xl border border-slate-900/15 dark:border-white/15 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              Langue : {settings.language === 'fr' ? 'Français' : 'English'}
            </button>
          </div>
          <label className="flex items-center justify-between text-sm text-slate-700 dark:text-slate-300">
            <span>Effets translucides LK Liquid Glass</span>
            <input
              type="checkbox"
              checked={settings.glassEffects}
              onChange={(e) => void onUpdateSettings({ glassEffects: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between text-sm text-slate-700 dark:text-slate-300">
            <span>Mode confidentialité (masquer les montants)</span>
            <input
              type="checkbox"
              checked={settings.security.privacyMode}
              onChange={(e) =>
                void onUpdateSettings({
                  security: { ...settings.security, privacyMode: e.target.checked },
                })
              }
            />
          </label>
        </GlassPanel>

        {/* Security & PIN */}
        <GlassPanel className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <Shield className="h-4 w-4 text-blue-700 dark:text-blue-400" /> Sécurité locale
            </h2>
            {settings.security.pinEnabled && (
              <button
                type="button"
                onClick={onLockNow}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5" /> Verrouiller
              </button>
            )}
          </div>
          <form onSubmit={handleSetPin} className="flex gap-2">
            <label htmlFor="lk-new-pin" className="sr-only">Nouveau code PIN</label>
            <input
              id="lk-new-pin"
              type="password"
              inputMode="numeric"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
              placeholder="PIN 4 à 8 chiffres (0000 interdit)"
              className="flex-1 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm font-mono"
            />
            <button type="submit" className="rounded-xl bg-blue-700 hover:bg-blue-800 text-white px-4 py-2 text-sm font-medium cursor-pointer whitespace-nowrap">
              {settings.security.pinEnabled ? 'Modifier PIN' : 'Activer PIN'}
            </button>
          </form>
          {settings.security.pinEnabled && (
            <button type="button" onClick={() => void handleDisablePin()} className="text-xs text-rose-700 dark:text-rose-400 hover:underline cursor-pointer">
              Désactiver le verrouillage PIN
            </button>
          )}
          {pinErr && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{pinErr}</p>}
          {pinMsg && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{pinMsg}</p>}
          <label className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
            <span>Verrouillage automatique (minutes d’inactivité)</span>
            <select
              value={settings.security.autoLockMinutes}
              onChange={(e) =>
                void onUpdateSettings({
                  security: { ...settings.security, autoLockMinutes: Number(e.target.value) },
                })
              }
              className="rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2 py-1"
            >
              <option value={0}>Désactivé</option>
              <option value={2}>2 min</option>
              <option value={5}>5 min</option>
              <option value={10}>10 min</option>
              <option value={30}>30 min</option>
            </select>
          </label>
        </GlassPanel>

        {/* Backup & Manual Transfer */}
        <GlassPanel className="p-5 space-y-4 lg:col-span-2">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Sauvegardes locales & transfert manuel sécurisé (SHA-256)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Exportez un instantané vérifié par empreinte SHA-256. Ajoutez un mot de passe (≥ 6 caractères) pour chiffrer en AES-256-GCM.
              </p>
              <input
                type="password"
                value={encPassphrase}
                onChange={(e) => setEncPassphrase(e.target.value)}
                placeholder="Mot de passe de chiffrement (facultatif)"
                className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={async () => {
                  await exportBackupJSON(data, { passphrase: encPassphrase, reason: 'manual' });
                  setEncPassphrase('');
                  await onRefreshAll();
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white px-4 py-2 text-sm font-medium cursor-pointer"
              >
                <Download className="h-4 w-4" /> Exporter une sauvegarde
              </button>
              {data.backupHistory.length > 0 && (
                <ul className="text-[11px] text-slate-500 space-y-1 pt-2">
                  {data.backupHistory.slice(0, 4).map((b) => (
                    <li key={b.id} className="font-mono truncate">
                      {b.createdAt.slice(0, 10)} · {b.entriesCount} op. · {b.checksumSha256.slice(0, 12)}…
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Importez un fichier depuis Android ou Windows. LK Manage vérifie l’empreinte SHA-256, affiche un aperçu et crée automatiquement une sauvegarde de secours avant restauration.
              </p>
              <input
                type="password"
                value={importPassphrase}
                onChange={(e) => setImportPassphrase(e.target.value)}
                placeholder="Mot de passe si la sauvegarde est chiffrée"
                className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm"
              />
              <label className="inline-flex items-center gap-2 rounded-xl border border-slate-900/15 dark:border-white/15 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 cursor-pointer hover:bg-slate-900/5 dark:hover:bg-white/10">
                <Upload className="h-4 w-4" />
                <span>Vérifier un fichier de sauvegarde</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileInspect(f);
                    e.target.value = '';
                  }}
                />
              </label>

              {importInspection && (
                <div className={`rounded-xl p-3 text-xs ${importInspection.valid ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-600/20' : 'bg-rose-50 dark:bg-rose-950/30 border border-rose-600/20'}`}>
                  {!importInspection.valid ? (
                    <div className="space-y-2">
                      <p className="text-rose-700 dark:text-rose-300 font-medium">{importInspection.error}</p>
                      {importInspection.needsPassphrase && importFileText && (
                        <button
                          type="button"
                          onClick={async () => setImportInspection(await inspectBackupText(importFileText, data.ledgerEntries, importPassphrase))}
                          className="rounded-lg bg-blue-700 text-white px-3 py-1 cursor-pointer"
                        >
                          Déchiffrer & vérifier
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                        Intégrité SHA-256 confirmée — Aperçu avant import :
                      </p>
                      <p className="text-slate-700 dark:text-slate-300">
                        {importInspection.summary?.workspaces} espaces · {importInspection.summary?.accounts} comptes · {importInspection.summary?.ledgerEntries} opérations ({importInspection.summary?.duplicateLedgerIds} doublon(s) existant(s))
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await restoreFromPayload(importInspection.payload!, data, 'merge');
                            setImportInspection(null);
                            setRestoreMsg('Import avec fusion terminé (sauvegarde de secours créée).');
                            await onRefreshAll();
                          }}
                          className="rounded-lg bg-blue-700 text-white px-3 py-1.5 font-medium cursor-pointer"
                        >
                          Fusionner
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await restoreFromPayload(importInspection.payload!, data, 'replace');
                            setImportInspection(null);
                            setRestoreMsg('Restauration complète effectuée (sauvegarde de secours créée).');
                            await onRefreshAll();
                          }}
                          className="rounded-lg bg-rose-700 text-white px-3 py-1.5 font-medium cursor-pointer"
                        >
                          Remplacer tout
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {restoreMsg && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{restoreMsg}</p>}
            </div>
          </div>
        </GlassPanel>

        {/* Modules Toggle */}
        <GlassPanel className="p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Modules actifs
          </h2>
          <div className="grid grid-cols-2 gap-2.5 text-sm">
            {(Object.keys(MODULE_LABELS) as (keyof ModuleToggleMap)[]).map((k) => (
              <label key={k} className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.modules[k]}
                  onChange={(e) =>
                    void onUpdateSettings({
                      modules: { ...settings.modules, [k]: e.target.checked },
                    })
                  }
                />
                <span className="text-xs">{MODULE_LABELS[k]}</span>
              </label>
            ))}
          </div>
        </GlassPanel>

        {/* Workspaces & Currencies */}
        <GlassPanel className="p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Espaces, devises & taux manuels
          </h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!wsName.trim()) return;
              await onAddWorkspace({
                id: generateId('ws'),
                name: wsName.trim(),
                type: 'business',
                defaultCurrency: 'USD',
                accentColor: '#0f766e',
                createdAt: new Date().toISOString(),
              });
              setWsName('');
            }}
            className="flex gap-2"
          >
            <input value={wsName} onChange={(e) => setWsName(e.target.value)} placeholder="Nouvel espace professionnel..." className="flex-1 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-3 py-2 text-sm" />
            <button type="submit" className="rounded-xl bg-blue-700 text-white px-3 py-2 text-xs font-medium cursor-pointer inline-flex items-center gap-1">
              <Plus className="h-3.5 w-3.5" /> Créer
            </button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const r = Number(fxRate);
              if (!Number.isFinite(r) || r <= 0) return;
              await onAddRate({
                id: generateId('fx'),
                from: 'USD',
                to: 'CDF',
                rate: r,
                effectiveDate: new Date().toISOString().slice(0, 10),
                note: 'Saisie manuelle',
                createdAt: new Date().toISOString(),
              });
              setFxRate('');
            }}
            className="flex items-center gap-2 text-xs"
          >
            <span className="text-slate-600 dark:text-slate-300 whitespace-nowrap">1 USD =</span>
            <input
              type="number"
              step="any"
              min="0.01"
              required
              placeholder="Saisir le taux"
              value={fxRate}
              onChange={(e) => setFxRate(e.target.value)}
              className="w-32 font-mono rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2.5 py-1.5"
            />
            <span className="text-slate-600 dark:text-slate-300">CDF</span>
            <button type="submit" className="rounded-lg border border-slate-900/15 dark:border-white/15 px-3 py-1.5 font-medium cursor-pointer">Enregistrer taux</button>
          </form>
          {data.exchangeRates.length === 0 ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Aucun taux de change manuel enregistré. Aucun taux n’est inventé par l’application.
            </p>
          ) : (
            <ul className="divide-y divide-slate-900/5 dark:divide-white/5 text-[11px] text-slate-600 dark:text-slate-400">
              {[...data.exchangeRates]
                .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))
                .slice(0, 4)
                .map((r) => (
                  <li key={r.id} className="py-1 flex justify-between font-mono">
                    <span>1 {r.from} = {r.rate} {r.to}</span>
                    <span>{r.effectiveDate}</span>
                  </li>
                ))}
            </ul>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const code = curCode.trim().toUpperCase();
              if (code.length < 3 || !curName.trim()) return;
              await onAddCurrency({ code, name: curName.trim(), symbol: curSym.trim() || code, decimals: 2 });
              setCurCode('');
              setCurName('');
              setCurSym('');
            }}
            className="grid grid-cols-4 gap-2"
          >
            <input value={curCode} onChange={(e) => setCurCode(e.target.value)} placeholder="Code" maxLength={5} className="rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2.5 py-1.5 text-xs uppercase font-mono" />
            <input value={curName} onChange={(e) => setCurName(e.target.value)} placeholder="Nom devise" className="col-span-2 rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/80 dark:bg-slate-900/75 px-2.5 py-1.5 text-xs" />
            <button type="submit" className="rounded-lg border border-slate-900/15 dark:border-white/15 px-2 py-1.5 text-xs font-medium cursor-pointer">+ Devise</button>
          </form>
        </GlassPanel>

        {/* LK Core Future Integration Status (honest) */}
        <GlassPanel className="p-5 lg:col-span-2">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Intégration écosystème LK Core
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
            {lkCoreStatus.note}
          </p>
        </GlassPanel>
      </div>
    </div>
  );
};
