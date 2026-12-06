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
