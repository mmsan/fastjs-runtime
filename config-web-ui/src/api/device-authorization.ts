/** Trusted local Host bridge only. Never mount these operations on the public API listener. */
export interface DeviceGrant { id: string; name: string; category?: string; apis: string[]; revision: string; paused?: boolean; connectedAt?: number; tokens?: { id: string; createdAt?: number }[] }
export interface DeviceAuthorizationSnapshot {
  revision: string; devices: DeviceGrant[]; apis: { id: string; label: string }[];
  lanAddresses?: string[];
  guideUrl?: string; caFingerprint?: string;
  httpsPreparation?: 'ready' | 'preparing' | 'native-open-required' | 'backup-required' | 'recovery-required' | 'identity-invalid' | 'backup-unlock-required' | 'history-invalid' | 'network-required' | 'disabled' | 'unavailable';
}
export type DeviceLinkRequest =
  | { action: 'open'; deviceId: string; scan: true; revision: string; operationId: string }
  | { action: 'open'; scan?: true; name: string; autoName?: boolean; apis: string[]; zeroScope?: true; registerOnly?: true; revision: string; operationId: string }
  | { action: 'update'; id: string; name: string; autoName?: boolean; apis: string[]; zeroScope?: true; registerOnly?: true; revision: string; operationId: string }
  | { action: 'lease' | 'cancel'; id: string }
export interface DeviceLinkState {
  id: string; url: string; expiresAt: number; status: 'pending' | 'waiting' | 'approving' | 'reserved' | 'closed' | 'scanned';
  /** Owner-only, present only in the response to an opted-in scan open while pending. */
  scanProof?: string;
  /** Owner-only, four digits while pending; empty once consumed or closed. Never encode in the public URL. */
  pairingCode: string;
  apis: string[]; name: string; autoName: boolean;
}
/** Reject old or malformed owner replies without accepting a public-link-only pairing flow. */
export function hasValidDevicePairingCode(value: DeviceLinkState): boolean {
  return !!value && ['pending', 'waiting', 'approving', 'reserved', 'closed', 'scanned'].includes(value.status) &&
    (value.status === 'pending' ? typeof value.pairingCode === 'string' && /^[0-9]{4}$/.test(value.pairingCode) : value.pairingCode === '')
}
export type DeviceScopeSaveRequest = { id: string; apis: string[]; name?: string; zeroScope?: true; revision: string; operationId: string }
export type LocalDeviceScopeReceipt =
  | { status: 'saved'; operationId: string; device: DeviceGrant }
  | { status: 'not-saved'; operationId: string; id: string; revision: string; apis: string[] }
/**
 * Only the existing browser session opened manually in the Host receives this adapter.
 * The Host verifies that session and device/revision/scope, not physical browser input.
 */
export interface DeviceAuthorizationApi {
  list(): Promise<DeviceAuthorizationSnapshot>;
  saveLocalScopes?(request: DeviceScopeSaveRequest): Promise<LocalDeviceScopeReceipt>;
  /** Stop only this owner operation's unfinished intent, never a saved device. */
  reconcile?(operationId: string): Promise<{ operationId: string; closed: true }>;
  /** Copy a public certificate file through the protected native FileDrop operation. */
  copyCertificate?(format: 'cer' | 'crt'): Promise<{ copied: true; fileName: 'FastGoTo-CA.cer' | 'FastGoTo-CA.crt' }>;
  /** Replaces one grant's APIs only after native approval, preserving its authorization code. */
  scopes?(request: DeviceScopeSaveRequest): Promise<{ committed: boolean; replayed: boolean }>;
  /** Pauses authorization without discarding the token digest or allowed APIs. */
  pause?(request: { id: string; revision: string; operationId: string }): Promise<{ committed: boolean; replayed: boolean }>;
  /** Restores a paused grant only after native confirmation of its stored APIs. */
  resume?(request: { id: string; revision: string; operationId: string }): Promise<{ committed: boolean; replayed: boolean }>;
  link?(request: DeviceLinkRequest): Promise<DeviceLinkState>;
  /** Deletes one credential after native confirmation of the exact device revision. */
  dropToken?(request: { id: string; tokenId: string; revision: string; operationId: string }): Promise<{ committed: boolean; replayed: boolean }>;
  setupTls?(): Promise<{cancelled?: boolean; enabled?: boolean}>;
  /** Host presents exact device name and API scope for native owner confirmation.
   * Token generation/storage and one-time reveal/copy happen in Host, never in this page.
   * Closing/denying confirmation creates no grant. Host must persist operationId receipts before exposing this adapter. */
  create(request: { name: string; category?: string; apis: string[]; revision: string; operationId: string }): Promise<void>;
  pair(request: { name: string; autoName?: boolean; flow?: 'link'; apis: string[]; revision: string; operationId: string }): Promise<void>;
  rename(request: { id: string; name: string; revision: string; operationId: string }): Promise<void>;
  revoke(request: { id: string; revision: string; operationId: string; inlineConfirmed?: true }): Promise<void>;
  rotate(request: { id: string; revision: string; operationId: string }): Promise<void>;
}
/** Validate the stable public installation guide. Never accept query/fragment credentials. */
export function safeGuideUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return;
  try { const u = new URL(value); if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.search || u.hash || u.pathname !== '/connect') return; return u.href } catch { return }
}
/** Validate the internal association URL; display only the stable public guide URL. */
export function safeDeviceLinkUrl(value: unknown, id: string, guide: string | undefined): string | undefined {
  if (!safeGuideUrl(guide) || !/^[a-f0-9]{32}$/.test(id) || typeof value !== 'string') return;
  try {
    const url = new URL(value), base = new URL(guide!);
    if (url.origin !== base.origin || url.pathname !== base.pathname || url.username || url.password || url.hash || url.search !== `?link=${id}`) return;
    return url.href;
  } catch { return }
}


/** Clean HTTPS manual-entry address derived only from the authenticated Host guide.
 * Bare /pair retains the existing guarded GET/303 association capture; no identity is created here.
 * Explicit configured ports only: do not guess a default listener or another host.
 */
export function safeDevicePairingQrUrl(guide: unknown, preparation: DeviceAuthorizationSnapshot['httpsPreparation']): string | undefined {
  if (preparation !== 'ready') return;
  const validated = safeGuideUrl(guide);
  if (!validated) return;
  const url = new URL(validated), port = Number(url.port);
  if (!url.port || !Number.isInteger(port) || port < 1 || port > 65535) return;
  url.protocol = 'https:';
  url.pathname = '/pair';
  return url.href;
}

/** Public association is sent in the HTTPS URL; single-use proof stays in the fragment. */
export function safeDeviceScanQrUrl(entry: string, id: string, proof: string): string | undefined {
  if (!/^[a-f0-9]{32}$/.test(id) || !/^[A-Za-z0-9_-]{43}$/.test(proof)) return
  try {
    const url = new URL(entry)
    if (url.protocol !== 'https:' || !url.port || url.pathname !== '/pair' || url.username || url.password || url.search || url.hash) return
    url.searchParams.set('link', id)
    url.hash = 'scan=' + proof
    return url.href
  } catch { return }
}
