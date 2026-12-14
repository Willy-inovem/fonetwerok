# FO Network Management — Frontend (`my-app`)

Antarmuka web (Next.js 16 + React 19 + Tailwind CSS v4) untuk sistem manajemen & pemetaan jaringan fiber optik yang terintegrasi dengan backend **[ErwanSNR/fo-network](https://github.com/ErwanSNR/fo-network)**.

## Struktur Folder

```
my-app/
├── app/
│   ├── globals.css              # Gaya global Tailwind v4 & aturan native <dialog>
│   ├── layout.tsx               # Root layout berbahasa Indonesia
│   └── page.tsx                 # Halaman utama pengatur seluruh modul
├── components/
│   ├── cables/
│   │   ├── CablesView.tsx       # Daftar, Tambah, Edit & Update Kabel
│   │   └── CoreMatrixModal.tsx  # Matriks Tube & Core individual (USED/FREE/RESERVED/DAMAGED)
│   ├── connections/
│   │   └── ConnectionsView.tsx  # Sambungan Kabel (Splice) dengan dropdown Cables + Circuit & Client
│   ├── layout/
│   │   ├── AppShell.tsx         # Navigasi modul, ringkasan metrik & status koneksi API
│   │   └── LoginModal.tsx       # Login JWT ke backend fo-network atau Mode Demo Lokal
│   ├── sites/
│   │   └── SitesView.tsx        # Manajemen Site (opsi CLOSURE, Alamat, Latitude, Longitude) & Closure
│   ├── topology/
│   │   └── TopologyView.tsx     # Visualisasi interaktif endpoint GET /topology
│   ├── tracing/
│   │   └── NetTracingView.tsx   # Net Tracing (Antar Site, Per Core, Circuit, Dampak Gangguan)
│   └── ui/
│       ├── ModalDialog.tsx      # Komponen modal native <dialog>
│       ├── StatusBadge.tsx      # Badge status Core, SiteType, dan CableType
│       └── ToastBanner.tsx      # Notifikasi umpan balik pengguna
└── lib/
    ├── api-client.ts            # Klien API terpadu (Backend Live / Mode Demo Lokal)
    ├── demo-store.ts            # Penyimpanan & simulasi graf lokal (seed data fo-network)
    ├── fiber-colors.ts          # Standar 12 warna serat optik TIA-598
    └── types.ts                 # Tipe TypeScript selaras dengan schema & DTO backend
```

## Menjalankan Aplikasi

1. Salin `.env.example` ke `.env.local` dan sesuaikan URL backend bila perlu:
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1
   ```
   *(Catatan: Jika backend `fo-network` berjalan di port `3000`, jalankan frontend di port `3001` dengan `npx next dev -p 3001`)*

2. Jalankan mode pengembangan:
   ```bash
   npm run dev -- -p 3001
   ```
3. Buka di browser, lalu gunakan tombol **Pengaturan API** di kanan atas untuk:
   - **Login ke Backend Live** (`editor@fonetwork.local` / `password123` atau akun ADMIN Anda), atau
   - Menggunakan **Mode Demo Lokal** untuk menguji seluruh fitur secara langsung tanpa database MySQL.
"# fonetwerok" 
