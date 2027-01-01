# STP Simulator - Kurumsal Ağ STP Yapılandırma, Görselleştirme ve Simülasyon Konsolu

> **Ağ Mühendisleri, Siber Güvenlik Uzmanları ve Ağ Öğrencileri İçin Spanning Tree Protocol (IEEE 802.1D / 802.1w / 802.1s CIST) Görselleştirme, BPDU Analiz ve Failover Simülasyon Konsolu**

![STP Simulator Önizleme](./preview.png)

---

## Ne İşe Yarar ve Hangi Sorunları Çözer?

Spanning Tree Protokolü'nü (STP/RSTP/MSTP) yapılandırmak, kök köprü (Root Bridge) seçimlerini takip etmek ve engellenen (blocked/discarding) portları manuel hesaplamak zaman alıcı ve hataya açıktır.

`STP Simulator` şu temel sorunları çözer:

1. **Döngü (Loop) Riskine Karşı Kök Köprü Hesaplamalarını Otomatikleştirir:**  
   Her bağlı ağ bileşeninde (partitioned/split-network dahil) en düşük Bridge ID (`16-bit Priority + 48-bit sayısal MAC`) mantığıyla Kök Köprü (`Root Bridge 👑`) seçimini deterministik olarak hesaplar.
2. **Port Rollerini ve Durumlarını Görselleştirir:**  
   Kök Port (`RP`), Atanmış Port (`DP`), Alternatif Port (`AP` / `BLK` / `DISC`) ve Yedek Port (`BKP` — self-loop) atamalarını renk kodlu ve canlı durumlarla (`FORWARDING`, `BLOCKING`, `DISCARDING`) etkileşimli SVG tuvali üzerinde gösterir.
3. **Canlı Trafik Kesintisi ve Rota Değişimi (Failover) Simülasyonu Sağlar:**  
   Herhangi bir kabloya veya `COST` rozetine çift tıklayıp `HAT KESİK (DOWN / Shutdown)` yapabilir; engellenmiş Alternatif Portların trafiği devralışını ve `FAILOVER` syslog izini canlı izleyebilirsiniz.
4. **BPDU Çerçeve İncelemesi (BPDU Frame Viewer):**  
   Aktif Designated Port'lardan yayınlanan sürüme duyarlı BPDU çerçevelerini (`802.1D Type 0x00`, `802.1w RST BPDU Type 0x02`, `802.1s MST BPDU Type 0x02`) — `Root Bridge ID`, `Root Path Cost`, `Sender Bridge ID`, `Sender Port ID`, hop bazlı `Message Age`, `Max Age`, `Hello Time` ve `Forward Delay` alanlarıyla birlikte incelersiniz.
5. **Çoklu Protokol Desteği (802.1D / 802.1w / 802.1s CIST/MST0):**  
   IEEE 802.1D (Klasik STP, doğrudan `2 × Fwd Delay` / dolaylı `Max Age + 2 × Fwd Delay`), IEEE 802.1w (RSTP ~2sn P/A) ve IEEE 802.1s (MSTP CIST/MST0 tek örnek) standartları arasında tek tıkla geçiş sunar.
6. **Dinamik Yol Maliyeti ve IEEE 802.1D Zamanlayıcı Doğrulaması:**  
   IEEE Short 16-bit (`1..65535`) ve IEEE 802.1t Long 32-bit (`1..200000000`) maliyet standartlarını destekler. Zamanlayıcıları (`Max Age 6–40s`, `Hello 1–10s`, `Forward Delay 4–30s`) her iki IEEE 802.1D kısıtına göre doğrular:
   - `2 × (Forward Delay - 1) ≥ Max Age`
   - `Max Age ≥ 2 × (Hello Time + 1)`

---

## İnternet Üzerinden Doğrudan Kullanım (GitHub Pages)

👉 **[https://furrkanyasar.github.io/stp-simulator/](https://furrkanyasar.github.io/stp-simulator/)**

---

## Bilgisayarınızda Kurulum ve Çalıştırma

### Gereksinimler
- Node.js 20+ ve npm
- Modern bir internet tarayıcısı (Chrome, Edge, Firefox, Safari)

### Geliştirme Ortamı (Vite)

```bash
git clone https://github.com/furrkanyasar/stp-simulator.git
cd stp-simulator
npm install
npm run dev
```

Varsayılan geliştirme adresi: `http://127.0.0.1:5173`

### Üretim Derlemesi ve Yerel Güvenli Sunucu (`dist/`)

```bash
npm run build
npm start
```

`npm start` (`node server.js`), yalnızca derlenmiş `dist/` klasörünü `http://localhost:3000` (loopback `127.0.0.1`) üzerinden güvenlik başlıkları (CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Host` doğrulaması) ile sunar.

### Test, Tip Kontrolü ve Lint

```bash
npm run typecheck
npm run lint
npm test
```

---

## Proje Dosya Yapısı

```text
stp-simulator/
├── index.html                   # Vite SPA giriş noktası (CSP + font metadata)
├── server.js                    # Sertleştirilmiş yerel dist/ statik HTTP sunucusu
├── package.json                 # Bağımlılıklar, GPL-3.0 metadata ve npm scriptleri
├── tsconfig.json                # Uygulama TypeScript strict derleme ayarları
├── tsconfig.node.json           # Vite/Vitest/test TypeScript ayarları
├── vite.config.ts               # Vite geliştirme ve dinamik base build ayarları
├── vitest.config.ts             # Vitest birim test yapılandırması
├── eslint.config.js             # ESLint v9 flat konfigürasyonu
├── tailwind.config.js           # Tailwind CSS konfigürasyonu
├── postcss.config.js            # PostCSS konfigürasyonu
├── preview.png                  # Uygulama önizleme görseli
├── README.md                    # Proje dokümantasyonu (TR/EN)
├── LICENSE                      # GNU GPL-3.0 Lisansı
├── .github/
│   ├── dependabot.yml           # GitHub Actions & npm güvenlik güncellemeleri
│   └── workflows/
│       └── deploy.yml           # PR kalite kapısı + ayrık build/deploy Pages hattı
├── tests/
│   ├── stpEngine.test.ts        # STP/RSTP protokol ve kenar durum testleri
│   ├── validation.test.ts       # MAC, maliyet, isim ve zamanlayıcı doğrulama testleri
│   └── server.test.ts           # server.js yol güvenliği ve Host doğrulama testleri
└── src/
    ├── App.tsx                  # Atomik reducer tabanlı topoloji & durum yönetimi
    ├── main.tsx                 # React giriş noktası + ErrorBoundary
    ├── index.css                # Global stiller ve no-scrollbar yardımcıları
    ├── hooks/
    │   └── useModalA11y.ts      # WCAG 2.1 AA focus trap, Escape & backdrop koruması
    ├── components/
    │   ├── ErrorBoundary.tsx         # Beklenmedik çalışma zamanı hata kurtarma katmanı
    │   ├── Header.tsx                # 44px kontrol çubuğu (protokol, maliyet, preset, dil)
    │   ├── TopologyCanvas.tsx        # Pointer/rAF tabanlı SVG tuvali, Bezier paralel linkler
    │   ├── SyslogPanel.tsx           # Kategori filtreli, Türkçe-duyarlı aramalı syslog konsolu
    │   ├── LinkInspectorModal.tsx    # Hat hızı, özel maliyet, UP/DOWN & BPDU tetikleyici
    │   ├── SwitchInspectorModal.tsx  # Bridge Priority, unicast MAC ve ad düzenleyici
    │   ├── BPDUViewerModal.tsx       # Sürüme duyarlı BPDU çerçeve görüntüleyici
    │   ├── STPTimersModal.tsx        # IEEE 802.1D zamanlayıcı yapılandırma penceresi
    │   └── GuidedTourModal.tsx       # Çift dilli 8 adımlı etkileşimli tur ve el kitabı
    └── core/
        ├── types.ts                  # Temel TypeScript tipleri ve sabitler
        ├── costTable.ts              # Tek kaynaklı IEEE Short 16-bit & Long 32-bit tabloları
        ├── validation.ts             # Saf doğrulama ve sanitize yardımcıları
        ├── stpEngine.ts              # Çoklu-ada destekli saf STP yakınsama motoru
        ├── presets.ts                # Hazır topoloji şablonları (2, 3, 4, 5 Switch)
        └── i18n.ts                   # Türkçe / İngilizce çeviri sözlüğü
```

---

## Lisans

Bu proje **GNU General Public License v3.0 (GPL-3.0)** ile lisanslanmıştır.

---

<details>
<summary><b>English Documentation (Click to expand)</b></summary>

<br>

# STP Simulator - Enterprise Network STP Configuration, Visualization & Simulation Console

> **Spanning Tree Protocol (IEEE 802.1D / 802.1w / 802.1s CIST) Visualization, BPDU Inspection, and Failover Simulation Console for Network Engineers and Students**

![STP Simulator Preview](./preview.png)

### Key Capabilities

- **Multi-Protocol Support:** Switch between IEEE 802.1D (Classic STP), IEEE 802.1w (RSTP), and IEEE 802.1s (MSTP CIST/MST0 single-instance) with version-accurate port states, cost defaults, and BPDU types (`0x00` / `0x02`).
- **Deterministic Multi-Island STP Engine:** Connected-component Root Bridge election (`16-bit Priority + 48-bit numeric MAC`), full 5-step IEEE 802.1D tie-breaking, hop-based `Message Age` / `Max Age` enforcement, and port/link cost overrides.
- **Live Failover & BPDU Inspector:** Double-click any link or `COST` badge to change speed (`10M`–`100G`), apply custom cost overrides, simulate `LINK DOWN`, or inspect live BPDU headers.
- **IEEE 802.1D Timer Validation:** Enforces both `2 × (Forward Delay - 1) ≥ Max Age` and `Max Age ≥ 2 × (Hello Time + 1)`.
- **Category-Filtered Syslog & Bilingual UI:** Searchable Turkish/English Syslog covering `ENGINE`, `ROOT`, `COST`, `ROLE`, `LOOP`, `BLOCK`, `FAILOVER`, `ACTION`, `BPDU`, and `TIMER`.

### Local Setup & Commands

```bash
git clone https://github.com/furrkanyasar/stp-simulator.git
cd stp-simulator
npm install

npm run dev        # Start Vite dev server at http://127.0.0.1:5173
npm run typecheck  # Strict TypeScript checks (src + config/tests)
npm run lint       # ESLint checks
npm test           # Run Vitest protocol, validation & server security tests
npm run build      # Build production bundle into dist/
npm start          # Serve hardened dist/ bundle at http://localhost:3000
```

### Live Demo (GitHub Pages)

👉 **[https://furrkanyasar.github.io/stp-simulator/](https://furrkanyasar.github.io/stp-simulator/)**

### License

Licensed under **GNU General Public License v3.0 (GPL-3.0)**.

</details>
