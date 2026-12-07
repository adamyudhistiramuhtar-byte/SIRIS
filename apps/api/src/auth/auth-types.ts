import type { DataMode, UserRole } from '@siris/contracts';

export type AuthzAction =
  | 'import:stage'
  | 'import:validate'
  | 'import:preview'
  | 'import:commit'
  | 'import:read'
  | 'batch:read'
  | 'batch:mutate';

export interface AuthActor {
  accountId: string;
  role: UserRole;
  warehouseIds: readonly string[];
  active: boolean;
  sessionRevoked?: boolean;
}

/**
 * Konteks otorisasi. Seluruh nilai WAJIB berasal dari sumber tepercaya di sisi server,
 * bukan dari payload/query/body klien:
 *
 * - `warehouseId`: penugasan gudang pada sesi terautentikasi (`AuthActor.warehouseIds`).
 *   Untuk staging, nilai ini harus sudah divalidasi server terhadap sesi sebelum dipakai.
 * - `batchOwnerId`: kolom owner pada baris `import_batches` yang dibaca dari database.
 * - `mode` dan `batchId`: nilai batch tersimpan, bukan nilai yang dikirim klien.
 *
 * `authorize` bersifat fail-closed: nilai yang tidak tersedia atau kosong menghasilkan
 * `DENY_*`, sehingga pemanggil yang lupa mengisi konteks server tidak pernah mendapat izin.
 * Kontrak provenance ini diuji pada `authorizer.test.ts` dan `preview-service.test.ts`.
 */
export interface AuthzScope {
  warehouseId?: string | null;
  mode: DataMode;
  batchOwnerId?: string | null;
  batchId?: string | null;
}

/**
 * Alias dokumentasi untuk `AuthzScope` yang dibangun dari sesi dan baris batch server-side.
 * Tidak menambah pengecekan runtime; provenance ditegakkan oleh pemanggil dan sifat
 * fail-closed `authorize`.
 */
export type TrustedAuthzScope = AuthzScope;

export interface AuthDecision {
  allowed: boolean;
  reason:
    | 'ALLOWED'
    | 'DENY_NO_ACTOR'
    | 'DENY_INACTIVE'
    | 'DENY_REVOKED'
    | 'DENY_ROLE'
    | 'DENY_WAREHOUSE'
    | 'DENY_OBJECT_OWNERSHIP'
    | 'DENY_MODE'
    | 'DENY_UNKNOWN_ACTION';
}

export interface AuthzRequest {
  actor: AuthActor | null | undefined;
  action: AuthzAction;
  scope: AuthzScope;
}

export interface Authorizer {
  authorize(request: AuthzRequest): AuthDecision;
}

/** Kontrak adapter untuk PR #27 staging core (SRS-50 handoff). */
export interface StageAuthorizer {
  authorizeStage(input: {
    kind: string;
    warehouse_id: string;
    mode: DataMode;
  }): Promise<{ actor_id: string; role: UserRole; warehouse_ids: string[] }>;
}

export interface StageAuthorizationActor {
  actor_id: string;
  role: UserRole;
  warehouse_ids: string[];
}
