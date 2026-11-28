# Harcama Takip Uygulaması — Birleşik Ürün, Mimari, Uyum ve Pazar Planı

**Hazırlanma:** 28 Kasım 2026  
**Girdi dokümanları:**  
- A: `Harcama Takip Uygulaması Güncel Ürün, Mimari ve Pazar Planı.md`  
- B: `Harcama Takip Uygulaması_ Kapsamlı Ürün, Mimari ve Pazar Planı (1).md`

**Amaç:** İki planı tek karar dokümanında birleştirmek; iddiaları kaynak/kanıt durumuna ayırmak; uygulanabilir MVP ve yol haritası çıkarmak.

> **Kural:** Bu dokümandaki vergi, Play Store, açık bankacılık ve lisanslama maddeleri ürün kararı değildir; yayın öncesi resmi kaynak ve uzman teyidi gerektiren uyum kararlarıdır. Fiyatlar hipotezdir.

---

## 1. Yönetici Özeti

### Önerilen konumlandırma
- **Türkiye odaklı, local-first, Türkçe** kişisel finans uygulaması.
- Fark: **kredi kartı kesim tarihi + taksit motoru**, **bölünmüş işlem/bütçenin ücretsiz olması**, modern mobil/web deneyimi, enflasyon/varlık görünümü.
- Referans: **MyExpenses** güçlü muhasebe çekirdeği sunuyor; ama bazı temel özellikleri kilitlemesi ve eski/Android-ağırlıklı deneyimi fırsat alanı.

### Stratejik kararlar
| Karar | Öneri | Gerekçe |
|---|---|---|
| Platform | Android-first MVP, sonra iOS | Bildirim/ekstre otomasyonu Android’de daha uygulanabilir; pazar doğrulaması önce. |
| Mimari | Local-first SQLite + şifreli depolama + opsiyonel bulut sync | Çevrimdışı hız, güven, düşük sunucu maliyeti. |
| Mobil yığın | **1 haftalık PoC ile karar**: varsayılan Expo/React Native; NativePHP alternatif | NativePHP iddiaları çekici ama kritik yetenekler PoC ile doğrulanmalı. |
| Otomasyon | Faz 1: manuel/CSV/şablon; Faz 2: ekstre içe aktarma; Faz 3: bildirim dinleme + AI | SMS/Play riski ve banka format kırılganlığı nedeniyle kademeli. |
| Gelir modeli | Temel muhasebe ücretsiz; sync/AI/web/ortak hesap ücretli | Sunucu/AI maliyetini karşılar, MyExpenses’in kilit zayıfından kaçınır. |
| Lisans/kod | MyExpenses kodu kopyalanmaz; sıfırdan kapalı veya ayrı lisanslı kod | MyExpenses GPL-3.0. |
| Vergi/ödeme | İlk gelir kanalı mağaza faturalandırması; web/iyzico uyum netleşince | 20/B ve platform dışı gelir ayrımı riskli. |

---

## 2. Kaynak Doğrulama Özeti (28 Kasım 2026)

Bu bölüm, iki plandaki kritik iddiaların tarayıcı/kaynak kontrolüdür.

| İddia | Durum | Bulgu | Kaynak |
|---|---|---|---|
| MyExpenses GPL-3.0 ve premium özellikleri | **Doğrulandı** | F-Droid sayfası lisansı `GPL-3.0-only` gösteriyor. Özelliklerde OCR, web arayüzü, sync, bütçe, portfolio, FinTS vb. geçiyor. | [F-Droid My Expenses](https://f-droid.org/en/packages/org.totschnig.myexpenses/) |
| MyExpenses katman/fiyat ayrımı | **Kısmen doğrulandı** | Resmi sitede Contrib/Extended/Professional özellik matrisi var; ancak Euro fiyatları sayfada görünmüyor. A/B’deki Euro fiyatları uygulama içi mağaza/faturalandırma ekranından tarihli doğrulanmalı. | [MyExpenses resmi site](https://www.myexpenses.mobi/en/) |
| Play Store SMS/Call Log kısıtı | **Doğrulandı** | SMS/Call Log yüksek riskli izin grubu; varsayılan handler veya geçerli istisna gerekir. Politika, bütçe/SMS para yönetimi gibi bazı istisna kullanımlarını da listeler; bu nedenle “SMS asla olmaz” değil, “yüksek inceleme/uyum riski vardır” doğru ifadedir. | [Google Play SMS/Call Log policy](https://support.google.com/googleplay/android-developer/answer/10208820?hl=en) |
| Bildirim dinleme SMS izni yerine güvenli/kesin uygun | **Doğrulanmadı / riskli** | NotificationListenerService, SMS/Call Log izni değildir; ayrı değerlendirilir. Yine de hassas veri erişimi, şeffaflık, Data safety, gizlilik ve Play inceleme riski taşır. PoC + policy review gerekir. | [Play SMS/Call Log policy](https://support.google.com/googleplay/android-developer/answer/10208820?hl=en) |
| GVK mükerrer 20/B mobil uygulama istisnası | **Kısmen doğrulandı, güncel teyit şart** | Alomaliye’de Seri No:318 metni; istisna belgesi, Türkiye’de banka hesabı, hasılat tahsili, %15 tevkifat, 2022’de 880.000 TL 4. dilim eşiği gibi şartları açıklıyor. Metinde sonraki değişiklikler de anılıyor; 2026 güncel tutar/şart/kapsam için GİB/Resmî Gazete/mali müşavir teyidi alınmalı. | [Alomaliye GVK 318](https://www.alomaliye.com/2022/01/12/gelir-vergisi-genel-tebligi-seri-no-318-gvk-318/) |
| Web/iyzico geliri 20/B kapsamında | **Belirsiz / yüksek risk** | GVK 318 metni mobil uygulama geliştiriciliğinde elektronik uygulama paylaşım/satış platformları üzerinden elde edilen kazançlara odaklanıyor. Platform dışı web tahsilatının aynı istisnaya girip girmediği ayrıca doğrulanmalı. | [Alomaliye GVK 318](https://www.alomaliye.com/2022/01/12/gelir-vergisi-genel-tebligi-seri-no-318-gvk-318/) |
| GİB güncel faydalı bilgi sayfası | **Doğrulanamadı (404)** | Bu kontrolde verilen GİB URL’si 404 döndü. Güncel GİB kaynağı manuel aranmalı. | [GİB URL - 404 gözlemi](https://gib.gov.tr/yardim-ve-kaynaklar/yararli-bilgiler/mobil-uygulama-gelistiriciligi-ve-sosyal-icerik-ureticiligi-kapsaminda-gelir-vergisi-tevkifatinda-istisna) |
| Türkiye DSSP/ÖHVPS altyapısı aktif | **Doğrulandı** | BKM DSSP sayfası AIS/PIS hizmetlerini, kapsamı ve katılımcıları yayınlıyor. Bu, altyapının var olduğunu destekler. | [BKM DSSP](https://bkm.com.tr/en/products-and-services/data-sharing-services-in-the-field-of-payment/) |
| Bireysel geliştiriciye doğrudan DSSP erişimi | **Kesin değil / pratikte zor** | BKM katılımcıları regüle kurumlar ve teknik sertifikasyon sürecinden geçen taraflar. “Bireysel geliştiriciye API açılmaz” kesin hüküm değil; “lisanslı/partner kurum gerekecek” plan varsayımı olarak yazılmalı. | [BKM DSSP](https://bkm.com.tr/en/products-and-services/data-sharing-services-in-the-field-of-payment/) |

---

## 3. Rakip ve Pazar Analizi

### 3.1 Referans: MyExpenses
- **Güçlü yönler:** Olgun muhasebe modeli, çoklu hesap, split, bütçe, export/import, sync, OCR, web UI, FinTS.
- **Zayıf yönler / fırsat:** Ücretsiz çekirdekte değer algısı kırılabiliyor; Türkiye’ye özgü taksit/kesim/ekstre/enflasyon deneyimi yok; UI modernizasyon alanı var.
- **Lisans uyarısı:** GPL-3.0 — kod/fork doğrudan alınamaz. İş mantığı benchmark edilebilir, kod kopyalanamaz.

**MyExpenses özellik matrisi (resmi site özeti):**

| Özellik | Contrib | Extended | Professional |
|---|---:|---:|---:|
| 5+ hesap | ✓ | ✓ | ✓ |
| Pie chart | ✓ | ✓ | ✓ |
| PDF yazdırma | ✓ | ✓ | ✓ |
| 3+ recurring plan | ✓ | ✓ | ✓ |
| Split transaction | ✓ | ✓ | ✓ |
| Reklamsız | ✓ | ✓ | ✓ |
| Gelişmiş CSV import |  | ✓ | ✓ |
| Cloud sync |  | ✓ | ✓ |
| Sınırsız split template/plan |  |  | ✓ |
| Email support / roadmap oyu |  |  | ✓ |
| History chart / Budgeting / OCR / Web UI |  |  | ✓ |
| Sınırsız kategori derinliği / FinTS |  |  | ✓ |

### 3.2 Küresel rakipler

| Uygulama | Odak | Yaklaşık fiyat | Bizim çıkarım |
|---|---|---:|---|
| YNAB | Sıfır tabanlı bütçe | $14.99/ay, $109/yıl | Güçlü metodoloji; TR kart/taksit yerelleşmesi zayıf. |
| Monarch Money | Hepsi bir arada, çiftler | $14.99/ay, $99.99/yıl | Güçlü aile/panel; TR banka entegrasyonu yok. |
| Rocket Money | Abonelik tespiti | Freemium, premium ~$6-14/ay | Abonelik tespiti iyi upsell. |
| Goodbudget | Zarf bütçe | $10/ay, $80/yıl | Basit ama modern otomasyon sınırlı. |
| Spendee | Görsel/cüzdan | ~ $2.99/ay | Fiyat baskısı; TR derinliği sınırlı. |
| Wallet / diğerleri | Genel bütçe | Değişken | Pazar kalabalık; yerelleşme fark yaratmalı. |

*Fiyatlar değişkendir; yayın öncesi güncel mağaza fiyatlarıyla kontrol edilmeli.*

### 3.3 Türkiye fırsatı
- Yerel beklenti: **taksit**, **ekstre kesim/son ödeme**, **kredi kartı limiti**, **TL odaklı hız**, **altın/döviz/fon**, **enflasyon algısı**.
- Yerel rakiplerde modern UX, güvenilir otomasyon ve şeffaf veri modeli eksik olabilir; bu Play Store/App Store taramasıyla doğrulanmalı.
- Açık bankacılık cazip ama MVP bariyeri yüksek: regülasyon, lisanslı partner, güvenlik denetimi, bakım maliyeti.

---

## 4. Ürün İlkeleri ve Kapsam

### 4.1 Ürün ilkeleri
1. **Güvenilir bakiye:** Muhasebe doğruluğu özellikten önce gelir.
2. **Local-first:** İnternetsiz temel akışlar çalışır.
3. **Şeffaf otomasyon:** Otomatik oluşturulan işlem kullanıcı onayıyla kesinleşir.
4. **Ücretsiz çekirdek:** Bütçe, split, taksit, temel raporlar kilitlenmez.
5. **Veri minimizasyonu:** Sunucuya yalnız gerekli veri gider; AI gönderimi açık onaylı ve ayrıştırılmış olmalı.

### 4.2 MVP kapsamı (çekirdek)
- Hesaplar: nakit, banka, kredi kartı, yatırım/cüzdan.
- İşlem tipleri: gelir, gider, **transfer**.
- Bölünmüş işlem: alt kalem toplamı ana tutara eşit.
- Kategori/etiket, arama, filtre.
- Kredi kartı: kesim günü, son ödeme, limit, taksit planı.
- Tekrarlayan işlemler, bütçe, basit grafikler.
- Yerel şifreli yedek/dışa aktarma: JSON/CSV.
- PIN/biyometrik kilit, ekran görüntüsü koruması opsiyonu.

### 4.3 MVP dışı (sonrası)
- Bildirim dinleme otomasyonu.
- PDF/XLS ekstre ayrıştırma.
- AI fiş/metin girişi.
- Bulut senkron, web paneli, ortak cüzdan.
- Açık bankacılık/DSSP.
- iOS.

---

## 5. Teknik Mimari

### 5.1 Önerilen mimari
| Katman | Öneri | Not |
|---|---|---|
| Mobil | Expo/React Native (varsayılan), PoC sonrası kesin | Hızlı teslim, ekosistem, SQLite/notifications/widget eklenti olgunluğu değerlendirilecek. |
| Alternatif | NativePHP Mobile | Laravel birlikteliği avantaj; kritik native yetenekler PoC ile kanıtlanmalı. |
| Yerel DB | SQLite | Offline-first temel. |
| Şifreleme | SQLCipher veya platform şifreleme + app-level key | Anahtar yönetimi PoC’de test edilmeli. |
| Backend | Laravel API + Sanctum | Sync, abonelik webhook, AI proxy, audit. |
| Web | Livewire + Tailwind veya basit React panel | Faz 2 sonrası. |
| Senkron | Delta sync + monoton server version + record version + tombstone | Cihaz saatine güvenilmez. |
| Çakışma | Alan bazlı merge; kritik finansal alanlarda “kullanıcı seçimi” | Son yazan kazanımı bakiye için tehlikeli. |
| AI | Sunucu proxy, kota, PII maskeleme, kullanıcı onayı | Fiş/metin tek tek gönderim; toplu analiz E2EE ile çelişir. |
| Ödeme | Google Play Billing, Apple IAP; web sonra | Vergi/iş modeli netleşince. |

### 5.2 Senkron modeli
- Her kayıt: `id (UUID)`, `workspace_id`, `updated_at_local`, `server_version`, `record_version`, `deleted_at`, `device_id`.
- Silme: hard delete değil, tombstone.
- Push: client son bilinen `server_version` sonrası değişiklikleri gönderir.
- Pull: sunucu yeni değişiklikleri döner.
- Çakışma:
  - Not/etiket gibi alanlar: alan bazlı merge.
  - Tutar/tarih/hesap gibi kritik alanlar: conflict UI.
  - Transfer/bölünmüş işlem: atomik transaction grubu olarak ele alınır.

### 5.3 Güvenlik
- Cihazda: DB şifreleme, biyometrik/PIN, hassas ekranlarda screenshot engeli opsiyonel.
- Ağda: TLS, certificate pinning opsiyon değerlendirmesi.
- Sunucuda: at-rest encryption, RBAC, audit log, minimum veri.
- KVKK/GDPR-benzeri pratikler: açık rıza, veri silme, dışa aktarma, aydınlatma metni.
- AI: kullanıcı “bu fişi analiz et” onayı vermeden ham veri gönderilmez.

---

## 6. Finansal Veri Modeli Kuralları

Bu kurallar pazarlık konusu değildir.

1. **Para tutarı BIGINT kuruş:** `1250.75 TL` = `125075`. Float/double yasak.
2. **Üç işlem tipi:** `INCOME`, `EXPENSE`, `TRANSFER`. Transfer raporlarda gider/gelir değildir.
3. **Transfer iki bacaklı:** kaynak hesap çıkış, hedef hesap giriş; tek mantıksal işlem.
4. **Bölünmüş işlem doğrulaması:** alt kalem toplamı ana tutara eşit; DB constraint/check + uygulama katmanı.
5. **Taksit motoru:**
   - Alışveriş anında toplam tutar kart kullanılabilir limitini etkiler.
   - Taksitler ekstre kesim tarihlerine göre gelecek dönemlere yayılır.
   - Bölünemeyen kuruş kalanı ilk taksite eklenir.
   - Vade farkı/faiz ayrı alan; ana tutarla karıştırılmaz.
   - İade/iptal ters kayıt üretir, geçmişi sessizce değiştirmez.
6. **Kur sabitleme:** Yabancı para işleminde `amount_minor`, `currency`, `fx_rate`, `fx_rate_date`, `base_amount_minor` saklanır.
7. **Bakiye türetilmiş değer:** Bakiye işlem akışından hesaplanır; periyodik mutabakat/rebuild mümkündür.
8. **Soft delete + tombstone:** Sync ve audit için gerekli.
9. **Event log/audit:** Kritik değişiklikler izlenebilir olmalı.

Önerilen çekirdek tablolar: `accounts`, `transactions`, `transaction_splits`, `installment_plans`, `installment_items`, `categories`, `budgets`, `recurring_rules`, `attachments`, `sync_log`, `fx_rates`, `debts`.

---

## 7. Otomasyon Stratejisi

| Yol | Değer | Risk | Karar |
|---|---|---|---|
| Manuel giriş | Yüksek doğruluk | Kullanıcı eforu | MVP çekirdeği |
| CSV/JSON içe aktarma | Yüksek | Format uyumu | MVP |
| PDF/XLS ekstre içe aktarma | Yüksek | Banka formatı değişir, şablon bakımı | Faz 2 |
| Bildirim dinleme | Orta-yüksek | Play uyumu, cihaz/OEM farkı, eksik alan | Faz 3 PoC |
| AI metin/fiş | Yüksek | Maliyet, yanlış sınıflama, gizlilik | Faz 3, kotalı |
| SMS okuma | Orta | Play policy yüksek risk, handler/istisna şartı | Varsayılan yol değil |
| Açık bankacılık DSSP | Çok yüksek | Lisans/partner, güvenlik, maliyet, süre | Faz 4 |

### Play Store uyumu notu
- SMS/Call Log izinleri için policy formu, varsayılan handler veya istisna gerekir.
- “SMS-based money management” istisnası var; ancak bütçe uygulaması için inceleme yükü, kullanıcı güveni ve ret riski yüksektir.
- Bildirim dinleme bu izin grubunun yerine geçmez; ayrı gizlilik/Data safety değerlendirmesi ister.
- Ürün kuralı: **otomatik yakalanan işlem “taslak”tır, kullanıcı onayıyla kaydedilir.**

---

## 8. Vergi, Hukuk, KVKK ve Lisans

### 8.1 Vergi / iş modeli
- **GVK mükerrer 20/B** mobil uygulama geliştiriciliği için istisna mekanizması sunuyor; ancak güncel şartlar/tutarlar değişmiş olabilir.
- 318 Tebliği metnine göre temel çerçeve: vergi dairesinden istisna belgesi, Türkiye’de banka hesabı, hasılatın bu hesaptan tahsili, banka tarafından %15 tevkifat.
- **Platform dışı gelir** (web, iyzico, danışmanlık, API satışı vb.) aynı kapsama girmeyebilir. İlk aşamada mağaza içi gelirle başlamak en düşük riskli yoldur.
- Şirketleşme, KDV, fatura/iade, stopaj beyannamesi, AI giderleri ve uluslararası gelirler mali müşavirle planlanmalı.

**Karar:** Yayın öncesi mali müşavirden yazılı teyit alınmadan “şirket kurmadan vergisiz/rahat” mesajı kullanılmayacak.

### 8.2 KVKK / gizlilik
- Aydınlatma metni, açık rıza, saklama süresi, silme/export hakkı.
- Uygulama içinde “Hesabımı ve verilerimi sil”.
- Üçüncü taraf SDK envanteri: analytics, crash, AI, ödeme.
- Sunucuya giden veri alanları Data safety / App Privacy ile birebir uyumlu olmalı.

### 8.3 Lisans / fikri mülkiyet
- MyExpenses: GPL-3.0. Kod kopyalama yok.
- Açık kaynak kütüphanelerin lisansları (MIT, Apache, GPL vb.) release öncesi SBOM ile taranmalı.
- Banka logosu/marka kullanımı ve ekstre şablonları marka/telif açısından dikkatli kullanılmalı.

---

## 9. Fiyatlandırma Hipotezi

A/B’deki fiyatlar birleştirilip **hipotez** olarak aşağıya alınmıştır. Mağaza komisyonu, vergiler, iade, AI maliyeti ve destek yükü sonrası net gelir hesaplanmadan kesin fiyat ilan edilmemelidir.

| Paket | İçerik | Hipotez fiyat | Not |
|---|---|---:|---|
| Ücretsiz | Sınırsız hesap/kategori, split, bütçe, tekrar eden işlem, kart/taksit, temel grafik, kilit, CSV/JSON, şifreli yerel yedek | ₺0 | Çekirdek değer ücretsiz kalmalı. |
| Plus | Bulut sync, web paneli, geniş AI kotası, abonelik tespiti, reel harcama, varlık/portföy | ₺79/ay veya ₺599/yıl | Sunucu/AI maliyeti burada. |
| Aile | Plus + ortak cüzdan, borç-alacak paylaşımı | ₺119/ay veya ₺899/yıl | Çoklu kullanıcı yetki modeli gerekir. |
| Ömür boyu | Sunucu/AI gerektirmeyen yerel premiumlar: gelişmiş rapor, ekstre içe aktarma, gelişmiş kart analizi, PDF/export | ₺1.499 tek seferlik | Sadece local özellik; destek yükü sınırla. |
| Deneme | Plus özellikleri | 14–30 gün | Mağaza deneme politikasıyla uyumlu seçilmeli. |

**Fiyat doğrulama backlog’u:**
- 10-15 kullanıcı görüşmesi: “hangi özellik için ödeme yaparsın?”
- Rakip fiyat tablosu: YNAB, Monarch, Spendee, Wallet, yerel uygulamalar.
- Birim ekonomi: AI çağrısı başı maliyet, sync depolama, destek.
- Mağaza komisyonu/KDV sonrası net gelir hesabı.

---

## 10. Yol Haritası

### Faz 0 — Doğrulama (2 hafta)
**Çıktılar**
- Mobil yığın PoC: SQLite/SQLCipher, background job, bildirim erişimi, widget, biometrics.
- 4 büyük bankanın bildirim/ekstre örneklerinden anonimleştirilmiş şablon analizi.
- 10-15 kullanıcı görüşmesi: taksit, kesim tarihi, ekstre, ortak bütçe acısı.
- Mali müşavir ön görüşmesi: 20/B, platform dışı gelir, şirketleşme eşiği.
- Play policy/Data safety kontrol listesi.

**Go/No-Go**
- Seçilen yığın kritik native yetenekleri geçiyor.
- Kullanıcı problemi gerçek ve ödeme niyeti var.
- Uyum riski kabul edilebilir.

### Faz 1 — Çekirdek MVP (8–12 hafta)
- Hesap/işlem/transfer/split/kategori/bütçe.
- Kredi kartı kesim, son ödeme, taksit motoru.
- Tekrarlayan işlemler, arama/filtre, temel grafikler.
- PIN/biyometrik kilit, yerel şifreli yedek, CSV/JSON.
- Muhasebe testleri: bakiye mutabakatı, taksit dağılımı, split toplamı, transfer.

**Go/No-Go**
- 2 hafta dogfooding’de bakiye hatası yok.
- Çekirdek akışlar offline çalışıyor.

### Faz 2 — Güvenli otomasyon ve Plus altyapısı (6–8 hafta)
- PDF/XLS ekstre içe aktarma şablonları.
- Delta sync, Laravel API, web paneli.
- Google Play Billing / IAP.
- Ortak cüzdan temel modeli.
- Hesap silme/veri dışa aktarma/KVKK akışları.

### Faz 3 — Akıllı özellikler (4–8 hafta)
- Bildirim dinleme (policy uygunluğu doğrulanırsa).
- AI fiş/metin girişi, kotalı.
- Abonelik tespiti, reel harcama, altın/döviz/fon.
- Gözlemlenebilirlik: AI maliyeti, dönüşüm, hata oranı.

### Faz 4 — Büyüme (gelir/kullanıcı eşiği sonrası)
- iOS.
- Şirketleşme ve web ödeme.
- Lisanslı DSSP partneri ile açık bankacılık.
- Gelişmiş aile/işletme özellikleri.

---

## 11. Faz 0 Backlog (uygulanabilir)

| ID | İş | Çıktı | Kabul kriteri |
|---|---|---|---|
| P0-01 | Mobil yığın PoC | Expo ve gerekirse NativePHP mini app | SQLite, şifreleme, biometrics, background task test raporu |
| P0-02 | Veri modeli | ERD + migration | BIGINT, transfer, split, installment, tombstone kuralları yazılı |
| P0-03 | Taksit motoru spec | Algoritma dokümanı | Kesim tarihi, kalan kuruş, iade/iptal senaryoları test case olarak |
| P0-04 | Bildirim örnekleri | Anonim örnek set | En az 4 banka, tutar/merchant/tarih ayrıştırma başarı oranı |
| P0-05 | Ekstre örnekleri | PDF/XLS şablon analizi | En az 2 banka formatı için parse edilebilir alanlar |
| P0-06 | Vergi teyidi | Mali müşavir notu | 20/B, platform dışı gelir, KDV, şirketleşme eşiği net |
| P0-07 | Play policy review | Uyum checklist’i | SMS/notification/Data safety riskleri yazılı |
| P0-08 | Kullanıcı görüşmesi | 10-15 görüşme özeti | En acı problem ve ödeme niyeti sıralaması |
| P0-09 | Fiyat hipotezi | Birim ekonomi tablosu | AI/sync maliyeti + mağaza komisyonu sonrası net |

---

## 12. Başarı Metrikleri

| Metrik | Tanım | İlk hedef |
|---|---|---|
| Aktivasyon | İlk 24 saatte ilk işlem + hesap ekleyen kullanıcı | >%60 |
| Haftalık aktif | 7 günde en az 1 işlem giren/gözden geçiren | Ölç, baseline oluştur |
| 30 gün tutma | D30 retained | >%20 MVP sonrası |
| Bakiye güveni | Kullanıcı bildirimi/mutabakat hatası | Kritik hata 0 |
| Otomasyon doğruluğu | Taslak işlemin düzeltilmeden onaylanma oranı | >%85 |
| Ücretsiz→ücretli | 30 gün içinde Plus deneme/ödeme | >%2-4 hipotez |
| AI birim maliyeti | Onaylanan işlem başına AI maliyeti | Gelirin altında |

---

## 13. Açık Sorular

1. Hedef kitle: bireysel mi, çift/aile mi, freelancer mı?
2. İlk lansman yalnız Android mi?
3. Bildirim/ekstre desteği ilk 4 banka hangileri?
4. AI özellikleri offline-first değer önermesini zayıflatıyor mu? Varsayılan kapalı mı olmalı?
5. Kapalı kaynak mı, open-core mu? (MyExpenses GPL kopyalanamaz.)
6. Ömür boyu paket gerçekten isteniyor mu, yoksa yıllık plan mı daha sağlıklı?
7. Açık bankacılık için lisanslı partner mi aranacak, yoksa uzun süre dışarıda mı bırakılacak?

---

## 14. Kaynaklar

### Resmi / birincil
- [MyExpenses resmi site](https://www.myexpenses.mobi/en/)
- [F-Droid: My Expenses](https://f-droid.org/en/packages/org.totschnig.myexpenses/)
- [GitHub: mtotschnig/MyExpenses](https://github.com/mtotschnig/MyExpenses)
- [Google Play: SMS/Call Log policy](https://support.google.com/googleplay/android-developer/answer/10208820?hl=en)
- [BKM: Data Sharing Services in the Field of Payment](https://bkm.com.tr/en/products-and-services/data-sharing-services-in-the-field-of-payment/)

### Mevzuat / ikincil (uzman teyidi gerekir)
- [Alomaliye: GVK Tebliği Seri No 318](https://www.alomaliye.com/2022/01/12/gelir-vergisi-genel-tebligi-seri-no-318-gvk-318/)
- [Resmî Gazete 12 Ocak 2022 (arşiv linki, erişim kontrol edilmeli)](https://www.resmigazete.gov.tr/eskiler/2022/01/20220112-4.htm)

### Pazar / ikincil
- [NerdWallet: Best Budget Apps](https://www.nerdwallet.com/finance/learn/best-budget-apps)
- [The Penny Hoarder: Best Expense Tracker Apps](https://www.thepennyhoarder.com/save-money/best-expense-tracker-apps/)
- [Forbes Advisor: Best Budgeting Apps](https://www.forbes.com/advisor/banking/best-budgeting-apps/)

*Son kontrol notu: Bu doküman 28 Kasım 2026’da mevcut web kaynaklarıyla hazırlanmıştır. Vergi, Play politikası ve finansal regülasyon maddeleri yayın öncesi tekrar kontrol edilmelidir.*
