# Prototip Planı: Sunucusuz Gelir-Gider Takip Uygulaması

*28 Kasım 2026. Kaynak: üç plan dokümanı (Güncel Plan, Birleşik Plan, Kapsamlı Plan). Sürüm numaraları kurulumda `npx expo install` ile tekrar kontrol edilmeli.*

**Hedef:** 4-6 haftada, internetsiz çalışan, sunucusu olmayan, Android'de kendi telefonunda günlük kullanabileceğin bir gelir-gider uygulaması. Amaç satmak değil, veri modelini ve taksit motorunu gerçek kullanımda doğrulamak.

## 1. Teknoloji kararı

**Öneri: Expo (React Native) + TypeScript + expo-sqlite + Drizzle ORM.**

| Katman | Seçim | Neden |
| --- | --- | --- |
| Çatı | Expo SDK 58 (en güncel belgelenen sürüm), development build | Üç planın da varsayılanı. Expo Go değil dev build kullan, SQLCipher ve ileride bildirim dinleme modülü için gerekli |
| Dil | TypeScript (strict) | Para ve tarih mantığında tip güvenliği |
| Navigasyon | expo-router (dosya tabanlı) | Expo'nun standart yolu |
| Veritabanı | expo-sqlite, `useSQLCipher: true` config plugin seçeneği | Tek kütüphanede SQLite + şifreleme, ayrı native modül gerekmez |
| ORM ve migration | Drizzle ORM + drizzle-kit, `useMigrations`, `useLiveQuery` | Tipli şema, migration dosyaları, veri değişince ekranın kendiliğinden yenilenmesi |
| Şifre anahtarı | expo-secure-store (Android Keystore) | DB anahtarı ilk açılışta rastgele üretilip burada saklanır |
| Kilit | expo-local-authentication | Parmak izi / PIN |
| Doğrulama | Zod | Form ve içe aktarma girişleri |
| Tarih | date-fns (tr locale) | Kesim tarihi hesapları |
| Grafik | react-native-gifted-charts (basit) | Prototip için yeterli, Skia gerektirmez |
| Dışa aktarma | expo-file-system + expo-sharing | JSON/CSV yedeği kullanıcının Drive'ına paylaşılır, sunucu yok |
| Test | jest-expo; domain mantığı saf TS fonksiyonları olarak | Taksit motoru ve bakiye UI'dan bağımsız test edilir |
| Derleme | `npx expo run:android` (yerel) veya EAS Build | Kendi telefonuna APK |

**Değerlendirilen alternatifler (kısaca neden değil):**

- **Flutter + Drift + sqlcipher_flutter_libs:** Teknik olarak eşit derecede iyi. Ama planlar Expo'yu varsayıyor ve Dart yeni bir dil öğrenmek demek. JS/TS ekosistemi web paneline (ileride) de taşınır.
- **NativePHP Mobile:** Laravel bilgini kullanırsın, ama biyometri ve güvenli depolama eklentileri ücretli, SQLCipher ve bildirim dinleme desteği belirsiz. Prototipte riski artırır; planlardaki 1 haftalık PoC'ye bırak.
- **Kotlin + Jetpack Compose + Room:** Bildirim dinleme için en doğal yol ama yalnızca Android, iOS'a geçişte sıfırdan yazılır.

Öneri, MVP öncesi planlardaki "1 haftalık PoC" kararını bu prototiple birleştirmek: prototipin ilk haftası zaten Expo PoC'sidir (SQLCipher + biyometri + build süresi). Geçemezse Flutter'a dönülür.

## 2. Kapsam

**Prototipte var:**

1. Hesaplar: nakit, banka, kredi kartı (kesim günü, son ödeme günü, limit).
2. İşlemler: gelir, gider, transfer (iki bacaklı, raporlara girmez).
3. Kategoriler: hazır Türkçe set + kullanıcı ekleyebilir (tek seviye alt kategori).
4. Kredi kartı taksiti: toplam tutar limiti düşürür, taksitler kesim tarihlerine yayılır, kuruş artığı ilk taksite.
5. Bölünmüş işlem: alt kalemler toplamı = ana tutar.
6. Ana ekran: hesap bakiyeleri, bu ayki gelir/gider, kartın bu dönem ve gelecek dönem borcu.
7. Basit rapor: aylık kategori dağılımı (pasta) ve 6 aylık gelir-gider (çubuk).
8. Biyometrik kilit, şifreli veritabanı.
9. JSON yedek al / geri yükle, CSV dışa aktar.

**Prototipte yok (planlardaki sonraki fazlar):** senkron, web paneli, AI, bildirim dinleme, ekstre içe aktarma, bütçe, tekrarlayan işlemler, çoklu para birimi (yalnızca TRY), ortak cüzdan, ödeme/abonelik, iOS yayını.

Şema yine de ileride bunlara açık tasarlanır: her tabloda UUID, `created_at`, `updated_at`, `deleted_at` (tombstone) ve `currency` alanı baştan bulunur. Böylece senkron ve döviz geldiğinde migration ağrısız olur.

## 3. Veri modeli

Tüm tutarlar `INTEGER` kuruş (SQLite INTEGER 64 bit). Float hiçbir katmanda yok, UI'da yalnızca biçimlendirme için bölünür.

```
accounts           id, name, type(cash|bank|credit_card), currency, opening_balance_minor,
                   statement_day, due_day, credit_limit_minor, archived, timestamps
categories         id, name, kind(income|expense), parent_id, icon, color, timestamps
transactions       id, type(income|expense|transfer), account_id, to_account_id,
                   amount_minor, category_id, date, note, installment_plan_id, timestamps
transaction_splits id, transaction_id, category_id, amount_minor, note
installment_plans  id, account_id, total_minor, count, interest_minor, first_statement_date
installment_items  id, plan_id, seq, amount_minor, statement_date
```

Kurallar (planlardaki 8 kuraldan prototipe girenler):

- **Bakiye türetilir:** `opening_balance + Σ gelir − Σ gider ± transfer`. Bakiye kolonu tutulmaz.
- **Split kontrolü:** SQLite trigger ile alt kalem toplamı ana tutarla karşılaştırılır; uygulama katmanında da Zod kontrolü.
- **Silme:** yumuşak silme (`deleted_at`), sorgular varsayılan olarak filtreler.
- **Taksit iadesi:** prototipte "planı iptal et" = kalan taksitleri ters kayıtla kapatır; geçmiş değiştirilmez.

## 4. Klasör yapısı

```
app/                    expo-router ekranları
  (tabs)/index.tsx      özet
  (tabs)/transactions.tsx
  (tabs)/accounts.tsx
  (tabs)/reports.tsx
  transaction/new.tsx
  settings.tsx
src/
  domain/               saf TS, React'siz: money.ts, installments.ts, balance.ts, splits.ts
  db/                   schema.ts, client.ts (SQLCipher anahtarı), migrations/, repositories/
  features/             ekran bileşenleri ve hook'lar, özellik bazlı
  lib/                  format (tr-TR para/tarih), backup.ts
drizzle/                drizzle-kit çıktıları
```

`src/domain` dosyaları React ve veritabanından bağımsız olduğu için önce test yazılır (TDD).

## 5. Haftalık plan

| Hafta | İş | Bitti sayılır |
| --- | --- | --- |
| 1. Temel ve PoC | `create-expo-app`, dev build, expo-sqlite + SQLCipher + Drizzle migration, secure-store anahtar, biyometrik kilit, telefona APK | Uygulama telefonda açılıyor, DB dosyası şifreli (dışarı çekip `sqlite3` ile açılamıyor), kilit çalışıyor, build süresi not edildi |
| 2. Domain çekirdeği | `money.ts`, `balance.ts`, `installments.ts`, `splits.ts` + testler; şema ve repository'ler | Taksit senaryoları (kesimden önce/sonra alışveriş, 7 taksitte kuruş artığı, ay sonu 31 → şubat), split ve transfer testleri geçiyor |
| 3. Ekranlar | Hesap ekle, işlem ekle (gelir/gider/transfer/taksit/split), işlem listesi + filtre, özet ekranı | Bir ayın gerçek harcamaları elle girilebiliyor |
| 4. Rapor ve yedek | Grafikler, JSON yedek/geri yükle, CSV dışa aktar, ayarlar | Yedekten temiz kuruluma geri yükleme sonrası bakiyeler birebir aynı |
| 5-6. Dogfooding | 2 hafta kendi kullanımın, hataları düzelt, bankanın ekstresiyle elle mutabakat | Kart ekstresiyle uygulamanın dönem borcu kuruşu kuruşuna tutuyor |

## 6. Taksit motoru: test edilecek senaryolar

Prototipin en değerli çıktısı bu; planlardaki farklılaştırıcı özellik.

1. 6.000 TL / 6 taksit, kesim günü 15, alışveriş 10'unda → ilk taksit bu ayın 15'inde.
2. Aynı alışveriş 16'sında → ilk taksit gelecek ayın 15'inde.
3. 1.000,00 TL / 3 taksit → 333,34 + 333,33 + 333,33.
4. Kesim günü 31 → şubatta ayın son günü.
5. Vade farkı 120 TL → ana tutardan ayrı alan, kategoride "faiz/vade farkı".
6. 3. taksitten sonra iade → kalan taksitler ters kayıtla kapanır, limit geri açılır.
7. Kullanılabilir limit = limit − (ödenmemiş tüm taksitlerin toplamı + dönem harcamaları).

## 7. Riskler

| Risk | Önlem |
| --- | --- |
| SQLCipher + Drizzle birlikte resmî olarak belgelenmemiş | 1. haftanın ilk işi; `PRAGMA key` bağlantı açılır açılmaz, Drizzle'a ondan sonra verilir. Çalışmazsa prototip şifresiz devam eder, şifreleme MVP'ye kalır |
| DB anahtarı kaybı (uygulama verisi silinirse) | JSON yedeği şifreleme anahtarından bağımsız; kullanıcıya düzenli yedek hatırlatması |
| Expo sürüm uyumsuzluğu | Tüm paketler `npx expo install` ile; `npx expo-doctor` her hafta |
| Kapsam kayması | Bölüm 2'deki "yok" listesi kesin; yeni fikirler bir `IDEAS.md`'ye |

## 8. Sonraki adım (prototip sonrası)

Prototip geçerse planlardaki Faz 1 MVP'ye geçilir: bütçe, tekrarlayan işlemler, çoklu para birimi, ardından bildirim dinleme PoC'si (Expo native modülü, Kotlin `NotificationListenerService`). Senkron gelene kadar sunucu yok.

## Kaynaklar

- [Expo SQLite (SDK 58)](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite.md) — `useSQLCipher` seçeneği
- [Expo: Modern SQLite for React Native](https://expo.dev/blog/modern-sqlite-for-react-native-apps)
- [Drizzle + Expo SQLite](https://orm.drizzle.team/docs/get-started/expo-new)
- [Shorebird: Flutter vs React Native 2026](https://shorebird.dev/blog/flutter-vs-react-native)
- [Offline-first 2026 (DEV)](https://dev.to/dataformathub/offline-first-2026-why-most-developers-fail-at-data-synchronization-g4b)
