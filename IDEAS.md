# Fikirler (prototip kapsamı dışı)

[Prototip planı](docs/PROTOTIP_PLANI.md) bölüm 7: "Bölüm 2'deki 'yok' listesi kesin; yeni fikirler bir `IDEAS.md`'ye."
Buradakiler prototip bittikten sonra (Faz 1 MVP) değerlendirilir. Zaten yapılmış ama planda olmayanlar da kayıt için burada.

## Planda yoktu, yapıldı (kapsam genişlemesi)

| Ne | Ne zaman | Not |
| --- | --- | --- |
| Borçlar modülü (kişi hesapları, borç ver/al/ödeme) | 2026-11-28 | Kullanıcı isteği; `accounts.type = 'person'` |
| Eski borç tarihi, "Hesabımdan düşülsün/düşülmesin", kişiyi düzenle + eski borcu hesaba aktarma | 2026-11-30 | Gerçek kullanımda çıkan ihtiyaç; `opening_date` migration'ı |
| Raporlarda Gün / Hafta / Ay çubuk grafiği | 2026-11-30 | Planda yalnız "6 aylık gelir-gider" vardı |
| Özet'te "Durumum" (net varlık) kartı | 2026-11-30 | Plan madde 6'nın genişletilmesi |

## Bekleyen fikirler

- **Altın / döviz hesapları (çoklu para birimi).** Planın "yok" listesinde. `currency` alanı şemada hazır. Kural taslağı: işlem anındaki kur sabitlenir, TL↔döviz transferinde iki tutar, kur önce elle girilir. Tahmini yarım gün+.
- **Taksitli işlem silinince ödenmiş taksitlerin raporlardan düşmesi** (bilinen konu): Kart borcunda kalıyor, raporlarda kayboluyor. İade/iptal akışıyla birlikte ele alınmalı.
- **Kişi düzenle: "şimdi verdim" ile oluşmuş transferi düzenleme.** Şu an düzenleme ekranı yalnız eski borca dokunuyor; transfer ayrıca İşlemler'den düzenleniyor.
- **Bütçe, tekrarlayan işlemler, bildirim dinleme** — planın Faz 1 MVP listesinde.

## Rakip incelemesi: Yetir — Gelir Gider Takip (2026-12-06)

[Google Play](https://play.google.com/store/apps/details?id=com.finanscepte.giderimvar) · 100 B+ indirme, 3,9 puan, freemium. Bize çok yakın: internetsiz, hesapsız, veri telefonda, uygulama kilidi.

**Onlarda olup bizde olmayanlar** (öneri sırası yanında):

| Özellik | Not | Öncelik |
| --- | --- | --- |
| Altın / döviz / vadeli hesaplar, her hesap kendi biriminde | Zaten bekleyen fikir (yukarıda) | 1 |
| Düzenli işlemler (maaş, kira, abonelik vade gününde kendiliğinden işlenir) | Plan Faz 1 | 2 |
| Şablonlar (tek dokunuşla kayıt; tutar sabit/değişken) | Düzenli işlemlerle aynı altyapı | 2 |
| Bütçe: dönem üst sınırı, "bugün ne kadar harcayabilirim", kategori limitleri | Plan Faz 1; kayıttan sonra "bugün kalan" gösterimi | 3 |
| Özet'te artan/azalan kategori | Raporlardaki veriden türetilebilir, küçük iş | 3 |
| Etiketler, fiş fotoğrafı | | sonra |
| Birikim hedefleri | | sonra |
| Yatırım takibi (hisse, fon, kripto; maliyet, kâr/zarar) | | sonra |
| PDF rapor, çeyreklik/yıllık rapor | Biz yalnız CSV | sonra |
| Hane paylaşımı (değişiklik diğer telefonlarda görünür) | Senkron gerektirir; planda sunucu yok | sonra |
| Rozetler, meydan okumalar | | sonra |
| 8 dil | Biz yalnız Türkçe | sonra |

**Mağaza ekran görüntülerinden ek bulgular (8 görsel):**

| Ekran | Ne gösteriyor | Bizim için not |
| --- | --- | --- |
| "Sadece yaz. Yapay zekâ doldurur." | Tek cümleden işlem: "Dün markette 480" → Gider / 480 ₺ / Market / Dün, "Forma aktar" ile onay. Aynı kutuda soru-cevap: "Hedefe yetişiyor muyum?" → "kayıtlarından" yanıt. | Doğal dilden giriş **AI'sız da yapılabilir**: Türkçe tarih kelimeleri (dün, bugün, geçen cuma) + tutar + kategori anahtar kelimesi eşleme, cihazda, internetsiz. Soru-cevap gerçek LLM ister → veri dışarı çıkar; ya cihaz içi model (Android Gemini Nano / ML Kit GenAI, yalnız yeni cihazlar) ya da açıkça onaylı, isteğe bağlı bulut. |
| "Hep gözünün önünde." | Ana ekran **widget'ları** (bugün harcanabilir 1.330 ₺, hızlı ekle: Kahve/Market/Ulaşım, yaklaşan ödemeler: Kira/Netflix/Maaş) + **kilit ekranı** halka göstergesi (%62). | Widget fikri listede yoktu. Expo'da native widget modülü gerekir (orta-büyük iş). |
| "Limitinin altında kal." | Kalan harcama limiti 17.841 ₺, günlük 1.330 ₺; gelir/gider/fark kutuları; limit aşılınca kart kırmızıya döner. | Bütçe maddesinin görsel karşılığı; Özet'teki Gelir/Gider kutularımıza "Fark" ve limit çubuğu eklenebilir. |
| "Haftan, özetlendi." | AI haftalık özet ("Geçen hafta 6.420 ₺ harcadın, öncekinden 880 ₺ az, en büyük pay Market"), 7 günün kaçında kayıt girildiği (seri). Hedef kartı: "Kapadokya tatili", biriken/kalan, "Yakını geçtin", "bu ay en fazla X harcayabilirsin". | Haftalık özet cümlesi **şablonla, AI'sız** üretilebilir (periodTotals + categoryBreakdown zaten var). Kayıt serisi = alışkanlık özelliği. |
| "Tüm hesapların tek yerde." | Vadesiz, Cep (nakit), Birikim, Vadeli mevduat, Altın (12 g Au, ≈ TL), Dolar hesabı (1.246,60 $ ≈ TL), Kredi kartı; her satırda dönem değişimi (+6.240 ₺). **"Ekstreyi yapay zekâ ile oku": PDF, CSV, Excel veya fotoğraf, her satır kategorili.** | Ekstre içe aktarma bizim uzun vadeli planda var. CSV/Excel cihazda ayrıştırılabilir; PDF/fotoğraf için cihaz içi OCR (ML Kit Text Recognition, ücretsiz, internetsiz). Hesap satırında "dönem değişimi" küçük iş. |
| "Paran nereye gidiyor, gör." | Günlük harcama çubuk grafiği (son 23 gün), kategori kırılımı yatay çubuklarla. | Bizde Gün raporu ve pasta var; yatay çubuklu kategori listesi pastadan daha okunur olabilir. |
| "Fişi çek. Gerisi tamam." | Fiş fotoğrafından tutar, mağaza, kategori, tarih okunur; taslak → "Onayla". | Cihaz içi OCR + basit kural (TOPLAM satırı, mağaza adı ilk satır). AI olmadan da çalışır, isabeti düşük olabilir. |
| "Gerçek net varlık." | Net varlık + geçen döneme göre değişim; varlık/borç çubuğu; yatırım portföyü (kıymetli maden, döviz, hisse yüzdeleri); "Daire" gibi özel varlık ve değer grafiği. | Durumum kartımıza "geçen aya göre değişim" eklenebilir. Özel varlık (ev, araba) değer güncellemeyle. |

**AI konusunda ilke önerisi:** "Veri sende" farkımızı korumak için AI özellikleri ya cihaz içinde çalışmalı ya da her kullanımda açık onayla, yalnız gerekli metin gönderilmeli. Önce AI gerektirmeyen yarısı yapılabilir: cümleden işlem (kural tabanlı), şablon haftalık özet, cihaz içi OCR.

**Bizim farkımız (konumlandırma):**
- Veri toplamıyoruz: Yetir'in Play veri güvenliği bölümü konum ve kişisel bilgi toplayıp 3. taraflarla paylaşabildiğini söylüyor. Bizde sunucu yok, veritabanı SQLCipher ile şifreli.
- Taksit motoru: kesim tarihlerine yayılım, kuruş artığı ilk taksite, raporlarda taksit taksit sayım. Yetir'de yalnız "taksitlere böl" var, ayrıntısı bilinmiyor.
- Kredi kartında dönem borcu / gelecek dönem / limit (Yetir kesim ve son ödeme gününü yeni eklemiş).

### Planlarımızla karşılaştırma (docs/arastirma/birlesik-plan.md, guncel-plan.md, kapsamli-plan.md)

**Çürüyen varsayım:** Araştırma planları "yerel rakipler eski arayüzlü, modern AI veya taksit/enflasyon analizi sunmuyor" diyordu ve GiderimVar'ı "manuel giriş + SMS tanıma, incelenmedi" diye geçiyordu. GiderimVar artık **Yetir**: modern arayüz, AI giriş, ekstre/fiş okuma, çoklu para birimi, bütçe, hedef, yatırım, widget ve hane senkronu var. Yani "modern yerel rakip yok" boşluğu **kapanmış**; plandaki konumlandırma güncellenmeli.

| Plan maddesi | Bizim plandaki fazı | Yetir'de | Yorum |
| --- | --- | --- | --- |
| Hesap/işlem/transfer/split/kategori | Prototip ✅ | Var | Eşit |
| Kredi kartı kesim, son ödeme, limit | Prototip ✅ | Yeni eklemiş | Biz önde (dönem borcu, gelecek dönem) |
| Taksit motoru (kesime yayılım, kuruş artığı, rapor) | Prototip ✅ | "Taksitlere böl" | Derinliği bilinmiyor; **asıl farkımız olabilir, doğrulanmalı** |
| Borç/alacak | Plan dışı, yapıldı ✅ | Var | Eşit |
| Bütçe, günlük harcanabilir | Faz 1 | Var, öne çıkarılmış | Temel beklenti olmuş |
| Tekrarlayan işlem, şablon | Faz 1 | Var | Temel beklenti |
| Altın/döviz/fon | Faz 3 (Plus) | Var, ücretsiz görünüyor | Faz 1'e çekilmeli (zaten sırada) |
| Widget | Faz 0 PoC'de "denenecek" | Ana ekran + kilit ekranı | Planda özellik olarak yoktu → eklenmeli |
| CSV/JSON | Prototip ✅ | CSV + PDF rapor | PDF rapor eksik |
| PDF/XLS ekstre içe aktarma | Faz 2 | AI ile, fotoğraf dahil | Plan doğru; cihaz içi OCR ile yapılabilir |
| AI metin/fiş girişi | Faz 3, kotalı, bulut | Var | Kural tabanlı sürüm Faz 1'e çekilebilir |
| Bildirim dinleme | Faz 3 PoC | Görünmüyor (eski SMS tanıma vardı) | **Fırsat**: Android'de banka bildiriminden taslak işlem |
| Abonelik tespiti | Faz 3 | Görünmüyor | Fırsat |
| Enflasyon düzeltmeli reel harcama | Faz 3 (Plus) | Yok | **Fırsat**, Türkiye'ye özgü |
| Kart ekstresiyle mutabakat | Prototip ölçütü | Yok | Fırsat ("kuruşu kuruşuna tutuyor") |
| Bulut senkron, ortak cüzdan | Faz 2 (Plus/Aile) | Hane senkronu var | Onlar önde; bizde sunucu yok kararı |
| Veri minimizasyonu, şifreli DB | İlke | Konum + kişisel veri topluyor, 3. tarafla paylaşabiliyor | **En net farkımız** |
| Ücretsiz çekirdek (bütçe/split/taksit) | İlke | Çoğu ücretsiz, bazı özellikler ücretli; yorumlarda "pahalı" | Fiyatları incelenmeli |
| Rozet/seri, hedefler | Yok | Var | Sonra |

### Öneriler

1. **Prototipi kapat, sonra Faz 1'e geç.** Eksik: 2 hafta kendi kullanım + kart ekstresiyle kuruş mutabakatı, dalların `main`'e birleştirilmesi, gerçek telefonda geri yükleme denemesi.
2. **Konumlandırmayı değiştir:** "modern yerel uygulama" artık fark değil. Yeni cümle: **"Verin telefondan çıkmaz; kredi kartını ve taksitlerini kuruşu kuruşuna bilen tek uygulama."** Özellik sayısında Yetir'le yarışma; gizlilik + kart/taksit doğruluğu + Türkiye'ye özgü (enflasyon) üzerine kur.
3. **Faz 1 sırası (temel beklentiler + ucuz farklar):**
   1. Altın/döviz hesapları (zaten sırada).
   2. Tekrarlayan işlemler + şablonlar (aynı altyapı).
   3. Bütçe + "bugün ne kadar harcayabilirim" + limit aşınca kırmızı kart.
   4. Ucuz görsel kazanımlar: Özet'e "Fark" kutusu, net varlıkta "geçen aya göre", hesap satırında dönem değişimi, kategori kırılımında yatay çubuk.
   5. **Taksit takvimi** ekranı: "önümüzdeki aylarda kartlara ne kadar taksit düşecek" — taksit farkımızı görünür kılar.
4. **AI olmadan "akıllı" giriş (Faz 1 sonu):** cümleden işlem ("dün markette 480", "kuveyt kartla 3 taksit 6000 telefon") kural tabanlı, cihazda; haftalık özet cümlesi şablonla. Kullanıcıya "yapay zekâ" kadar hızlı gelir, veri dışarı çıkmaz.
5. **Faz 2'ye widget ekle:** "bugün harcanabilir" + hızlı ekle + yaklaşan ödemeler. Expo'da native modül gerekir; Yetir bunu ikinci ekran görüntüsünde öne çıkarıyor, kullanıcılar için görünür bir değer.
6. **Faz 2 ekstre/fiş okuma cihaz içi:** CSV/Excel ayrıştırma + ML Kit Text Recognition (PDF/fotoğraf). Otomatik kayıt değil, taslak + onay (plan ilkesi 3).
7. **Faz 3'te Yetir'de olmayanlara yüklen:** bildirim dinleme (banka bildiriminden taslak), abonelik tespiti, enflasyon düzeltmeli reel harcama. LLM soru-cevap en sona, cihaz içi model veya açık onaylı isteğe bağlı bulut.
8. **Doğrulama işleri (kod değil):**
   - Yetir'i telefona kurup denemek: taksit gerçekten kesim tarihine yayılıyor mu, kuruş artığı, kart limiti; AI özellikleri ücretli mi, internetsiz çalışıyor mu.
   - Yetir'in uygulama içi fiyatlarını not etmek (plan fiyat hipotezi ₺79/ay Plus ile karşılaştırma).
   - Araştırma planlarındaki rakip bölümüne Yetir'i eklemek.
