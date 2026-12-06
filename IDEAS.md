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

**Bizim farkımız (konumlandırma):**
- Veri toplamıyoruz: Yetir'in Play veri güvenliği bölümü konum ve kişisel bilgi toplayıp 3. taraflarla paylaşabildiğini söylüyor. Bizde sunucu yok, veritabanı SQLCipher ile şifreli.
- Taksit motoru: kesim tarihlerine yayılım, kuruş artığı ilk taksite, raporlarda taksit taksit sayım. Yetir'de yalnız "taksitlere böl" var, ayrıntısı bilinmiyor.
- Kredi kartında dönem borcu / gelecek dönem / limit (Yetir kesim ve son ödeme gününü yeni eklemiş).
