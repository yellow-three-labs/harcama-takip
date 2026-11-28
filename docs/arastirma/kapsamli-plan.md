# Harcama Takip Uygulaması: Kapsamlı Ürün, Mimari ve Pazar Planı

*Son Güncelleme: Kasım 2026. Bu doküman; pazar araştırması, rakip analizi, teknik mimari standartları, finansal veri kuralları ve Türkiye mevzuatına uygun yol haritasını tek çatı altında birleştirir.*

---

## 1. Yönetici Özeti ve Stratejik Konumlandırma

* **Pazar Boşluğu:** Referans uygulama **MyExpenses**, güçlü bir muhasebe altyapısına sahip olmasına rağmen eski arayüzü, yalnızca Android odaklı olması ve temel özellikleri (bütçe, bölünmüş işlem) ücretli kilidin arkasına alması nedeniyle modern kullanıcı beklentilerini karşılamamaktadır. Türkiye pazarında ise **taksit yönetimi, ekstre kesim tarihi, enflasyon düzeltmeli reel harcama ve altın/döviz portföyünü** yerel öncelikli (local-first) hızla sunan modern bir rakip bulunmamaktadır.
* **Otomasyon Gerçekçiliği:** Türkiye'de Açık Bankacılık (BKM ÖHVPS / GEÇİT) altyapısı aktif olsa da, Hesap Bilgisi Hizmeti Sağlayıcısı (HBHS) lisanslı kurumlarla entegrasyon kurumsal şirket yapısı, yüksek sabit maliyetler ve bilgi sistemleri denetimleri gerektirir. Google Play ise SMS okuma iznini engellemektedir. Bu nedenle ilk fazlarda en gerçekçi ve maliyetsiz otomasyon yolu **Android Bildirim Dinleme (`NotificationListenerService`)**, **PDF/Excel ekstre ayrıştırma** ve **AI destekli doğal dil/fiş girişidir**.
* **İş Modeli:** Kullanıcının günlük finansal disiplin kurmasını sağlayan temel araçlar **ücretsiz**; sunucu, AI API maliyeti veya çoklu cihaz senkronizasyonu gerektiren katma değerli özellikler **abonelik/ömür boyu lisans** modeliyle sunulmalıdır.

---

## 2. Pazar ve Rakip Analizi

### 2.1 Referans Uygulama: MyExpenses (Açık Kaynak)
* **Kaynaklar:** [GitHub Deposu](https://github.com/mtotschnig/MyExpenses) | [F-Droid Sayfası](https://f-droid.org/sq/packages/org.totschnig.myexpenses) | [Lisans & Anahtar Tartışması](https://cloudflare.f-droid.org/forums/topic/expense-tracking/page/2/index.html)
* **Mimari ve Lisans Uyarısı:** MyExpenses **GPL-3.0** lisanslıdır. Kod tabanından doğrudan kopyalama veya fork yapılırsa uygulamanın tüm kaynak kodunun açık tutulması zorunludur. Ticari ve kapalı kaynak bir ürün için mimari sıfırdan inşa edilmelidir.
* **Kademe ve Fiyat Yapısı:**
  * *Ücretsiz:* Çoklu hesap, tekrarlayan işlemler, QIF/CSV aktarımı, şifre/cihaz kilidi, banka ekstresi mutabakatı, temel filtreleme.
  * *Katkı (Contrib - €15,40 tek seferlik):* Sınırsız hesap/plan, bölünmüş işlem, dilim grafik, PDF dışa aktarma, reklamsız kullanım.
  * *Genişletilmiş (Extended - €19,90 tek seferlik):* Bulut senkronizasyonu, otomatik yedekleme, gelişmiş CSV kuralları.
  * *Profesyonel (€6,59/6 ay - €10,85/yıl):* Bütçeleme, tarihçe grafiği, makbuz OCR, web arayüzü, otomatik döviz kuru, FinTS banka bağlantısı.
* **Stratejik Çıkarım:** Sunucu/API maliyeti olan özellikleri aboneliğe, cihaz içi özellikleri tek seferlik ödemeye bağlamak mantıklıdır. Ancak "bütçe" ve "bölünmüş işlem" gibi temel özellikleri ücretli yapmak kullanıcı kaybına yol açmaktadır; bu özellikler bizim ürünümüzde ücretsiz olmalıdır.

### 2.2 Küresel Rakipler
* **Kaynaklar:** [Penny Hoarder Karşılaştırması](https://www.thepennyhoarder.com/budgeting/best-expense-tracking-app/) | [NerdWallet İncelemesi](https://www.nerdwallet.com/finance/learn/best-expense-tracker-apps) | [Pocket Clear 2026](https://pocketclear.app/blog/best-expense-tracker-app-2026.html)

| Uygulama | Temel Odak | Fiyatlandırma | Güçlü / Zayıf Yönleri |
| :--- | :--- | :--- | :--- |
| **YNAB** | Sıfır tabanlı bütçeleme | $14,99/ay veya $109/yıl | Kredi kartı yönetimi çok güçlüdür; ancak fiyatı yüksek, öğrenme eğrisi dik ve TR taksit mantığı yoktur. |
| **Monarch Money** | Çiftler ve aile finansı | $14,99/ay veya $99,99/yıl | Modern arayüz ve ortak hesap yönetimi başarılıdır; Türkiye banka desteği yoktur. |
| **Rocket Money** | Abonelik tespiti | Ücretsiz / $7-$14/ay | Gereksiz abonelikleri yakalama fikri çok güçlüdür; AI katmanımıza ilham vermelidir. |
| **Spendee** | Görsel grafikler, ortak cüzdan | ~$2,99/ay | Basit ve düşük fiyatlıdır; bireysel kullanıcıda tutunma oranı yüksektir. |

### 2.3 Türkiye Pazarı ve Açık Kaynak Alternatifler
* **Yerel Rakipler:** [Tamindir Bütçe Uygulamaları Listesi](https://www.tamindir.com/liste/android-icin-en-iyi-butce-takip-uygulamalari/) incelendiğinde *GiderimVar, Para Yönetimi, Defter, Splitwise* ve *Monefy* öne çıkmaktadır. Yerel uygulamaların çoğu eski arayüzlüdür ve modern AI veya enflasyon/taksit odaklı finansal analiz sunmamaktadır.
* **Self-Host Açık Kaynaklar:** [Firefly III](https://www.firefly-iii.org) (Laravel tabanlı, çok güçlü arka plan ama zayıf mobil deneyim) ve [Actual Budget](https://actualbudget.org) (Local-first zarf bütçeleme modeli). Veri yapısı ve senkronizasyon mantığı açısından incelenmesi faydalıdır.

---

## 3. Türkiye Pazarı Gerçekleri, Mevzuat ve Risk Yönetimi

### 3.1 Açık Bankacılık (BKM ÖHVPS / GEÇİT) Gerçekliği
* **Kaynaklar:** [TCMB Yeni Özellikler (Forbes TR)](https://www.forbes.com.tr/ekonomi/tcmb-acik-bankacilikta-yeni-ozellikleri-uygulamaya-aldi) | [ÖHVPS Basın Duyurusu](https://www.alomaliye.com/2026/03/17/acik-bankacilik-hizmetlerinin-yeni-ozelliklerine-iliskin-basin-duyurusu/) | [Kredi Kartları Kapsamı (Dünya)](https://www.dunya.com/kose-yazisi/artik-kartlar-da-acik-hale-geliyor/790431) | [BKM Veri Paylaşım Servisleri](https://bkm.com.tr/en/products-and-services/data-sharing-services-in-the-field-of-payment/) | [HBHS Hukuki Çerçeve](https://hukukcularevi.com/danismanlik/acik-bankacilik-fintech-api-hbh-oebh-tcmb/)
* **Durum:** Kredi kartları da dahil olmak üzere açık bankacılık ekosistemi Türkiye'de aktiftir. Ancak hesap verisi çekmek için TCMB lisanslı bir Hesap Bilgisi Hizmeti Sağlayıcısı (HBHS) olmak veya lisanslı bir kuruluşla ([Hepsipay/Param vb.](https://www.forbes.com.tr/fintek/tcmb-den-hepsipay-ve-param-a-acik-bankacilik-izni)) B2B ortaklık kurmak gerekir.
* **Engel ve Çözüm:** Lisanslı HBHS kurumları bireysel geliştiricilere API açmamakta; Ltd./A.Ş. şirket yapısı, yüksek aylık sabit ücretler ve ISO 27001 / sızma testi gibi denetimler istemektedir. Bu nedenle Açık Bankacılık **Faz 1 (MVP) kapsamından çıkarılmalı**, uygulama belirli bir kullanıcı ve gelir hacmine ulaştıktan sonra (Faz 4) devreye alınmalıdır.

### 3.2 Otomasyon Alternatifleri ve Google Play Politikaları
* **SMS İzni Kısıtı:** Google Play, `READ_SMS` iznini yalnızca varsayılan SMS uygulamalarına vermektedir ([Google Play SMS Politikası](https://support.google.com/googleplay/android-developer/answer/10208820?hl=en) | [İstisnalar](https://support.google.com/googleplay/android-developer/answer/17225965) | [Hassas İzinler](https://support.google.com/googleplay/android-developer/answer/16558241?hl=en)). Uygulamanın mağazadan reddedilmemesi için SMS okuma izni kesinlikle istenmemelidir.
* **Çözüm 1 — Bildirim Dinleme (`NotificationListenerService`):** Android cihazlarda banka mobil uygulamalarının gönderdiği anlık harcama bildirimlerini okuyan izin mekanizması Play Store politikalarına uygundur. Kullanıcı izniyle gelen bildirim metninden tutar ve işyeri adı ayrıştırılarak otomatik harcama taslağı oluşturulabilir.
* **Çözüm 2 — Ekstre Ayrıştırıcı (PDF/Excel Parser):** Kullanıcıların mobil bankacılıktan indirdiği PDF veya XLS hesap/kart ekstrelerini yerel olarak okuyup içe aktaran hazır şablonlar sunulmalıdır.

### 3.3 Hukuk, KVKK ve Vergilendirme (Türkiye)
* **KVKK Uyumu:** Finansal veriler hassastır. Gizlilik politikası açık olmalı, sunucuya veri aktarımı için açık rıza alınmalı ve hem Google Play hem App Store zorunluluğu olan **"Hesabımı ve Tüm Verilerimi Kalıcı Sil"** butonu uygulama içinde yer almalıdır.
* **Vergi İstisnası (GVK Mükerrer 20/B):** Uygulamadan gelir elde etmeye başlamadan önce şirket kurma maliyetine girmeden, Gelir İdaresi Başkanlığı'ndan *"Mobil Uygulama Geliştirici İstisna Belgesi"* alınmalı ve buna özel bir banka hesabı açılmalıdır. Bu sayede elde edilen gelirler üzerinden banka otomatik olarak **%15 sabit gelir vergisi stopajı** keser ve beyanname/şirket yükü ortadan kalkar ([GİB İstisna Rehberi](https://www.gib.gov.tr)).

---

## 4. Teknik Mimari ve Mühendislik Standartları

Hızlı geliştirme, çevrimdışı çalışma (offline-first) ve yüksek güvenlik için önerilen teknoloji yığını:

| Katman | Seçilen Teknoloji | Gerekçe ve Teknik Detay |
| :--- | :--- | :--- |
| **Mobil Uygulama** | **React Native (Expo)** veya **Flutter** | NativePHP mobil tarafta henüz olgunlaşmamıştır. Expo veya Flutter; biyometrik kilit, yerel SQLite, widget ve Android bildirim dinleme modüllerini sorunsuz çalıştırır. |
| **Yerel Veritabanı** | **SQLite + SQLCipher** | İnternet bağlantısı olmadan sıfır gecikmeyle (0ms) açılış ve kayıt sağlar. Veritabanı dosyası cihazda AES-256 ile şifreli tutulur. |
| **Backend & API** | **Laravel (PHP 8.3+)** | Kullanıcı yönetimi (Sanctum), abonelik webhook'ları, AI istek yönlendirme ve web paneli için en hızlı geliştirme ekosistemidir. |
| **Web Paneli** | **Livewire + Tailwind CSS** veya **React** | Geniş ekranda bütçe planlama, Excel/PDF yükleme ve detaylı raporlama için web arayüzü sunar. |
| **Senkronizasyon** | **Delta Sync (Değişiklik Bazlı)** | Tüm veriyi değil, yalnızca son senkronizasyondan sonra değişen satırları (`updated_at`, `deleted_at` ve `UUID` tabanlı) sunucuyla eşitler. |
| **Güvenlik vs. AI Dengesi** | **TLS + Encryption at Rest** | Veriler sunucuda E2EE (uçtan uca şifreli) tutulursa sunucu taraflı AI analizi yapılamaz. Veriler aktarımda TLS, sunucu diskinde şifreli (at-rest) tutulmalı; AI analizleri kullanıcının açık onayıyla izole şekilde işlenmelidir. |

---

## 5. Finansal Veri Modeli ve Muhasebe Kuralları

Uygulamanın finansal olarak hatasız çalışması için veritabanı tasarımında şu **5 temel kural** zorunludur:

1. **Kuruş Hassasiyeti (Integer Aritmetiği):** Veritabanında para tutarları asla `FLOAT` veya `DOUBLE` olarak saklanmamalıdır. Tüm tutarlar **kuruş cinsinden `BIGINT`** olarak tutulmalıdır (Örn: `1.250,75 TL` -> `125075`). Aksi halde ondalık yuvarlama hataları hesap bakiyelerinde sapmaya yol açar.
2. **Transfer ve Harcama Ayrımı:** Kendi vadesiz hesabından kredi kartına borç ödemek veya döviz hesabına para aktarmak bir "harcama" değildir. Sistemde `INCOME` (Gelir), `EXPENSE` (Gider) ve `TRANSFER` (Hesaplar Arası Virman) olmak üzere üç ayrı hareket tipi bulunmalıdır.
3. **Kredi Kartı Taksit Motoru:** 6.000 TL'lik 6 taksitli bir işlem girildiğinde:
   * Kredi kartının kullanılabilir limitinden anında 6.000 TL düşülmelidir.
   * İşlem, takip eden 6 ayın ekstre kesim tarihlerine göre otomatik olarak 6 ayrı 1.000 TL'lik gelecek dönem kaydına bölünmelidir.
4. **Kur Sabitlemesi:** Döviz veya altın cinsinden yapılan bir işlemde, işlemin gerçekleştiği andaki kur (`exchange_rate`) işlem satırına kaydedilmelidir. Gelecekte kur değiştiğinde geçmiş tarihte yapılan harcamanın o günkü TL değeri bozulmamalıdır.
5. **Yerel Yedekleme ve Kurtarma:** Bulut aboneliği olmayan kullanıcıların veri kaybı yaşamaması için cihaz hafızasına veya kullanıcının kendi Google Drive/iCloud hesabına tek tuşla şifreli `.db` / `.json` yedek alma ve geri yükleme özelliği sunulmalıdır.

---

## 6. Ürün Özellik Matrisi ve Türkiye Farklılaştırıcıları

### 6.1 Ücretsiz Katman (Kazanım ve Tutundurma)
* Sınırsız hesap (Nakit, Banka, Kredi Kartı, Yatırım) ve sınırsız alt kategori.
* Bölünmüş işlem (Tek market fişini "Gıda" ve "Temizlik" olarak bölme).
* Temel bütçeleme ve tekrarlayan işlemler (Maaş, kira, faturalar).
* Kredi kartı hesap kesim tarihi, son ödeme tarihi ve temel taksit takibi.
* Çoklu para birimi ve manuel/günlük kur desteği.
* Biyometrik kilit (FaceID / Parmak İzi), PIN ve ekran görüntüsü engelleme (`FLAG_SECURE`).
* CSV/JSON içe-dışa aktarma ve yerel şifreli yedekleme.

### 6.2 Ücretli Katman — Plus & Aile (Gelir Modeli)
* **Bulut Senkronizasyonu ve Web Paneli:** Çoklu cihaz ve bilgisayar tarayıcısından erişim.
* **AI Asistanı:**
  * Doğal dille hızlı işlem girişi (*"Dün akşam restoranda 850 TL ödedim, yemek kategorisi"*).
  * Fiş/fatura fotoğrafından OCR ile kalem kalem ürün ve KDV ayrıştırma.
  * Otomatik kategorileme ve tekrarlayan gizli abonelik tespiti.
* **Türkiye'ye Özel Gelişmiş Finans Araçları:**
  * **Enflasyon Düzeltmeli Reel Görünüm:** TÜİK/ENAG verileriyle geçmiş harcamaların bugünkü alım gücü karşılığını gösterme.
  * **Varlık ve Portföy Takibi:** Gram altın, çeyrek altın, döviz ve TEFAS yatırım fonlarının anlık değerini tek ekranda izleme.
  * **Banka Ekstresi İçe Aktarma:** Türk bankalarının PDF/Excel ekstrelerini otomatik okuma.
  * **Alman Usulü / IBAN Paylaşımı:** Fiş tutarını kişilere bölüp tek tuşla IBAN ile WhatsApp üzerinden paylaşma.
* **Ortak / Aile Cüzdanı:** Eşler veya ev arkadaşları için ortak bütçe, harcama paylaşımı ve borç-alacak denkleştirme.

---

## 7. Fiyatlandırma Stratejisi

Sunucu, veritabanı ve AI API maliyetlerini karşılayabilecek gerçekçi Türkiye fiyatlandırması:

* **Ücretsiz Plan:** Çekirdek özelliklerin tamamı + AI özellikleri için aylık deneme kotası (örn. ayda 5 fiş tarama / doğal dil girişi).
* **Plus Plan (Bireysel):** **₺79 / ay** veya **₺599 / yıl** (Yıllık planda ~%37 indirim).
* **Aile / Ortak Plan:** **₺119 / ay** veya **₺899 / yıl** (4 kişiye kadar ortak cüzdan ve tüm Plus özellikleri).
* **Ömür Boyu Lisans (Lifetime):** **₺1.499 (Tek seferlik)** — Sunucu/AI maliyeti yaratmayan yerel özelliklerin tamamını (gelişmiş taksit/kart analizleri, sınırsız yerel rapor, PDF dışa aktarma, reklamsız deneyim) ömür boyu açar.
* **Deneme Süresi:** Yeni kayıt olan her kullanıcıya ilk **30 gün boyunca** tüm Plus özellikleri ücretsiz olarak sunulmalıdır.

---

## 8. Uygulama Yol Haritası ve Kontrol Listesi

### Faz 0: Doğrulama ve Prototip (Hafta 1 - 2)
- [ ] **Teknoloji Kurulumu:** Expo (React Native) veya Flutter projesi oluşturup SQLite + SQLCipher entegrasyonunu test etmek.
- [ ] **Veritabanı Şeması:** `accounts`, `transactions`, `installments`, `categories`, `budgets` ve `sync_logs` tablolarını kuruş (`BIGINT`) mantığıyla tasarlamak.
- [ ] **Bildirim Dinleme PoC:** Android `NotificationListenerService` ile 3-4 büyük Türk bankasının (Garanti, İş Bankası, Yapı Kredi, Ziraat) bildirim metinlerini ayrıştıran küçük bir test modülü yazmak.
- [ ] **Kullanıcı Görüşmeleri:** En az 10-15 potansiyel kullanıcıya kredi kartı taksit ve harcama takibindeki en büyük sorunlarını sormak.

### Faz 1: Çekirdek MVP (Ay 1 - 2)
- [ ] Çevrimdışı çalışan hesap, işlem, transfer, bölünmüş işlem ve kategori modülleri.
- [ ] Kredi kartı kesim tarihi ve otomatik taksit dağıtım motoru.
- [ ] Temel bütçe barları ve aylık gelir-gider grafikleri.
- [ ] Biyometrik kilit ve yerel şifreli yedekleme/geri yükleme.
- [ ] GVK Mükerrer 20/B vergi istisna belgesi başvurusu ve Google Play / App Store geliştirici hesaplarının hazırlanması.

### Faz 2: Bulut, Web ve Ödeme Altyapısı (Ay 3 - 4)
- [ ] Laravel API üzerinde Delta Sync (değişiklik bazlı senkronizasyon) altyapısı.
- [ ] Web paneli (geniş ekran raporlama ve PDF/Excel banka ekstresi yükleme).
- [ ] Google Play Billing, Apple IAP ve web üzerinden [iyzico](https://www.iyzico.com) abonelik entegrasyonu.
- [ ] Ortak/Aile cüzdanı ve Alman usulü harcama bölüşme akışı.

### Faz 3: AI Katmanı ve Türkiye Finans Araçları (Ay 5 - 6)
- [ ] Fiş OCR ve doğal dille harcama girişi API entegrasyonu (kullanıcı bazlı kota sistemiyle).
- [ ] Enflasyon düzeltmeli reel harcama grafikleri ve altın/döviz/fon portföy ekranı.
- [ ] Abonelik tespiti ve yaklaşan kredi kartı ödemeleri için akıllı bildirimler.

### Faz 4: Büyüme ve Açık Bankacılık (Ay 7+)
- [ ] Kullanıcı sayısı ve MRR (aylık düzenli gelir) belirli bir eşiği geçtiğinde şirketleşme ve lisanslı bir HBHS (Açık Bankacılık) kurumuyla B2B entegrasyon.

---

## 9. Tüm Kaynaklar ve Referans Bağlantıları

* **Referans Proje (MyExpenses):**
  * GitHub Kaynak Kodu: https://github.com/mtotschnig/MyExpenses
  * F-Droid Paket Sayfası: https://f-droid.org/sq/packages/org.totschnig.myexpenses
  * F-Droid Lisans Anahtarı Tartışması: https://cloudflare.f-droid.org/forums/topic/expense-tracking/page/2/index.html
* **Rakip Analizleri ve Açık Kaynak Alternatifler:**
  * Penny Hoarder Karşılaştırması: https://www.thepennyhoarder.com/budgeting/best-expense-tracking-app/
  * NerdWallet İncelemesi: https://www.nerdwallet.com/finance/learn/best-expense-tracker-apps
  * Pocket Clear 2026 Analizi: https://pocketclear.app/blog/best-expense-tracker-app-2026.html
  * Tamindir Türkiye Bütçe Uygulamaları: https://www.tamindir.com/liste/android-icin-en-iyi-butce-takip-uygulamalari/
  * Firefly III: https://www.firefly-iii.org
  * Actual Budget: https://actualbudget.org
* **Türkiye Açık Bankacılık ve Mevzuat:**
  * TCMB Açık Bankacılık Yenilikleri (Forbes TR): https://www.forbes.com.tr/ekonomi/tcmb-acik-bankacilikta-yeni-ozellikleri-uygulamaya-aldi
  * ÖHVPS Basın Duyurusu (Alomaliye): https://www.alomaliye.com/2026/03/17/acik-bankacilik-hizmetlerinin-yeni-ozelliklerine-iliskin-basin-duyurusu/
  * Kredi Kartlarının Açık Bankacılığa Dahil Olması (Dünya): https://www.dunya.com/kose-yazisi/artik-kartlar-da-acik-hale-geliyor/790431
  * Hepsipay ve Param Açık Bankacılık İzni (Forbes TR): https://www.forbes.com.tr/fintek/tcmb-den-hepsipay-ve-param-a-acik-bankacilik-izni
  * BKM Ödeme Alanında Veri Paylaşım Servisleri: https://bkm.com.tr/en/products-and-services/data-sharing-services-in-the-field-of-payment/
  * HBHS ve ÖEBHS Hukuki Çerçeve (Hukukçular Evi): https://hukukcularevi.com/danismanlik/acik-bankacilik-fintech-api-hbh-oebh-tcmb/
* **Google Play Politikaları:**
  * SMS ve Arama Kaydı İzinleri Politikası: https://support.google.com/googleplay/android-developer/answer/10208820?hl=en
  * SMS İzin İstisnaları: https://support.google.com/googleplay/android-developer/answer/17225965
  * Hassas Bilgi Erişimi Politikası: https://support.google.com/googleplay/android-developer/answer/16558241?hl=en