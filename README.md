# takip. — Akademik Makale ve Proje Takip Sistemi

> **Canlı Uygulama:** https://fatihc07.github.io/TAKIP/  
> **Güncel Sürüm:** `v3.6` (`src/version.ts`)  
> **Tasarım Sistemi:** Fey (mat siyah `#0b0b0b`, `#191919` kartlar, `#131313` kuyular, `Inter` `ss01` + `tnum`, `99px` pill kontroller, `#ffa16c` Ember, `#479ffa` Signal, `#4ebe96` Growth)

## Özellikler
- **GitHub OAuth Girişi (Token’sız):** Açılışta Fey giriş ekranı (`LoginPage.tsx`); Supabase Auth üzerinden tarayıcıdaki açık GitHub hesabıyla tek tıkla giriş.
- **Gerçek Zamanlı Ortak Dashboard:** Supabase Postgres (`public.tracker_workspace`) + Realtime senkronizasyonu (`150 ms` debounce).
- **Gerçek Kullanıcı Adları & Tik Kilitleme:** Giriş yapan herkes `members` listesine eklenir; `Sen`/`Hoca` yerine `@kullanici_adi` yazılır. Birinin tiklediği görev/alt görev/ihtiyacı diğer kullanıcı değiştiremez veya silemez.
- **Silme Koruması:** Bir makale veya projenin tamamını yalnızca oluşturan (`createdBy`) silebilir.
- **5 Standart Makale Dalı:**
  1. `Literatür ve Araştırma Sorusu`
  2. `Materyal Metot`
  3. `Deneyler ve Tartışma`
  4. `Sonuç`
  5. `Gönderim ve Hakem Süreci`
- **Otomatik Word İsimlendirme & Sürümleme (`takip-docs` Storage bucket):**
  - Alt dal görevi: `<Makale Adı> - 01 - 01.docx` (aynı görevde ikinci sürüm: `- v2`)
  - Bölüm finali: `<Makale Adı> - 01 - FINAL.docx`
  - Yayın/hakem sonrası nihai dosya: `<Makale Adı> - FINAL.docx`
- **Dergi Gönderim & Revizyon Süreci:** Gönderildiğinde yukarıdaki tüm adımlar otomatik tiklenir; cevap gelince revizyon alt süreci açılır veya yayınlandı olarak kapatılır.
- **Detaylı Tarih & Saat Takibi:** Görev, alt görev, dal, `Ne Lazım?` (saat/dakika dahil) ve üst panelde detaylı **Son Güncelleme** özeti.
- **Sayı Doğrusu / Gantt Zaman Çizelgesi:** Oluşturma ve dal bazlı tahmini bitiş tarihlerine göre planlanan vs. gerçekleşen süre çubukları.
- **Admin Özel Hareket Geçmişi (`Hareketler` sekmesi):** `Zaman Çizelgesi`nden ayrılmıştır; yalnızca admin (`fatihc07`, `src/config.ts`) görebilir.
- **Dal Bazlı Dosya Klasörü / Bohça (`Klasör`):** 5 ana adım veya boş şablondaki her dalın kendine ait klasörü vardır; PDF, Word, sunum, Excel, görsel vb. her dosya eklenip indirilebilir.
- **Haftalık Özet / PDF Rapor (`Rapor`):** Son 7 gün, tüm geçmiş veya tek çalışma bazlı A4 PDF çıktısı ve tek tıkla metin kopyalama.
- **İzole Oda Sistemi (`Odalar`):** Her kullanıcı kendi özel odasını kurabilir; davet kodu (`TK-XXXX`) ile gelen **katılma isteğini oda sahibi onaylayınca** giriş açılır (`supabase/rooms_migration.sql`).
- **3 Katmanlı Yedekleme:**
  - Otomatik bulut yedek geçmişi (`public.tracker_backups`) + Navbar'da son yedek tarihi/saati + `Manuel Yedek Al`
  - Yerel acil yedek (`localStorage: takip_emergency_backup_v1`)
  - JSON Dışa/İçe Aktarım (Google Drive / bilgisayar)
- **Web Push + PWA Bildirimleri:** `public/manifest.json`, `public/sw.js`, `public.push_subscriptions`, Edge Function `send-push` (`supabase/functions/send-push/index.ts`).
- **Tam Responsive:** Telefon, tablet ve masaüstü uyumlu.

## Supabase Yapısı
- **Proje URL:** `https://mswoudoznjbrkachhcct.supabase.co`
- **Tablolar:** `public.tracker_workspace`, `public.tracker_backups`, `public.push_subscriptions` (`supabase/schema.sql`)
- **Storage Bucket:** `takip-docs` (**private** + oda üyeliğine bağlı RLS, 5 dk imzalı bağlantı — `supabase/storage_security.sql`)
- **Edge Function:** `send-push` (Secrets: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`)

## GitHub Actions Değişkenleri (`.github/workflows/deploy.yml`)
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_VAPID_PUBLIC_KEY`

## Geliştirme
```bash
npm install
npm run dev
npm run build
```
