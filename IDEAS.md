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
