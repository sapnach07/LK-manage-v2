/**
 * LK Core Ecosystem Integration Adapter Contract
 *
 * IMPORTANT: LK Core is not yet connected to this application.
 * No fake API calls or simulated synchronization are implemented here.
 * Once the official LK Core repository and specification are provided,
 * implement `LKCoreBridgeAdapter` cleanly without compromising LK Manage's local-first autonomy.
 */

export interface LKCoreSyncEnvelope {
  sourceApp: 'lk-manage';
  schemaVersion: number;
  exportedAt: string;
  workspaceIds: string[];
  checksumSha256: string;
}

export interface LKCoreConnectionState {
  connected: boolean;
  repositoryLinked: boolean;
  note: string;
}

export interface LKCoreBridgeAdapter {
  getStatus(): LKCoreConnectionState;
  validateEnvelope(envelope: LKCoreSyncEnvelope): { valid: boolean; reason?: string };
}

export const defaultLKCoreAdapter: LKCoreBridgeAdapter = {
  getStatus(): LKCoreConnectionState {
    return {
      connected: false,
      repositoryLinked: false,
      note: 'En attente de l’accès officiel au dépôt LK Core. LK Manage fonctionne de manière totalement autonome hors ligne.',
    };
  },
  validateEnvelope(envelope: LKCoreSyncEnvelope) {
    if (!envelope.checksumSha256 || envelope.checksumSha256.length < 32) {
      return { valid: false, reason: 'Empreinte SHA-256 manquante ou invalide.' };
    }
    return { valid: true };
  },
};
