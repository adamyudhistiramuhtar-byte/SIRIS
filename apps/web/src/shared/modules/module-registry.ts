// Registri status integrasi modul user-facing (SRS-62). Satu entri per use case yang belum
// memiliki halaman khusus. Isinya jujur: apa yang sudah tersedia, apa yang belum, dan aksi yang
// belum dapat dijalankan. Tidak ada data simulasi pada halaman status ini.
// Batas:
// - Teks ketergantungan mencatat kondisi per 8 Des 2026 (base develop cf83dc4). Perbarui saat
//   PR terkait di-merge atau endpoint tersedia.
// - Halaman status BUKAN bukti integrasi. Status PARTIAL atau BLOCKED tidak boleh dibaca sebagai
//   fitur selesai.
import type { PageUcId } from '../access/access-matrix';

export type IntegrationStatus = 'PARTIAL' | 'BLOCKED';
export type DependencyState = 'TERSEDIA' | 'BELUM_ADA' | 'MENUNGGU_REVIEW' | 'KEPUTUSAN_TERBUKA';

export interface ModuleDependency {
  label: string;
  state: DependencyState;
  note: string;
}

export interface UnavailableAction {
  label: string;
  reason: string;
}

export interface ModuleDefinition {
  summary: string;
  status: IntegrationStatus;
  dependencies: readonly ModuleDependency[];
  unavailableActions: readonly UnavailableAction[];
}

/** UC-07 sudah memiliki halaman sendiri (InboundHistoryPage), jadi tidak ada di registri ini. */
export type RegistryUcId = Exclude<PageUcId, 'UC-07'>;

export const DEPENDENCY_STATE_LABELS: Record<DependencyState, string> = {
  TERSEDIA: 'Tersedia',
  BELUM_ADA: 'Belum ada',
  MENUNGGU_REVIEW: 'Menunggu review',
  KEPUTUSAN_TERBUKA: 'Keputusan terbuka',
};

const ENDPOINT_BELUM_ADA: ModuleDependency = {
  label: 'Endpoint API modul ini',
  state: 'BELUM_ADA',
  note: 'Di develop, API baru memiliki /health. Endpoint bisnis modul ini belum tersedia.',
};

const SESI_NYATA: ModuleDependency = {
  label: 'Sesi dan otorisasi server',
  state: 'BELUM_ADA',
  note: 'Dikerjakan pada jalur integrasi. Halaman memakai konteks UJI sementara; server tetap otoritas akses.',
};

const IMPORT_WIZARD: ModuleDependency = {
  label: 'Komponen alur impor (ImportWizard)',
  state: 'MENUNGGU_REVIEW',
  note: 'Ada pada PR #17 dan belum masuk develop.',
};

const IMPORT_UC01_FLOW: ModuleDependency = {
  label: 'Alur impor layar UC-01 (SRS-82)',
  state: 'MENUNGGU_REVIEW',
  note: 'Halaman impor ada di PR #11 dan memakai ReferenceImportFlow sendiri, belum memakai ImportWizard dari PR #17. Penyambungannya dikerjakan Adam di SRS-82 dan belum masuk develop. Route UC-01 sengaja tidak diubah oleh SRS-62 agar tidak menimpa halaman impor tersebut.',
};

const IMPORT_COMMIT: ModuleDependency = {
  label: 'Endpoint commit dan cancel impor (SRS-52)',
  state: 'MENUNGGU_REVIEW',
  note: 'Kode berada di PR #71 (Draft). Commit masih berhenti di SOURCE_REQUIRED sampai sumber preview diputuskan.',
};

const AKSI_IMPOR: readonly UnavailableAction[] = [
  { label: 'Unggah dan validasi file', reason: 'Membutuhkan komponen alur impor dan endpoint staging.' },
  { label: 'Commit atau batalkan impor', reason: 'Endpoint commit dan cancel belum tersedia di develop.' },
];

export const MODULE_REGISTRY: Record<RegistryUcId, ModuleDefinition> = {
  'UC-01': {
    summary: 'Mengimpor referensi PO atau inbound EXPECTED dari Erasoft.',
    status: 'BLOCKED',
    dependencies: [IMPORT_UC01_FLOW, IMPORT_WIZARD, ENDPOINT_BELUM_ADA, IMPORT_COMMIT, SESI_NYATA],
    unavailableActions: AKSI_IMPOR,
  },
  'UC-02': {
    summary: 'Mengimpor komitmen tanggal atau jumlah supplier (INITIAL dan CHANGE).',
    status: 'BLOCKED',
    dependencies: [IMPORT_WIZARD, ENDPOINT_BELUM_ADA, IMPORT_COMMIT, SESI_NYATA],
    unavailableActions: AKSI_IMPOR,
  },
  'UC-03': {
    summary: 'Mengimpor data kedatangan fisik (RECEIVING) dari gudang.',
    status: 'BLOCKED',
    dependencies: [IMPORT_WIZARD, ENDPOINT_BELUM_ADA, IMPORT_COMMIT, SESI_NYATA],
    unavailableActions: AKSI_IMPOR,
  },
  'UC-04': {
    summary: 'Memeriksa keterlambatan pengiriman dan selisih kuantitas supplier.',
    status: 'BLOCKED',
    dependencies: [
      {
        label: 'Aturan keterlambatan dan selisih (OD-06)',
        state: 'KEPUTUSAN_TERBUKA',
        note: 'Aturan belum diputuskan, sehingga halaman tidak menghitung exception.',
      },
      ENDPOINT_BELUM_ADA,
      SESI_NYATA,
    ],
    unavailableActions: [{ label: 'Menampilkan daftar exception', reason: 'Aturan exception belum diputuskan dan endpoint belum ada.' }],
  },
  'UC-05': {
    summary: 'Memantau prioritas inbound dan peringatan keterlambatan.',
    status: 'BLOCKED',
    dependencies: [
      {
        label: 'Aturan keterlambatan (OD-06)',
        state: 'KEPUTUSAN_TERBUKA',
        note: 'Peringatan tidak dapat dihitung sebelum aturan diputuskan.',
      },
      ENDPOINT_BELUM_ADA,
      SESI_NYATA,
    ],
    unavailableActions: [{ label: 'Menampilkan pemberitahuan inbound', reason: 'Aturan peringatan belum diputuskan dan endpoint belum ada.' }],
  },
  'UC-06': {
    summary: 'Membaca referensi kebutuhan material work order beserta sumbernya.',
    status: 'BLOCKED',
    dependencies: [
      {
        label: 'Sumber referensi material WO',
        state: 'BELUM_ADA',
        note: 'Pekerjaan tiket SRS-22 belum dimulai dan kontrak endpoint belum ada.',
      },
      ENDPOINT_BELUM_ADA,
      SESI_NYATA,
    ],
    unavailableActions: [{ label: 'Menampilkan referensi material WO', reason: 'Sumber data dan endpoint belum tersedia.' }],
  },
  'UC-08': {
    summary: 'Memantau indikator keandalan inbound pemasok.',
    status: 'PARTIAL',
    dependencies: [
      {
        label: 'Logika metrik supplier',
        state: 'TERSEDIA',
        note: 'Ada di develop (PR #40) sebagai modul tanpa endpoint HTTP.',
      },
      { label: 'Endpoint baca metrik supplier', state: 'BELUM_ADA', note: 'Belum ada route yang memanggil logika metrik.' },
      SESI_NYATA,
    ],
    unavailableActions: [{ label: 'Menampilkan metrik supplier', reason: 'Belum ada endpoint untuk membaca hasil metrik.' }],
  },
  'UC-09': {
    summary: 'Mengimpor snapshot saldo akhir stok (QTY AKHIR) gudang.',
    status: 'BLOCKED',
    dependencies: [
      IMPORT_WIZARD,
      {
        label: 'Halaman impor stok',
        state: 'MENUNGGU_REVIEW',
        note: 'Ada pada PR #55 yang bertumpuk di #17 dan belum masuk develop.',
      },
      ENDPOINT_BELUM_ADA,
      IMPORT_COMMIT,
      SESI_NYATA,
    ],
    unavailableActions: AKSI_IMPOR,
  },
  'UC-10': {
    summary: 'Mengimpor hasil hitung fisik (stock count) gudang.',
    status: 'BLOCKED',
    dependencies: [
      IMPORT_WIZARD,
      {
        label: 'Kontrak data hitung fisik',
        state: 'TERSEDIA',
        note: 'Kontrak dan fixture hitung ada di develop, tetapi belum ada alur impor atau endpoint.',
      },
      ENDPOINT_BELUM_ADA,
      IMPORT_COMMIT,
      SESI_NYATA,
    ],
    unavailableActions: AKSI_IMPOR,
  },
  'UC-11': {
    summary: 'Melihat arsip bukti foto atau dokumen kartu stok fisik. Hanya lihat pada baseline UJI.',
    status: 'BLOCKED',
    dependencies: [
      {
        label: 'Penyimpanan bukti dan endpoint baca',
        state: 'BELUM_ADA',
        note: 'Unggah dan unduh bukti belum disetujui. Halaman ini hanya lihat.',
      },
      SESI_NYATA,
    ],
    unavailableActions: [{ label: 'Mengunggah bukti', reason: 'Belum disetujui pada baseline UJI (hanya lihat).' }],
  },
  'UC-12': {
    summary: 'Melihat hasil perbandingan stok sistem dengan hitung fisik. Hanya lihat pada baseline UJI.',
    status: 'PARTIAL',
    dependencies: [
      { label: 'Engine rekonsiliasi', state: 'TERSEDIA', note: 'Ada di develop sebagai modul tanpa endpoint HTTP.' },
      {
        label: 'Fixture layar rekonsiliasi (SIMULATED)',
        state: 'MENUNGGU_REVIEW',
        note: 'Ada pada PR #59 (Draft). Belum dipakai oleh halaman ini dan bukan data backend.',
      },
      { label: 'Endpoint hasil rekonsiliasi', state: 'BELUM_ADA', note: 'Belum ada route yang memanggil engine.' },
      SESI_NYATA,
    ],
    unavailableActions: [{ label: 'Menjalankan rekonsiliasi', reason: 'Eksekusi rekonsiliasi belum disetujui (hanya lihat).' }],
  },
  'UC-13': {
    summary: 'Menelusuri riwayat rekonsiliasi dan hasil selisih.',
    status: 'BLOCKED',
    dependencies: [
      { label: 'Endpoint riwayat selisih', state: 'BELUM_ADA', note: 'Belum ada route untuk membaca riwayat.' },
      SESI_NYATA,
    ],
    unavailableActions: [{ label: 'Menampilkan riwayat selisih', reason: 'Endpoint belum tersedia.' }],
  },
  'UC-14': {
    summary: 'Memantau indikator persediaan (metrik persediaan).',
    status: 'PARTIAL',
    dependencies: [
      { label: 'Logika metrik persediaan', state: 'TERSEDIA', note: 'Ada di develop sebagai modul tanpa endpoint HTTP.' },
      {
        label: 'Fixture layar metrik (SIMULATED)',
        state: 'MENUNGGU_REVIEW',
        note: 'Ada pada PR #60 (Draft). Belum dipakai oleh halaman ini dan bukan data backend.',
      },
      { label: 'Endpoint baca metrik persediaan', state: 'BELUM_ADA', note: 'Belum ada route yang memanggil logika metrik.' },
      SESI_NYATA,
    ],
    unavailableActions: [{ label: 'Menampilkan metrik persediaan', reason: 'Belum ada endpoint untuk membaca hasil metrik.' }],
  },
  'UC-15': {
    summary: 'Menelusuri audit log proses impor dan rekonsiliasi.',
    status: 'BLOCKED',
    dependencies: [
      { label: 'Endpoint baca audit', state: 'BELUM_ADA', note: 'Belum ada route untuk membaca audit log.' },
      SESI_NYATA,
    ],
    unavailableActions: [{ label: 'Menampilkan audit log', reason: 'Endpoint baca audit belum tersedia.' }],
  },
};

export function getModuleDefinition(ucId: string | null | undefined): ModuleDefinition | null {
  if (!ucId || !Object.prototype.hasOwnProperty.call(MODULE_REGISTRY, ucId)) return null;
  return MODULE_REGISTRY[ucId as RegistryUcId];
}
