# CSA Madiun · Master Pricelist · Phase 6

Katalog publik tersedia di `/`, program brand di `/promo`, kalkulator di `/kalkulator`, dan stok gudang di `/stok`. Admin masuk melalui `/login` dan mengelola katalog di `/admin`.

## Katalog offline di HP

Buka Katalog, Promo, Kalkulator, atau Stok melalui HTTPS ketika perangkat masih online. Aplikasi mengambil snapshot publik dari `/api/catalog` dan menyimpan produk, tier harga, program promo, serta stok gudang ke IndexedDB. Bar di bawah header menampilkan waktu snapshot dalam WIB. Tombol **Simpan / Update Offline** mengambil data terbaru. Jika browser membatasi penyimpanan, bar menampilkan **Tersedia selama sesi ini**.

Pada build produksi, service worker menyiapkan keempat halaman sales beserta asetnya saat kunjungan pertama. Setelah sinkronisasi dan pemasangan service worker selesai, halaman dapat dibuka ulang tanpa internet, termasuk tautan langsung `/kalkulator?sku=...`. Foto yang pernah dimuat dari bucket publik product-images disimpan hingga 150 gambar. Harga dan syarat promo dari snapshot tetap diperiksa terhadap tanggal WIB perangkat. Hubungkan kembali ke internet untuk mengambil perubahan harga atau program baru.

Di Chrome Android, pilih **Install App** saat tersedia. Di Safari iPhone, gunakan **Bagikan → Tambah ke Layar Utama**. Untuk mencoba instalasi dan cache lokal gunakan `npm run build` dan `npm start` melalui localhost atau HTTPS. Konfigurasi Supabase dan alur admin dari Phase 3 tetap berlaku. Saat menerbitkan perubahan service worker yang mengganti isi app shell, naikkan versi cache shell di `public/sw.js`.

## Penawaran dan PDF

- Dari menu **Stok**, pilih **Lihat di Katalog** untuk membuka hasil pencocokan kode yang unik. Pilih **Cari di Katalog** jika kode belum cocok atau memiliki beberapa kandidat.
- Tambahkan produk dari detail katalog atau kalkulator. Buka keranjang melalui ikon di Katalog atau tombol mengambang. Keranjang dan profil sales disimpan di browser. Periksa ulang item jika produk, tier, atau satuan kemasan sudah berubah pada snapshot terbaru.
- Pilih **Export PDF** untuk membuat brosur foto atau pricelist dari produk hasil filter. Brosur memuat hingga 40 produk dan pricelist hingga 200. Harga tier hanya ditampilkan jika dipilih. Keranjang menyediakan **Copy Rekap WA** dan **Export Penawaran PDF**.
- Saat online, gunakan **Simpan / Update Offline** setelah service worker aktif untuk menyimpan data dan modul PDF. Foto Supabase yang sudah tersimpan bisa dipakai offline. PDF tetap bisa dibuat dengan inisial brand saat foto gagal dimuat.

Gunakan `npm ci` dengan skrip instalasi aktif. Lockfile mengecualikan renderer HTML opsional dari jsPDF, dan skrip instalasi menonaktifkan impor renderer tersebut untuk Webpack. PDF dibuat dengan fitur gambar dan teks native jsPDF.

## Stok Gudang

Jalankan **supabase/phase5-stock.sql** di Supabase SQL Editor setelah **supabase/phase3-admin.sql** dan sebelum deploy Phase 5. Migrasi ini bisa dijalankan ulang. Stok dapat dibaca oleh pengunjung publik dan hanya dapat diganti melalui RPC oleh admin katalog.

Di **Admin → Update Stok**, pilih atau tarik file ONHAND ERP `.xls` atau `.xlsx`. Header dicari di sheet pertama. Periksa jumlah SKU, ringkasan brand, dan daftar error pada preview. **Simpan & Ganti Stok Gudang** mengganti seluruh stok dalam satu transaksi dan menambahkan entri `[STOK]` pada riwayat sync. SKU yang tidak disertakan di file baru dikeluarkan dari daftar stok.

Di menu **Stok**, semua SKU ERP ditampilkan, termasuk stok nol. Jumlah SKU ready menghitung item dengan stok di atas nol. Stempel WIB menunjukkan kapan workbook terakhir berhasil diimpor. Setelah 72 jam, halaman meminta sales mengonfirmasi ulang ke admin atau gudang. Perangkat yang masih memakai snapshot Phase 4 perlu sinkronisasi online pertama untuk menyimpan data stok.

## Aktivasi panel admin

Pada proyek Phase 1/2, jalankan **supabase/phase3-admin.sql** di SQL Editor sebelum memakai panel. Migrasi tambahan ini dapat dijalankan ulang. Untuk proyek baru, urutannya schema.sql, pembuatan akun email/password terkonfirmasi, register-admin.sql, lalu phase3-admin.sql dan phase5-stock.sql. Gunakan akun yang terdaftar sebagai admin. Aplikasi memakai publishable key dengan RLS dan pemeriksaan is_catalog_admin().

### Update bulanan

1. Di Sync Excel, unduh Export Master Excel. Ketiga sheet menyertakan header sekalipun kosong. Simpan kode SKU sebagai teks agar nol di depan terjaga. Harga granit menggunakan Rp/m² dan conversion_factor menggunakan m²/dus sesuai SKU. Contoh 80×80 standar adalah 1,92 sedangkan kode -4 adalah 2,56.
2. Ubah nilai sel, lalu pilih atau tarik satu .xlsx. Tanggal boleh berupa tanggal Excel atau YYYY-MM-DD. Isi diskon bertingkat sebagai teks, misalnya 45+10+3,5. Simpan hasil rumus Excel sebagai nilai sebelum impor. Kolom opsional yang dihilangkan mempertahankan nilai lama, sedangkan sel opsional yang dikosongkan menghapus nilainya. Kunci dan kolom wajib tetap harus tersedia.
3. Periksa jumlah valid, baru, berubah, dan sama. Semua kesalahan harus diperbaiki sebelum Commit ke Database. Hanya perubahan yang dikirim, per batch maksimal 100 baris. PostgreSQL menerapkan produk, tier, lalu promo dalam satu transaksi. Jika salah satu baris sudah berubah sejak preview, seluruh commit dibatalkan. Muat workbook kembali untuk membandingkan dengan data terbaru.
4. Sepuluh riwayat terakhir menampilkan hasil. Jika browser ditutup saat mengirim batch, batalkan job yang masih running lewat riwayat lalu ulangi preview. Baris yang tidak ada di workbook tidak dihapus. Gunakan is_active=FALSE untuk menonaktifkan. Hapus Data Demo hanya menghapus produk dan promo dengan awalan DEMO- serta tier terkait.

### Foto dan edit cepat

Nama file massal mengikuti SKU atau salah satu alias yang dipisahkan garis miring. File yang ambigu atau menargetkan SKU yang sama ditandai untuk ditinjau. Pilih gambar yang bisa dibaca browser. Foto dikonversi ke WebP hingga 1200 px dan 0,15 MB sebelum disimpan. Jalankan ulang file yang gagal melalui tombol upload. Jika pengunggahan file berhasil tetapi pembaruan tautan database gagal, ulangi upload untuk menyelesaikan penautan. Hapus Foto melepas tautan dan menghapus objek kanonis milik SKU tersebut. Objek eksternal tetap berada di sumbernya.

Tab Edit produk memuat juga SKU nonaktif dan memungkinkan harga promo nol. Tab Contekan promo mendukung periode terbuka, minimum order, bonus dan penonaktifan program.

## Menjalankan aplikasi

Gunakan Node 24. Isi `.env.local` dengan NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY dari proyek Supabase. Jika database Phase 1 sudah tersedia, gunakan langsung. Untuk database baru, jalankan supabase/schema.sql satu kali. Di database uji, jalankan supabase/seed-sample.sql untuk memasukkan enam produk dan dua program ilustrasi. Menjalankan seed kembali memperbarui baris DEMO dan periode promonya.

Letakkan logo resmi di public/csa-logo.svg dan public/csa-logo.png. PNG juga digunakan sebagai favicon. Tanpa aset tersebut, header menampilkan ikon. Semua SKU contoh mulai tanpa foto. Untuk mencoba zoom, isi products.image_path dengan path objek dalam bucket product-images atau URL HTTPS gambar.

Jalankan npm ci kemudian npm run dev. Uji /?division=D2, /?brand=Volk dan /kalkulator?sku=DEMO-GR60. Pada kalkulator pilih tier **1 Rit**, satuan **Dus** dan jumlah **336** untuk memperoleh 483,84 m² dan subtotal Rp38.465.280. Syarat tier dipilih oleh sales. Untuk verifikasi produksi gunakan npm test, npm run typecheck, dan npm run build.

Data diambil lewat server client readonly. Pilihan filter dan tampilan disimpan pada URL. Perhitungan, salin penawaran, dan pergantian tema berjalan di perangkat. Kalkulator manual dapat dibuka langsung tanpa SKU.

## Start a fresh project

1. In a new Supabase project, enable the Data API for the public schema. Run `supabase/schema.sql` once in SQL Editor. The migration is transactional and assumes the standard Supabase Auth, Storage, and database roles.
2. Enable email/password authentication. Disable new signups and anonymous sign-ins. In Authentication → Users, create the single admin with a password and confirm the email. Run `supabase/register-admin.sql` in SQL Editor. It requires exactly one Auth user. Later users receive public catalog access only. A deleted admin loses write access automatically. Apply `supabase/phase3-admin.sql` and then `supabase/phase5-stock.sql` before deploying.
3. In the project's Connect dialog copy the Project URL and publishable key. In the repository root set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in .env.local to those values. Set both in the hosting build and runtime environments. No service-role key is used.
4. With Node 24, run these commands in the extracted project root.

```sh
npm ci
npm test
npm run typecheck
npm run build
npm start
```

Visit http://localhost:3000/api/health. A healthy response is HTTP 200 with `{"ok":true}`, including when the catalog is empty. A configuration error, query failure or timeout returns HTTP 503. For local development use `npm run dev`.

5. For deployment, import the repository using Vercel's Next.js preset and Node 24. An internal commercial sales deployment requires a Vercel plan permitting commercial use. Vercel Hobby is limited to personal or non-commercial use. See https://vercel.com/legal/terms.
6. Set the GitHub Actions repository **variable** HEALTH_URL to the complete public HTTPS address of the deployed /api/health endpoint. Enable Actions, put the workflow on the default branch, and run it once with Run workflow. The daily 03:17 UTC schedule checks the UTC day modulo four, so month boundaries preserve the four-day interval. A probe makes an uncached, read-only database query, retries transient failures, and checks the JSON response. Scheduled execution and uninterrupted availability are best effort. Supabase evaluates low database activity over seven days. See https://supabase.com/docs/guides/platform/free-project-pausing.

## Workbook contract

| Sheet | Table | Upsert key |
| --- | --- | --- |
| BRAND_PROMO_SUMMARY | promo_summaries | promo_code |
| PRODUCTS | products | sku_code |
| PRICE_TIERS | price_tiers | sku_code, tier_order |

Keep SKU and reporting codes as text, including leading zeroes. Trim cell text and convert blank optional cells to SQL NULL. Store dates as ISO calendar dates. PRODUCTS precedes PRICE_TIERS because tiers reference the product SKU. Slash-delimited aliases remain searchable in their original field. Catalog filters use equality indexes. For substring search use an active-products query with OR across the four indexed ILIKE predicates on sku_code, sku_alias, product_name and brand. Three or more search characters generally give PostgreSQL more trigrams to use. Include is_active = true even for admin catalog previews.

The public catalog includes reporting fields on active rows. Reference transaction items require last_trx_date. Price tiers require an active parent for public visibility. Summary validity is inclusive on both dates in Asia/Jakarta. Expired product offers fall back to regular pricing while the underlying product stays visible. Sync logs and inactive rows are accessible only to the designated admin through the app. The public product-images bucket accepts JPEG, PNG and WebP uploads up to 5 MiB per file. Public image URLs remain readable while the objects exist.

## Quote rules

- All monetary inputs are IDR per product.unit. A conversion factor counts base units per pack. For Rp79,500/m2 and 1.44 m2/Dus, the result is Rp114,480/Dus.
- Regular and promo discount formulas each start from base_pricelist. At Rp100,000, 45+10+3.5 gives Rp47,767.50. A valid flat promo price takes precedence over its formula, including a zero price. Blank or null regular formulas mean zero discount. Invalid components raise RangeError.
- Money is rounded half up to two decimal places at each returned amount. Pack pricing uses the unrounded unit result. Effective discount compares the effective unit price with the base and is null for a zero base.
- A null promo end date is open-ended. Bonus-only offers keep regular nett. The quote returns current minimum-order and bonus terms with the price. Consumers must display those terms. Free-text order quantities and segment labels require sales confirmation. The helper never silently picks a tier or assumes an order qualifies.
- For server components use the read-only server client. For future sign-in actions or route handlers, use createClient('writable') and make session-bearing responses private and uncached. Place the sign-in entry point outside /admin. Database and storage policies enforce authorization independently of the route proxy.
