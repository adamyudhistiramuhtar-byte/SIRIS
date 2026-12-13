/**
 * Matriks izin halaman UJI (SRS-36 baseline v0.1, §6.2).
 * Sumber: development-docs/MATRIK_PERMUTASI_SRS-36.md.
 *
 * Catatan batas:
 * - Hanya untuk mode UJI. Izin ACTUAL belum disetujui (§11) sehingga mode ACTUAL
 *   tidak pernah memberi akses halaman.
 * - Ini hanya penyaring tampilan (menu dan route). Backend tetap otoritas akses
 *   (PM butir C; DOC-05 L135).
 * - UC-16 adalah fungsi validasi internal bersama, bukan halaman atau menu
 *   (design.md L232/L1529; MATRIK §6.2), sehingga tidak ada di matriks halaman.
 */
import type { DataMode, UserRole } from '@siris/contracts';

export type PageUcId =
  | 'UC-01'
  | 'UC-02'
  | 'UC-03'
  | 'UC-04'
  | 'UC-05'
  | 'UC-06'
  | 'UC-07'
  | 'UC-08'
  | 'UC-09'
  | 'UC-10'
  | 'UC-11'
  | 'UC-12'
  | 'UC-13'
  | 'UC-14'
  | 'UC-15';

export type PageAction =
  | 'view'
  | 'import'
  | 'validate'
  | 'cancel'
  | 'commit'
  | 'run_reconciliation'
  | 'upload_evidence'
  | 'download_evidence';

export const USER_ROLES: readonly UserRole[] = [
  'PURCHASING',
  'WAREHOUSE',
  'PRODUCTION',
  'MANAGEMENT',
] as const;

export const ROLE_LABELS: Record<UserRole, string> = {
  PURCHASING: 'Purchasing',
  WAREHOUSE: 'Warehouse',
  PRODUCTION: 'Production',
  MANAGEMENT: 'Management',
};

/** Halaman yang diizinkan per role (§6.1 dan §10.2). */
export const PAGE_ACCESS: Record<UserRole, readonly PageUcId[]> = {
  PURCHASING: ['UC-01', 'UC-02', 'UC-04', 'UC-05', 'UC-06', 'UC-07', 'UC-08'],
  WAREHOUSE: [
    'UC-03',
    'UC-04',
    'UC-05',
    'UC-07',
    'UC-09',
    'UC-10',
    'UC-11',
    'UC-12',
    'UC-13',
    'UC-14',
    'UC-15',
  ],
  PRODUCTION: ['UC-06'],
  MANAGEMENT: ['UC-08', 'UC-13', 'UC-14'],
};

/**
 * PMD-12 (dibalik 12 Desember 2026): UC-11 dan UC-13 dibuka untuk mode UJI,
 * sehingga halaman UC-11/UC-12 tidak lagi hanya-lihat. Backend tetap memeriksa ulang.
 */
export const VIEW_ONLY_PAGES: readonly PageUcId[] = [];

/**
 * Aksi yang aktif untuk mode UJI. PMD-11/PMD-12 dibalik pada prompt PM
 * 12 Desember 2026 (lihat `PM_DECISION_REGISTER.md`): `commit`,
 * `run_reconciliation`, `upload_evidence`, dan `download_evidence` aktif untuk
 * role pemilik halaman UJI. Catatan konflik: `SPRINT4_PM_DECISION_REGISTER_FINAL.md`
 * masih mencatat PMD-11/12 sebagai DEFERRED; rekonsiliasi kedua register wajib
 * diputuskan PM. Backend tetap memeriksa ulang seluruh aksi (fail-closed).
 */
const IMPORT_ACTIONS: readonly PageAction[] = ['import', 'validate', 'cancel', 'commit'];
const IMPORT_UCS: readonly PageUcId[] = ['UC-01', 'UC-02', 'UC-03', 'UC-09', 'UC-10'];

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value);
}

/**
 * Apakah role boleh membuka halaman use case pada mode tertentu.
 * Mengembalikan false untuk role tak dikenal, ucId kosong atau tak terdaftar,
 * dan mode selain UJI (ACTUAL belum diberi izin).
 */
export function canViewPage(
  role: UserRole | null | undefined,
  ucId: string | null | undefined,
  mode: DataMode,
): boolean {
  if (mode !== 'UJI') return false;
  if (!role || !isUserRole(role) || !ucId) return false;
  return (PAGE_ACCESS[role] as readonly string[]).includes(ucId);
}

export function isViewOnlyPage(ucId: string | null | undefined): boolean {
  return !!ucId && (VIEW_ONLY_PAGES as readonly string[]).includes(ucId);
}

/**
 * Centralized action authorization for UI rendering and pre-request guards.
 * This never replaces backend authorization; it prevents actions that are not
 * approved or not permitted from being rendered or invoked.
 */
export function canPerformAction(
  role: UserRole | null | undefined,
  ucId: PageUcId | string | null | undefined,
  action: PageAction,
  mode: DataMode,
): boolean {
  if (!ucId || !canViewPage(role, ucId, mode) || !role || !isUserRole(role)) return false;
  if (action === 'view') return true;
  if (isViewOnlyPage(ucId)) return false;
  if (IMPORT_ACTIONS.includes(action) && IMPORT_UCS.includes(ucId as PageUcId)) {
    return (PAGE_ACCESS[role] as readonly string[]).includes(ucId);
  }
  if (action === 'run_reconciliation' && ucId === 'UC-12') {
    return (PAGE_ACCESS[role] as readonly string[]).includes(ucId);
  }
  if ((action === 'upload_evidence' || action === 'download_evidence') && ucId === 'UC-11') {
    return (PAGE_ACCESS[role] as readonly string[]).includes(ucId);
  }
  return false;
}
