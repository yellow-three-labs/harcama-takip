# Harcama Takip Uygulaması: Güncel Ürün, Mimari ve Pazar Planı

*Güncelleme: 28 Kasım 2026 (ilk plan ile Gemini'nin planı birleştirildi, doğrulanmayan iddialar işaretlendi). Fiyatlar ve politikalar değişebilir, karar öncesi kaynakları tekrar kontrol edin.*

Önerilen yol: Android öncelikli, çevrimdışı çalışan (local-first) bir uygulama kurun; temel muhasebeyi ücretsiz, senkron, AI ve ortak hesabı ücretli yapın; otomasyona bildirim dinleme ve ekstre içe aktarmayla başlayıp açık bankacılığı gelir oluştuktan sonra ekleyin.

## 1. Karar özeti

- **Konumlandırma:** Türkçe, modern, taksit ve kart kesim tarihini bilen, yerel-öncelikli bir uygulama. MyExpenses'ın kilitlediği bütçe ve bölünmüş işlem bizde ücretsiz.
- **Ücretli çekirdek:** Sunucu veya AI maliyeti olanlar: senkron, web paneli, AI giriş ve fiş okuma, ortak hesap.
- **Otomasyon:** Önce bildirim dinleme (yalnızca Android), ekstre içe aktarma ve AI giriş. SMS izni çekirdek yapılmaz, açık bankacılık Faz 4'e kalır.
- **Mobil yığın:** 1 haftalık PoC ile seçilir. Varsayılan Expo (React Native), NativePHP testi geçerse alternatif.
- **Gelir ve vergi:** İlk dönemde gelir yalnızca mağaza faturalandırmasından gelir. Web (iyzico) aboneliği, vergi yapısı netleşince açılır.
- **Lisans:** MyExpenses kodu kullanılmaz (GPL-3.0), uygulama sıfırdan yazılır.

## 2. Referans uygulama ve rakipler

MyExpenses güçlü bir muhasebe çekirdeği sunuyor ama temel özellikleri kilitliyor; yerel, modern bir rakip görünmüyor.

**MyExpenses kademeleri** ([GitHub](https://github.com/mtotschnig/MyExpenses), [F-Droid](https://f-droid.org/sq/packages/org.totschnig.myexpenses), uygulama içi ekran görüntüleri; fiyatlar AB'de KDV hariç)

| Kademe | Fiyat | İçerik |
| --- | --- | --- |
| Katkı (Contrib) | €15,40 tek seferlik | Sınırsız hesap ve plan, bölünmüş muamele, dilim grafik, PDF dışa aktarma, reklamsız |
| Genişletilmiş (Extended) | €19,90 tek seferlik | Katkı'nın tamamı, bulut senkronu, otomatik yedekleme, gelişmiş CSV içe aktarma kuralları |
| Profesyonel | €6,59 / 6 ay, €10,85 / 12 ay, €19,19 / 24 ay | Genişletilmiş'in tamamı, bütçeleme, tarihçe grafiği, makbuz OCR, web arayüzü, portföy takibi, otomatik döviz kuru, FinTS, sınırsız kategori derinliği, e-posta desteği, yol haritası oyu |
| Tekil satın alma | €5,90 | Makbuz tara veya Bölünmüş muamele ayrı ayrı alınabiliyor (60 gün deneme) |

Çıkarımlar:

- Sürekli maliyeti olan özellikler (döviz kuru, FinTS, destek, OCR) süreli abonelikte, maliyeti olmayanlar tek seferlik. Bu ayrım mantıklı, biz de uyguluyoruz.
- Kilit zayıf: anahtar cihaz Android ID'sinden üretilen tuzlu bir hash ve kaynak kodu açık. Geliştirici bunun ciddi bir korunma amaçlamadığını belirtmiş ([F-Droid forum](https://cloudflare.f-droid.org/forums/topic/expense-tracking/page/2/index.html)).
- Bölünmüş işlem ve bütçe gibi temel özelliklerin ücretli olması bizim için fırsat. Bunun kullanıcı kaybettirdiği benim çıkarımım, kaynaklı bir veri değil.

**Rakipler**

| Uygulama | Odak | Fiyat |
| --- | --- | --- |
| YNAB | Sıfır tabanlı bütçe | $14,99/ay veya $109/yıl |
| Monarch Money | Hepsi bir arada, çiftler | $14,99/ay veya $99,99/yıl |
| Rocket Money | Abonelik tespiti | Ücretsiz katman, premium $7-14/ay |
| Goodbudget | Zarf yöntemi | $10/ay veya $80/yıl |
| Spendee | Görsel grafikler, ortak cüzdan | Premium yaklaşık $2,99/ay |
| GiderimVar, Defter, Monefy, AndroMoney (Türkiye listeleri) | Manuel giriş, GiderimVar SMS tanıma | Bu planda incelenmedi |
| Firefly III, Actual Budget (açık kaynak) | Self-host, Firefly III Laravel tabanlı | Bu planda araştırılmadı, genel bilgi |

Kaynaklar: [Penny Hoarder](https://www.thepennyhoarder.com/budgeting/best-expense-tracking-app/), [Pocket Clear](https://pocketclear.app/blog/best-expense-tracker-app-2026.html), [NerdWallet](https://www.nerdwallet.com/finance/learn/best-expense-tracker-apps), [Tamindir](https://www.tamindir.com/liste/android-icin-en-iyi-butce-takip-uygulamalari/). Yerel, modern ve açık bankacılık destekli bir rakip görmedim, ama Play Store'da kendiniz doğrulayın.

## 3. Otomasyon ve açık bankacılık

Açık bankacılık çalışıyor ama lisans gerektiriyor; ilk fazlarda bildirim dinleme, ekstre içe aktarma ve AI giriş daha gerçekçi.

| Yol | Durum | Risk ve not |
| --- | --- | --- |
| Açık bankacılık (HBHS) | Altyapı aktif: 16,4 milyon kullanıcı, 53 katılımcı, kredi kartları 1 Mart 2026'dan beri kapsamda. Üçüncü taraf olmak için TCMB izni gerekiyor, lisanslı kuruluş sayısı 17 | Lisanslı ortakla entegrasyon gerekir. Ortakların bireysel geliştiriciye API açıp açmadığı doğrulanmadı. Faz 4 |
| Bildirim dinleme (Android) | Banka uygulaması bildirimlerinden tutar ve işyeri çıkarılabilir | Play'in hassas veri politikasına uyum (açık bilgilendirme, Data safety formu) kontrol edilmeli. Bildirimler bankaya ve kilit ekranı ayarına göre tutar veya işyeri içermeyebilir. iOS'ta karşılığı yok |
| Ekstre içe aktarma (PDF, Excel) | Cihazda ayrıştırma, banka başına şablon | Bankalar formatı değiştirir, şablon bakımı gerekir. iOS'ta da çalışır |
| AI giriş (metin, fiş) | "Dün markete 450 TL" gibi doğal dil, fiş fotoğrafı | Sunucu maliyeti var, kota gerekir. Kullanıcı onayıyla tek tek gönderilir |
| SMS okuma | Google Play, SMS izinlerini yalnızca varsayılan SMS uygulamasına veriyor, bütçe takibi için geçici istisna çok sıkı şartlara bağlı | Çekirdek özellik yapılmaz |

Kaynaklar: [Forbes TR](https://www.forbes.com.tr/ekonomi/tcmb-acik-bankacilikta-yeni-ozellikleri-uygulamaya-aldi), [Alomaliye](https://www.alomaliye.com/2026/03/17/acik-bankacilik-hizmetlerinin-yeni-ozelliklerine-iliskin-basin-duyurusu/), [Dünya](https://www.dunya.com/kose-yazisi/artik-kartlar-da-acik-hale-geliyor/790431), [Forbes TR lisans haberi](https://www.forbes.com.tr/fintek/tcmb-den-hepsipay-ve-param-a-acik-bankacilik-izni), [BKM](https://bkm.com.tr/en/products-and-services/data-sharing-services-in-the-field-of-payment/), [Play SMS politikası](https://support.google.com/googleplay/android-developer/answer/10208820?hl=en), [Play istisnalar](https://support.google.com/googleplay/android-developer/answer/17225965).

## 4. Vergi, hukuk ve KVKK

Mobil uygulama gelirinde GVK mük. 20/B istisnası kullanılabilir, ama yalnızca mağaza gelirini kapsar; web aboneliği için ayrı yapı gerekir. Şartlar ve tutarlar değişebilir, uygulamadan önce mali müşavirle doğrulayın.

- **İstisna belgesi:** İkametgâhın bağlı olduğu vergi dairesinden alınır (GİB ana sayfası yeterli kaynak değil). Belgeyle açılan özel banka hesabına gelen tutardan banka %15 stopaj keser.
- **Kapsam:** Yalnızca elektronik uygulama dağıtım platformları (Google Play, App Store) üzerinden gelen kazanç. Platform dışı gelir otomatik kapsamda değil, yani iyzico veya web aboneliği gelirleri ayrıca değerlendirilmeli.
- **Limit:** Yıllık kazanç dördüncü gelir dilimi tutarını aşarsa istisnadan yararlanılamaz, normal beyan gerekir.
- **KDV:** Bir muhasebe sitesi bu kazancın KDV'den istisna olduğunu aktarıyor, doğrulanmalı.
- **AI ve özelge:** Ocak 2026 tarihli bir özelgenin yapay zeka ve mobil oyun uygulamalarına sınırlama getirdiği aktarılıyor. Ayrıntısını görmedim, AI'lı ürünle başvurmadan önce sorun.
- **Öneri:** İlk dönemde geliri mağaza faturalandırmasında tutun, iyzico web aboneliğini şirket kararından sonra açın. Mağaza komisyonu ve KDV sonrası net geliri hesaplayın.
- **KVKK:** Sunucuya veri aktarımı için açık rıza, gizlilik metni ve uygulama içinde "hesabımı ve verilerimi sil" seçeneği gerekir (bildiğim kadarıyla her iki mağaza da şart koşuyor, doğrulayın).
- **GPL:** MyExpenses kodu kopyalanmaz.

Kaynaklar: [GVK Tebliği Seri No 318](https://www.alomaliye.com/2022/01/12/gelir-vergisi-genel-tebligi-seri-no-318-gvk-318), [Resmî Gazete 12 Ocak 2022](https://resmigazete.gov.tr/eskiler/2022/01/20220112-4.htm), [Mobil uygulama gelirleri nasıl vergilendirilir?](https://www.muhasebenews.com/?p=171723).

## 5. Veri modeli kuralları

Bakiye hatası finans uygulamasında güveni bitirir; bu yüzden sekiz kural baştan sabitlenir.

1. **Para tutarı tamsayı:** Kuruş olarak BIGINT, asla float. Altın gram ve kripto için varlık başına ölçek tutulur (örneğin gram için miligram, kripto için 8 hane).
2. **Üç işlem türü:** Gelir, gider ve transfer ayrı. Transfer iki bacaklıdır ve harcama raporlarına girmez.
3. **Taksit motoru:** Alışveriş kart limitini toplam tutarla düşürür, taksitler kesim tarihlerine yayılır. Bölünemeyen kuruş artığı ilk taksite eklenir. Faizli taksitte vade farkı ayrı alandır. İade veya iptal taksitleri geri çevirir.
4. **Kur sabitleme:** Yabancı para işlemi, işlem anındaki kurla birlikte saklanır. Geçmiş raporlar sonradan değişmez.
5. **Bölünmüş işlem:** Alt satırların toplamı ana tutara eşit olmak zorunda, bu veritabanı seviyesinde denetlenir.
6. **Türetilmiş bakiye:** Bakiye işlemlerden hesaplanır, periyodik mutabakatla doğrulanır.
7. **Silme:** Yumuşak silme ve tombstone kaydı. Senkron silmeyi diğer cihazlara taşıyabilsin.
8. **Yerel yedek:** Şifreli dosya olarak dışa aktarma ve kullanıcının kendi bulutuna yedekleme (sunucu maliyeti yok).

## 6. Teknik mimari

Yerel şifreli SQLite ve Laravel API ile gidilir; mobil yığın 1 haftalık PoC ile seçilir.

| Katman | Karar | Not |
| --- | --- | --- |
| Mobil yığın | Varsayılan Expo (React Native). NativePHP PoC'yi geçerse Laravel koduyla birlikte tercih edilebilir | NativePHP v3 ücretsiz ve MIT lisanslı, v3.1 arka plan kuyruk işçileri getirdi ve üretimde yayınlanmış uygulamalar var. Biyometri ve güvenli depolama gibi eklentiler ücretli. Gemini'nin "olgunlaşmamış" yargısı eski |
| PoC ölçütleri | SQLCipher, NotificationListenerService eklentisi (Kotlin), widget, biyometri, build ve yayın süresi | Hangisi ölçütleri geçerse o seçilir |
| Yerel veri | SQLite + SQLCipher (AES-256) | İnternetsiz tam çalışır |
| Backend | Laravel API (Sanctum, abonelik webhook'ları, AI yönlendirme) |  |
| Web paneli | Livewire + Tailwind |  |
| Senkron | Sunucuda monoton sürüm sayacı ve kayıt başına sürüm, silmeler tombstone, çakışmada alan bazlı birleştirme | Gemini'nin updated\_at yaklaşımı, çok cihazlı çevrimdışı düzenlemede saat kaymasına açık. Cihaz saatine güvenmeyin |
| Şifreleme ve AI | Varsayılan: TLS ve sunucuda at-rest şifreleme. Opsiyonel E2EE modu: senkron uçtan uca şifreli, AI yalnızca kullanıcının tek tek gönderdiği fiş veya metinle çalışır, sunucuda toplu analiz kapalı | "E2EE ya da AI" ikilemi yok; yalnızca sunucu tarafı toplu analiz E2EE ile çakışır |
| Ödeme | Google Play Billing, Apple IAP. iyzico web ödemesi vergi yapısı sonrası | iyzico paketleriniz hazır |
| Veri kaynakları | Kur: TCMB günlük kur. Enflasyon: TCMB EVDS TÜFE. Fon ve altın: kaynak seçilecek | Bunlar genel bilgimden, doğrulanmadı. ENAG'ın resmî API'si yok ve verisi tartışmalı, isteğe bağlı elle güncellenen seçenek olabilir. TEFAS için resmî açık API bildiğim kadarıyla yok |

Kaynaklar: [heise: NativePHP Mobile](https://heise.de/-11162305), [Laravel News: NativePHP v3.1](https://laravel-news.com/index.php/nativephp-v31-the-biggest-performance-leap-yet), [NativePHP yol haritası](https://nativephp.com/docs/mobile/4/getting-started/roadmap).

## 7. Ürün katmanları ve fiyat

Çekirdek muhasebe ücretsiz; sunucu ve AI maliyeti olan ya da yüksek değer katan özellikler ücretli. Fiyatlar Gemini'nin önerisi ve kaynaksız bir varsayım, pazarda test edilmeli.

| Katman | İçerik | Fiyat (varsayım) |
| --- | --- | --- |
| Ücretsiz | Sınırsız hesap ve kategori, bölünmüş işlem, bütçe, tekrarlayan işlemler, kart kesim ve taksit takibi, çoklu para birimi (günlük kur), temel grafikler, PIN ve biyometrik kilit, CSV/JSON dışa aktarma, şifreli yerel yedek | ₺0. AI için ayda 5 fiş veya metin girişi |
| Plus | Bulut senkronu, web paneli, geniş AI kotası, abonelik tespiti, ay sonu tahmini, enflasyona göre reel harcama görünümü, altın/döviz/fon portföyü | ₺79/ay veya ₺599/yıl (yıllıkta yaklaşık %37 indirim) |
| Aile | Plus'ın tamamı, ortak cüzdan, borç-alacak bölüşme | ₺119/ay veya ₺899/yıl |
| Ömür boyu | Sunucu ve AI gerektirmeyen yerel özellikler: bildirim dinleme, ekstre içe aktarma, gelişmiş taksit ve kart analizi, PDF dışa aktarma, reklamsız | ₺1.499 tek seferlik (yaklaşık 2,5 yıllık Plus) |
| Deneme | 30 gün tüm özellikler | MyExpenses 60 gün veriyor |

- Mağaza komisyonu ve vergi sonrası net geliri hesaplayın. Fiyatlar mağazada KDV dahil gösterilir.
- Spendee'nin yaklaşık $2,99/ay fiyatıyla karşılaştırıp test edin.
- Ömür boyu paketi destek yükü getirir, yalnızca sunucu maliyeti olmayan özellikleri kapsamalı.
- AI kotası maliyet takibiyle birlikte ayarlanmalı, ücretsiz kota maliyet kaybına dönüşmesin.

## 8. Yol haritası

Tek geliştirici için Faz 0-3 yaklaşık 7-9 ay sürer; Faz 1'i Gemini 2 ay demişti, 3 ay daha gerçekçi. Geçiş ölçütleri benim önerimdir.

| Faz | Süre | Kapsam | Geçiş ölçütü |
| --- | --- | --- | --- |
| 0. Doğrulama | 2 hafta | Mobil yığın PoC (SQLCipher, bildirim dinleme, widget), 4 büyük bankanın bildirim metnini ayrıştırma, 10-15 kullanıcı görüşmesi, mali müşavirle vergi ve şirket görüşmesi | Yığın seçildi, bildirimlerin çoğundan tutar çıkarılıyor, taksit ve kesim tarihi ihtiyacı görüşmelerde doğrulandı |
| 1. Çekirdek MVP | yaklaşık 3 ay | Çevrimdışı hesap, işlem, transfer, bölünmüş işlem, kategori, kart kesim ve taksit motoru, bütçe, tekrarlayan işlemler, grafikler, kilit, şifreli yedek, CSV | Kendi kullanımınızda bakiyeler tutarlı, taksit ve bölünmüş işlem testleri geçiyor |
| 2. Plus | 1-2 ay | Delta senkron, Laravel API, web paneli, mağaza faturalandırma, ortak cüzdan, kapalı test (Play'in yeni kişisel hesap koşullarını kontrol edin), vergi belgesi | Çok cihazda çakışmasız senkron, ilk ücretli kullanıcılar |
| 3. Akıllı özellikler | 1-2 ay | AI giriş ve fiş okuma (kotalı), abonelik tespiti, reel harcama, altın/döviz/fon portföyü, bildirim dinleme ve ekstre ayrıştırma | AI çağrısı başına maliyet ve ücretsizden ücretliye dönüşüm ölçülüyor |
| 4. Büyüme | 7-9. aydan sonra | Şirketleşme, iyzico web aboneliği, lisanslı HBHS ortağıyla açık bankacılık, iOS | Kendi belirleyeceğiniz aylık gelir ve kullanıcı eşiği |

**Başarı ölçütleri:** haftalık aktif kullanıcı, 30 günlük tutma, ücretsizden ücretliye dönüşüm, AI çağrısı başına maliyet.

## 9. Doğrulanacaklar ve açık sorular

Plandaki şu iddialar henüz doğrulanmadı; karar vermeden önce kapatılmalı.

| Konu | Durum | Nasıl doğrulanır |
| --- | --- | --- |
| Lisanslı HBHS'ler bireysel geliştiriciye API açıyor mu | Doğrulanmadı (Gemini kesin yazmış) | Lisanslı kuruluşlarla ve TCMB listesiyle iletişim |
| Bildirim dinlemenin Play uyumu | Doğrulanmadı | Play politikaları, PoC ve kapalı test incelemesi |
| Ocak 2026 özelgesi ve AI uygulamaları | Ayrıntısı görülmedi | Mali müşavir |
| Web (iyzico) gelirinin vergi durumu | 20/B kapsamı dışı görünüyor | Mali müşavir, şirket kararı |
| NativePHP'de SQLCipher, widget, bildirim dinleme | Bilinmiyor | 1 haftalık PoC |
| TCMB EVDS ve kur kaynakları, TEFAS erişimi | Genel bilgi, doğrulanmadı | Resmî dokümanlar |
| TL fiyatlar | Kaynaksız varsayım | Pazar testi, rakip fiyat takibi |
| Play kapalı test koşulu | Doğrulanmadı | Play Console yardım sayfaları |

**Açık sorular**

1. Hedef kitle bireysel mi, çift veya aile mi?
2. Yalnızca Android ile mi başlanacak? Bildirim dinleme Android'e özgü, iOS'ta otomasyon ekstre ve AI ile sınırlı kalır.
3. İlk hangi bankaların bildirim ve ekstre formatları desteklenecek?
4. Kod kapalı kaynak varsayıldı. Açık kaynak isterseniz GPL ve MyExpenses'tan türetme seçenekleri yeniden değerlendirilir.

## 10. Kaynaklar

Bağlantılar arama sonuçlarından alındı; vergi ve lisans gibi kritik noktalar için resmî metinleri ayrıca açıp doğrulayın.

**MyExpenses**

- [GitHub: mtotschnig/MyExpenses](https://github.com/mtotschnig/MyExpenses)
- [F-Droid: org.totschnig.myexpenses](https://f-droid.org/sq/packages/org.totschnig.myexpenses)
- [F-Droid forum: contrib key tartışması](https://cloudflare.f-droid.org/forums/topic/expense-tracking/page/2/index.html)

**Rakipler ve fiyatlar**

- [Penny Hoarder](https://www.thepennyhoarder.com/budgeting/best-expense-tracking-app/)
- [NerdWallet](https://www.nerdwallet.com/finance/learn/best-expense-tracker-apps)
- [Pocket Clear](https://pocketclear.app/blog/best-expense-tracker-app-2026.html)
- [Tamindir: Android için bütçe takip uygulamaları](https://www.tamindir.com/liste/android-icin-en-iyi-butce-takip-uygulamalari/)
- [Firefly III](https://www.firefly-iii.org), [Actual Budget](https://actualbudget.org) (araştırılmadı)

**Açık bankacılık**

- [Forbes TR: TCMB açık bankacılıkta yeni özellikler](https://www.forbes.com.tr/ekonomi/tcmb-acik-bankacilikta-yeni-ozellikleri-uygulamaya-aldi)
- [Alomaliye: açık bankacılık yeni özellikler](https://www.alomaliye.com/2026/03/17/acik-bankacilik-hizmetlerinin-yeni-ozelliklerine-iliskin-basin-duyurusu/)
- [Dünya: kartlar da açık hale geliyor](https://www.dunya.com/kose-yazisi/artik-kartlar-da-acik-hale-geliyor/790431)
- [Forbes TR: Hepsipay ve Param'a açık bankacılık izni](https://www.forbes.com.tr/fintek/tcmb-den-hepsipay-ve-param-a-acik-bankacilik-izni)
- [BKM: veri paylaşım servisleri](https://bkm.com.tr/en/products-and-services/data-sharing-services-in-the-field-of-payment/)
- [Hukukçular Evi: HBH ve ÖEBH](https://hukukcularevi.com/danismanlik/acik-bankacilik-fintech-api-hbh-oebh-tcmb/)

**Google Play**

- [SMS ve arama kaydı izinleri](https://support.google.com/googleplay/android-developer/answer/10208820?hl=en)
- [SMS izin istisnaları](https://support.google.com/googleplay/android-developer/answer/17225965)
- [Hassas bilgi erişimi politikası](https://support.google.com/googleplay/android-developer/answer/16558241?hl=en)

**Vergi**

- [GVK Tebliği Seri No 318](https://www.alomaliye.com/2022/01/12/gelir-vergisi-genel-tebligi-seri-no-318-gvk-318)
- [Resmî Gazete, 12 Ocak 2022](https://resmigazete.gov.tr/eskiler/2022/01/20220112-4.htm)
- [Mobil uygulama gelirleri nasıl vergilendirilir?](https://www.muhasebenews.com/?p=171723)

**NativePHP**

- [heise: NativePHP Mobile](https://heise.de/-11162305)
- [Laravel News: NativePHP v3.1](https://laravel-news.com/index.php/nativephp-v31-the-biggest-performance-leap-yet)
- [NativePHP yol haritası](https://nativephp.com/docs/mobile/4/getting-started/roadmap)
