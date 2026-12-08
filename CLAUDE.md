# Harcama Takip — proje talimatları

Türkiye odaklı, sunucusuz (local-first) gelir-gider takip uygulaması. Şu an **prototip**: yalnız Android, yalnız TRY, sunucu yok.
Plan: [docs/PROTOTIP_PLANI.md](docs/PROTOTIP_PLANI.md). Uzun vadeli ürün/pazar/vergi araştırması: [docs/arastirma/](docs/arastirma/).

## Yığın

- Expo SDK 58 (development build, Expo Go DEĞİL), React Native 0.88, TypeScript strict, expo-router.
- expo-sqlite + **SQLCipher** (`app.json` config plugin `useSQLCipher: true`). Anahtar 32 bayt, `expo-secure-store`'da. `src/db/client.ts`: açılıştan sonra ilk SQL `PRAGMA key`, ardından `PRAGMA cipher_version` kontrolü (yoksa bilerek hata), `enableChangeListener: true` (yoksa `useLiveQuery` güncellenmez).
- Drizzle ORM + drizzle-kit; migration'lar `drizzle/`, runtime'da `useMigrations`.
- Zod, date-fns (tr), react-native-gifted-charts, expo-local-authentication, expo-file-system/sharing/document-picker, `@react-native-community/datetimepicker`.
- Test: jest-expo. Repository testleri `src/db/repositories/testing/inMemoryDb.ts` ile gerçek (Node) SQLite üzerinde.

## Dizin

- `src/domain/` — saf TS, React/DB'siz iş mantığı (para, taksit, kart dönemi, bakiye, raporlar, borçlar). **Önce test (TDD).**
- `src/db/` — şema, client, repository'ler, seed.
- `src/features/`, `src/components/`, `src/lib/` — ekran parçaları, ortak bileşenler, yardımcılar.
- `app/` — expo-router ekranları. Sekmeler: Özet, İşlemler, Hesaplar, Raporlar; Borçlar/Kategoriler/Silinenler/Ayarlar `app/more.tsx` ("Daha fazla") altında.
- `src/theme/` — açık/koyu tema (`useTheme`, `makeStyles`, `tokens.ts`); ekranlarda sabit renk yok, ortak bileşenler `src/components/`.

## Değişmez kurallar (finansal doğruluk)

1. Para her yerde **integer kuruş** (`*_minor`); float yok. Giriş `parseTRY`, gösterim `formatTRY` / giriş alanı için `formatTRYInput` (simgesiz).
2. İşlem türleri: `income`, `expense`, `transfer`. Transfer gelir/gider raporlarına girmez.
3. Bakiye saklanmaz, işlemlerden türetilir (`computeBalance`).
4. Bölünmüş işlem: alt kalemler toplamı = ana tutar (uygulama + DB trigger).
5. Taksit: tutar kartın limitini tamamen düşürür; kalemler kesim tarihlerine yayılır; **kuruş artığının tamamı ilk taksite**; vade farkı ayrı alan; kesim günü ayda yoksa ayın son günü; kesim günü **hesaptan** okunur.
6. **Raporlarda taksitli alışveriş taksit taksit sayılır** (kullanıcı kararı): her kalem `statementDate` ayına yazılır (tutar + vade farkı), ana işlem kendi tarihiyle sayılmaz. Listede "₺6.000,00" + "1.000,00 × 6". Kart bakiyesi/limit ise borcun tamamını gösterir.
7. Silme yumuşak (`deleted_at`). Silinenler ekranından geri alma veya **kalıcı silme** (yalnız yumuşak silinmiş kayda). Hesap silinince işlemleri aynı `deleted_at` ile gider, birlikte geri gelir. Arşiv ayrı bir eylemdir (hesap raporlarda sayılmaya devam eder).
8. Borçlar: kişi = `accounts.type = 'person'`; bakiye **pozitif = bana borçlu**, negatif = ben borçluyum. Hareketler `transfer` (+ `debt_kind`). Kişi hesapları normal hesap listesinde/seçicilerinde görünmez.
9. Android'de RN `Button` kullanma (Türkçe "İ"yi bozuyor) → `src/components/AppButton.tsx`. Kalıcı `<DateTimePicker>` render etme → `DateTimePickerAndroid.open`. Hatalar `toUserMessage` ile Türkçe gösterilir; ham kod/JSON ekrana çıkmaz.

## Komutlar

```bash
npm ci                      # npm 11 bazı install script'lerini (esbuild, @parcel/watcher) bloklar; drizzle-kit hata verirse: npm install-scripts approve esbuild
npx tsc --noEmit
npx jest                    # 38 suite / 448 test (2026-12-08)
npx expo-doctor
npx expo export --platform android
npx drizzle-kit generate    # şema değişince migration üret
```

## Telefonda deneme (release APK, Metro gerekmez)

```bash
npx expo prebuild -p android --no-install     # android/ ignore'da, yeniden üretilebilir
cd android && ./gradlew assembleRelease --no-daemon -q   # ilk derleme ~15 dk, sonra ~8 dk
adb install -r app/build/outputs/apk/release/app-release.apk
adb shell monkey -p com.abdurrahman.harcamatakip -c android.intent.category.LAUNCHER 1
bash scripts/ui.sh          # ekrandaki metinler + dokunma koordinatları (uiautomator)
```

- Cihaz: Xiaomi (HyperOS), seri `WCZXDY6H9XE6GUNN`, USB. Kurulum için Geliştirici seçenekleri → **"USB üzerinden yükle"** açık olmalı (yoksa `INSTALL_FAILED_USER_RESTRICTED`). Bağlantı kopunca USB modunu "Dosya aktarımı"na almak gerekebiliyor.
- Telefon kilitlenebilir; **ekran kilidi ve uygulamanın parmak izi istemi kullanıcıya aittir** — kullanıcıdan iste, atlatmaya çalışma. Uzun denemede uygulamanın Ayarlar → Biyometrik kilit'i geçici kapatılabilir; bitince geri aç.
- Telefondaki veriler kullanıcının **gerçek** verileri (Kuveyt Türk, Papara, kişiler); **kullanıcıya sormadan ekleme, değiştirme, silme** — doğrulama yalnız bakarak (`scripts/ui.sh`, ekran görüntüsü). Formu açıp kaydetmeden geri dönmek serbest. Birleşmemiş migration içeren APK'yı telefona kurma. Yedekten geri yükleme tüm veriyi siler — kullanıcı onayı olmadan cihazda çalıştırma.
- `adb shell input text` boşluk için `%s` ister; zsh'de `set --` ile kelime bölme çalışmaz.

## Çalışma yöntemi (kullanıcı tercihi)

- Kodu **opencode** (ücretsiz `opencode/big-pickle`) yazar, Claude brief hazırlar, diff'i okur, testleri kendisi çalıştırır, cihazda doğrular. Ayrıntı ve tuzaklar: `~/.machine-rules/OPENCODE-MODELS.md`.
- Brief'ler `calisma/briefler/brief-*.md`, opencode ve gradle çıktıları `calisma/loglar/*.log` (`calisma/` `.git/info/exclude`'da; köke brief/log koyma). Komut:
  `timeout 3000 ~/.opencode/bin/opencode run -m opencode/big-pickle --auto --title "<başlık>" "$(cat calisma/briefler/brief-X.md)" > calisma/loglar/opencode-X.log 2>&1` (arka planda; aynı dosyalarda iki opencode aynı anda çalışmaz).
- opencode her seferinde "testler geçti" der ama cihazda hata çıkıyor (görsel/etkileşim, Android API'leri). Brief'e dosya + neden + istenen davranışı yaz; `--no-verify` yasak, push/PR yok, `android/`'a dokunma kurallarını her brief'e koy.
- Git: `main`'e doğrudan commit yok (hook zorlar), Conventional Commits + "neden", **merge kullanıcı onayıyla**. Remote: GitHub `yellow-three/harcama-takip` (özel, 2026-12-08); iş dalı push + PR, `main`'e push hook'la yasak.

## Durum (2026-12-08)

- Prototip dalları, `fix/taksit-silme` ve `feature/nakit-iade` `main`'e birleştirildi (2026-12-06/08). Yeni iş `main`'den yeni dalda.
- Plan haftaları 1–4 bitti; **5–6 (kendi kullanım + kart ekstresiyle kuruş mutabakatı) sürüyor.** Telefonda gerçek veri var (Kuveyt Türk, Papara).
- Plan dışı yapılanlar ve fikirler: `IDEAS.md` (rakip Yetir incelemesi ve Faz 1 önerileri dahil).
- Sanal telefon: AVD `ht_pixel8` (Android 16), `-no-window`; `adb root` çalışır. **Kullanıcı istemedikçe kullanma, gerçek telefonu kullan** (2026-12-08). Yedek/geri yükleme orada doğrulandı (küçük veriyle).
- **Prototipi kapatmak için kalan:** 2 hafta kullanım + ekstre mutabakatı (kullanıcı), gerçek telefonda yedek→geri yükleme (kullanıcı onayıyla).
- Sonra (Faz 1, kullanıcı bekletti): altın/döviz hesapları, tekrarlayan işlem + şablon, bütçe.
- Taksitli işlem silme: ödenmiş taksit varsa "Yanlış girdim, tamamen sil" (her yerden kalkar) veya "İade / iptal" (`installment_plans.cancelled_at`; ödenmiş taksitler kart, rapor, bakiye ve net varlıkta kalır, `refundedInstallmentEntries`).
- Nakit iade (cashback): gidere bağlı ayrı `income` işlemi (`transactions.parent_transaction_id`, kategori "Nakit iade"); raporda/bakiyede ayrı gelir sayılır (kullanıcı kararı). Listede ve Silinenler'de **ayrı satır olarak görünmez**, gider satırında "+₺… iade" olarak gösterilir ve giderin formundan düzenlenir (`src/features/transactions/cashback.ts`). Giderle birlikte silinir/geri gelir. Telefondaki eski elle girilmiş "Cashback" kategorili gelirler bağlı değildir, ayrı satır kalır.
