import { Language } from './types';

export interface Translations {
  // Header & Navigation
  version: string;
  stpClassic: string;
  stpRapid: string;
  stpMultiple: string;
  costStandard: string;
  shortLabel: string;
  longLabel: string;
  presetTopologies: string;
  recalculate: string;
  addSwitch: string;
  clearCanvas: string;
  timersButton: string;
  helpButton: string;

  // Canvas & Wiring
  modeLabel: string;
  sourceLabel: string;
  wiringModeOn: string;
  wiringModeOff: string;
  wiringStep1: string;
  wiringStep2: string;
  wiringSameSwitchWarn: string;
  wiringBannerOff: string;
  trafficSimulation: string;
  onLabel: string;
  offLabel: string;
  rootBridge: string;
  selectPortTitle: string;
  addNewPort: string;
  disconnectPort: string;
  portOccupied: string;
  portAvailable: string;
  zoomIn: string;
  zoomOut: string;
  zoomReset: string;

  // Switch & Link Inspectors
  switchName: string;
  macAddress: string;
  priority: string;
  priorityStepHint: string;
  priorityPrimaryRootHint: string;
  priorityDefaultHint: string;
  editSwitch: string;
  deleteSwitch: string;
  deleteLink: string;
  linkSpeed: string;
  customCost: string;
  customCostPlaceholder: string;
  activeProtocolStandard: string;
  standardSuffix: string;
  pathCostLabel: string;
  linkStatus: string;
  linkUp: string;
  linkDown: string;
  cancel: string;
  save: string;
  close: string;
  apply: string;
  inspectorTitleLink: string;

  // Validation Messages
  macErrorFormat: string;
  macErrorDuplicate: string;
  macErrorReserved: string;
  costErrorInvalid: string;

  // BPDU Viewer
  bpduViewerTitle: string;
  linkLabel: string;
  bpduRootBridgeId: string;
  bpduRootPathCost: string;
  bpduSenderBridgeId: string;
  bpduSenderPortId: string;
  bpduMessageAge: string;
  bpduMaxAge: string;
  bpduHelloTime: string;
  bpduForwardDelay: string;

  // STP Timers Modal
  timersTitle: string;
  timersIeeeNote: string;
  timerMaxAgeDesc: string;
  timerHelloDesc: string;
  timerFwdDelayDesc: string;
  timersConvergenceLabel: string;
  timersIeeeRulesHeader: string;

  // Syslog Panel
  syslogTitle: string;
  autoLabel: string;
  manualLabel: string;
  searchLogsPlaceholder: string;
  noLogsYet: string;
  noMatchingLogs: string;

  // Guided Tour & Manual
  helpTitle: string;
  finishTour: string;
  nextTourStep: string;
  prevTourStep: string;
  manualTabTitle: string;
  tourTabTitle: string;
  tourStep1Title: string;
  tourStep1Desc: string;
  tourStep2Title: string;
  tourStep2Desc: string;
  tourStep3Title: string;
  tourStep3Desc: string;
  tourStep4Title: string;
  tourStep4Desc: string;
  tourStep5Title: string;
  tourStep5Desc: string;
  tourStep6Title: string;
  tourStep6Desc: string;
  tourStep7Title: string;
  tourStep7Desc: string;
  tourStep8Title: string;
  tourStep8Desc: string;
  manualIntroTitle: string;
  manualIntroBody: string;
  manualRootCardTitle: string;
  manualRootCardBody: string;
  manualCostCardTitle: string;
  manualCostCardBody: string;
  manualOpsTitle: string;
  manualOp1Label: string;
  manualOp1Desc: string;
  manualOp2Label: string;
  manualOp2Desc: string;
  manualOp3Label: string;
  manualOp3Desc: string;
  manualOp4Label: string;
  manualOp4Desc: string;
  manualOp5Label: string;
  manualOp5Desc: string;
}

export const translations: Record<Language, Translations> = {
  en: {
    version: 'Version',
    stpClassic: '802.1D (STP)',
    stpRapid: '802.1w (RSTP)',
    stpMultiple: '802.1s (MSTP)',
    costStandard: 'Cost Model',
    shortLabel: 'Short',
    longLabel: 'Long',
    presetTopologies: 'Preset Topologies',
    recalculate: 'Recalculate',
    addSwitch: '+ Add Switch',
    clearCanvas: 'Clear All',
    timersButton: 'Timers',
    helpButton: 'Help & Tour',

    modeLabel: 'MODE',
    sourceLabel: 'Source',
    wiringModeOn: 'WIRING ACTIVE',
    wiringModeOff: '🔌 Connect Cable',
    wiringStep1: 'STEP 1: Click source switch to pick exit port.',
    wiringStep2: 'STEP 2: Click destination switch to attach cable.',
    wiringSameSwitchWarn: 'Select a different destination switch to connect cable.',
    wiringBannerOff: 'Click switch to inspect. Drag switch to move. Drag empty canvas background to pan view.',
    trafficSimulation: 'Traffic Flow',
    onLabel: 'ON',
    offLabel: 'OFF',
    rootBridge: 'Root Bridge',
    selectPortTitle: 'SELECT PORT FOR CABLE',
    addNewPort: '+ Add New Port',
    disconnectPort: 'Disconnect Cable',
    portOccupied: 'CONNECTED',
    portAvailable: 'FREE / OPEN',
    zoomIn: 'Zoom In (+)',
    zoomOut: 'Zoom Out (-)',
    zoomReset: 'Fit / Reset View',

    switchName: 'Switch Name',
    macAddress: 'MAC Address',
    priority: 'Bridge Priority (BID)',
    priorityStepHint: '(Increment of 4096)',
    priorityPrimaryRootHint: '(Common Primary Root)',
    priorityDefaultHint: '(Default)',
    editSwitch: 'Inspect Switch',
    deleteSwitch: 'Delete Switch',
    deleteLink: 'Delete Link',
    linkSpeed: 'Bandwidth Speed',
    customCost: 'Custom Path Cost Override',
    customCostPlaceholder: 'e.g. 50 (override default speed cost)',
    activeProtocolStandard: 'Active Protocol Standard',
    standardSuffix: 'Standard',
    pathCostLabel: 'Path Cost',
    linkStatus: 'Link State',
    linkUp: 'LINK UP (Operational)',
    linkDown: 'LINK DOWN (Shutdown / Severed)',
    cancel: 'Cancel',
    save: 'Save Changes',
    close: 'Close',
    apply: 'Apply',
    inspectorTitleLink: 'LINK & PATH COST INSPECTOR',

    macErrorFormat: 'Invalid MAC format. Use XX:XX:XX:XX:XX:XX.',
    macErrorDuplicate: 'Duplicate MAC address. Every switch must have a unique MAC.',
    macErrorReserved: 'Reserved MAC not allowed (all-zero, broadcast, or multicast).',
    costErrorInvalid: 'Enter a whole number between 1 and',

    bpduViewerTitle: 'BPDU Frame Viewer',
    linkLabel: 'Link',
    bpduRootBridgeId: 'Root Bridge ID',
    bpduRootPathCost: 'Root Path Cost',
    bpduSenderBridgeId: 'Sender Bridge ID',
    bpduSenderPortId: 'Sender Port ID',
    bpduMessageAge: 'Message Age',
    bpduMaxAge: 'Max Age',
    bpduHelloTime: 'Hello Time',
    bpduForwardDelay: 'Forward Delay',

    timersTitle: 'STP Timers',
    timersIeeeNote: 'IEEE 802.1D compliant: These timers are set by the Root Bridge and distributed via BPDUs.',
    timerMaxAgeDesc: 'How long a BPDU is stored before discard',
    timerHelloDesc: 'Interval between Root Bridge BPDUs',
    timerFwdDelayDesc: 'Time spent in Listening & Learning states',
    timersConvergenceLabel: '802.1D Convergence (Direct / Indirect)',
    timersIeeeRulesHeader: 'IEEE 802.1D timer constraints:',

    syslogTitle: 'Syslog Trace',
    autoLabel: 'AUTO',
    manualLabel: 'MANUAL',
    searchLogsPlaceholder: 'Search logs...',
    noLogsYet: 'No logs yet...',
    noMatchingLogs: 'No logs match the active filter/search.',

    helpTitle: 'STP Simulator Guide & Interactive Tour',
    finishTour: 'Finish Tour',
    nextTourStep: 'Next Step →',
    prevTourStep: '← Previous',
    manualTabTitle: '📘 STP Crash Course & Operations Manual',
    tourTabTitle: '🚀 Interactive 8-Step Tour',

    tourStep1Title: '1. STP Protocol Selector (802.1D / 802.1w / 802.1s)',
    tourStep1Desc: 'Switch between 802.1D (Classic STP 30–50s convergence), 802.1w (RSTP ~2s P/A convergence), and 802.1s (MSTP CIST/MST0). Each protocol uses different port states, cost defaults, and BPDU types.',
    tourStep2Title: '2. Path Cost Standards (Short 16-bit vs Long 32-bit)',
    tourStep2Desc: 'Toggle between IEEE 802.1D Short Cost (10M=100, 100M=19, 1G=4, 10G=2, 40G=1, 100G=1) and IEEE 802.1t Long Cost (10M=2M, 100M=200K, 1G=20K, 10G=2K, 40G=500, 100G=200). Path costs update across all links in real time.',
    tourStep3Title: '3. Presets & Canvas Repositioning (2, 3, 4, 5 Switches)',
    tourStep3Desc: 'Load built-in topologies from the "Preset Topologies" menu (2-Switch Direct, 3-Switch Triangle, 4-Switch Ring, or 5-Switch Mesh). Drag any switch node or empty canvas background freely, or use Reset View to fit.',
    tourStep4Title: '4. Cable Wiring Wizard (Port-to-Port Wiring)',
    tourStep4Desc: 'Click "🔌 Connect Cable". Step 1: Click source switch and pick an exit port. Step 2: Click destination switch and port (or add a new port) to connect. Use ✂️ Disconnect Cable in the port modal to detach cables.',
    tourStep5Title: '5. Root Bridge Priority Inspector (Lowest BID Wins 👑)',
    tourStep5Desc: 'Double-click any switch card or click the sliders icon in its header to edit Bridge Priority (0 to 61440 in steps of 4096), MAC address, and switch name. The lowest Bridge ID in each connected island is crowned Root Bridge.',
    tourStep6Title: '6. Path Cost & Bandwidth Inspector + STP Timers',
    tourStep6Desc: 'Double-click any cable or its COST badge to open the Link Inspector. Set a Custom Path Cost Override or change Link Speed (100G to 10M). Click Timers in the header to configure Max Age, Hello Time, and Forward Delay with IEEE 802.1D validation.',
    tourStep7Title: '7. BPDU Frame Viewer & Syslog Trace',
    tourStep7Desc: 'In the Link Inspector, click the green BPDU button to inspect the active BPDU frame (Root Bridge ID, Path Cost, Sender Bridge ID, Port ID, Message Age, Timers). Follow live convergence logs in the right Syslog panel with category filters.',
    tourStep8Title: '8. Link Failover & Redundancy Simulation',
    tourStep8Desc: 'Double-click any cable and set Link State to LINK DOWN (Shutdown) to simulate a physical cable cut. Watch blocked Alternate Ports (AP) unblock into Root/Designated Ports to restore forwarding.',

    manualIntroTitle: 'What Are STP Root Bridge & Path Cost?',
    manualIntroBody: 'Spanning Tree Protocol (STP) prevents Layer 2 Ethernet broadcast storms and switching loops. Within every connected network segment, the switch with the lowest Bridge ID (BID = Priority + MAC) is elected Root Bridge 👑.',
    manualRootCardTitle: '👑 Root Bridge Election',
    manualRootCardBody: 'Lowest Bridge Priority (default 32768, multiples of 4096) wins; ties break by lowest 48-bit numeric MAC address.',
    manualCostCardTitle: '⚡ Path Cost & Speeds',
    manualCostCardBody: 'Short 16-bit (10G=2, 1G=4, 100M=19, 10M=100) or Long 32-bit (10G=2K, 1G=20K, 100M=200K, 10M=2M). Double-click any link to override cost.',
    manualOpsTitle: 'Operator Controls & Quick Actions',
    manualOp1Label: 'Connect Cable:',
    manualOp1Desc: 'Enable 🔌 Connect Cable mode and click two switches in order to pick their ports.',
    manualOp2Label: 'Disconnect Cable:',
    manualOp2Desc: 'Click the red ✂️ Disconnect Cable button inside the port selection modal.',
    manualOp3Label: 'Delete Switch:',
    manualOp3Desc: 'Click the trash icon in the switch card header or inside Switch Inspector.',
    manualOp4Label: 'Change Path Cost:',
    manualOp4Desc: 'Double-click a cable or its COST badge to change speed or set a custom cost override.',
    manualOp5Label: 'Simulate Failover:',
    manualOp5Desc: 'Double-click a cable and set its state to LINK DOWN (Shutdown).',
  },
  tr: {
    version: 'Sürüm',
    stpClassic: '802.1D (STP)',
    stpRapid: '802.1w (RSTP)',
    stpMultiple: '802.1s (MSTP)',
    costStandard: 'Maliyet Modeli',
    shortLabel: 'Kısa',
    longLabel: 'Uzun',
    presetTopologies: 'Hazır Topolojiler',
    recalculate: 'Yeniden Hesapla',
    addSwitch: '+ Switch Ekle',
    clearCanvas: 'Tümünü Temizle',
    timersButton: 'Zamanlayıcılar',
    helpButton: 'Yardım & Tur',

    modeLabel: 'MOD',
    sourceLabel: 'Kaynak',
    wiringModeOn: 'KABLO BAĞLAMA AKTİF',
    wiringModeOff: '🔌 Kablo Tak',
    wiringStep1: 'ADIM 1: Çıkış portunu seçmek için kaynak anahtara tıklayın.',
    wiringStep2: 'ADIM 2: Kabloyu bağlamak için hedef anahtara tıklayın.',
    wiringSameSwitchWarn: 'Kablo bağlamak için farklı bir hedef anahtar seçin.',
    wiringBannerOff: 'İncelemek için anahtara tıklayın. Taşımak için sürükleyin. Görünümü kaydırmak için boş tuval alanını sürükleyin.',
    trafficSimulation: 'Trafik Akışı',
    onLabel: 'AÇIK',
    offLabel: 'KAPALI',
    rootBridge: 'Kök Köprü (Root Bridge)',
    selectPortTitle: 'KABLO İÇİN PORT SEÇİN',
    addNewPort: '+ Yeni Port Ekle',
    disconnectPort: 'Bağlantıyı Kaldır',
    portOccupied: 'KABLO BAĞLI',
    portAvailable: 'BOŞ PORT',
    zoomIn: 'Yakınlaştır (+)',
    zoomOut: 'Uzaklaştır (-)',
    zoomReset: 'Sığdır / Sıfırla',

    switchName: 'Anahtar Adı',
    macAddress: 'MAC Adresi',
    priority: 'Köprü Önceliği (BID)',
    priorityStepHint: '(4096 Katları)',
    priorityPrimaryRootHint: '(Yaygın Birincil Kök)',
    priorityDefaultHint: '(Varsayılan)',
    editSwitch: 'Anahtarı İncele / Düzenle',
    deleteSwitch: 'Anahtarı Sil',
    deleteLink: 'Bağlantıyı Sil',
    linkSpeed: 'Bant Genişliği Hızı',
    customCost: 'Özel Yol Maliyeti (Cost Override)',
    customCostPlaceholder: 'Örn: 50 (varsayılan hız maliyetini ezmek için)',
    activeProtocolStandard: 'Aktif Protokol Standardı',
    standardSuffix: 'Standardı',
    pathCostLabel: 'Yol Maliyeti',
    linkStatus: 'Hat Durumu',
    linkUp: 'HAT AKTİF (UP)',
    linkDown: 'HAT KESİK (DOWN / Shutdown)',
    cancel: 'İptal',
    save: 'Kaydet',
    close: 'Kapat',
    apply: 'Uygula',
    inspectorTitleLink: 'HAT & MALİYET DÜZENLEYİCİ',

    macErrorFormat: 'Geçersiz MAC formatı. XX:XX:XX:XX:XX:XX kullanın.',
    macErrorDuplicate: 'Bu MAC adresi başka bir anahtarda kullanılıyor.',
    macErrorReserved: 'Rezerve MAC kabul edilmez (tümü sıfır, broadcast veya multicast).',
    costErrorInvalid: 'Lütfen 1 ile şu üst sınır arasında bir tam sayı girin:',

    bpduViewerTitle: 'BPDU Çerçeve Görüntüleyici',
    linkLabel: 'Hat',
    bpduRootBridgeId: 'Kök Köprü ID (Root BID)',
    bpduRootPathCost: 'Kök Yol Maliyeti',
    bpduSenderBridgeId: 'Gönderici Köprü ID',
    bpduSenderPortId: 'Gönderici Port ID',
    bpduMessageAge: 'Mesaj Yaşı (Message Age)',
    bpduMaxAge: 'Max Age (Maksimum Süre)',
    bpduHelloTime: 'Hello Süresi (Hello Time)',
    bpduForwardDelay: 'İletim Gecikmesi (Forward Delay)',

    timersTitle: 'STP Zamanlayıcıları',
    timersIeeeNote: 'IEEE 802.1D uyumlu: Bu zamanlayıcılar Kök Köprü tarafından belirlenir ve BPDU ile dağıtılır.',
    timerMaxAgeDesc: 'BPDU atılmadan önce geçerli kalma süresi',
    timerHelloDesc: 'Kök Köprüden BPDU gönderme aralığı',
    timerFwdDelayDesc: 'Listening ve Learning durumlarındaki bekleme süresi',
    timersConvergenceLabel: '802.1D Yakınsama (Doğrudan / Dolaylı)',
    timersIeeeRulesHeader: 'IEEE 802.1D zamanlayıcı kuralları:',

    syslogTitle: 'Syslog İzi',
    autoLabel: 'OTOMATİK',
    manualLabel: 'MANUEL',
    searchLogsPlaceholder: 'Log ara...',
    noLogsYet: 'Henüz log kaydı yok...',
    noMatchingLogs: 'Aktif filtre veya arama ile eşleşen log yok.',

    helpTitle: 'STP Simulator Kullanım Rehberi & Adım Adım Tur',
    finishTour: 'Turu Bitir',
    nextTourStep: 'Sonraki Adım →',
    prevTourStep: '← Önceki',
    manualTabTitle: '📘 STP Rehberi & Kullanım El Kitabı',
    tourTabTitle: '🚀 Etkileşimli 8 Adımlı Tur',

    tourStep1Title: '1. STP Protokol Sürüm Seçimi (802.1D / 802.1w / 802.1s)',
    tourStep1Desc: '802.1D (Klasik STP 30–50sn yakınsama), 802.1w (RSTP ~2sn P/A yakınsama) ve 802.1s (MSTP CIST/MST0) arasında geçiş yapın. Her protokol farklı port durumları, varsayılan maliyetler ve BPDU tipleri kullanır.',
    tourStep2Title: '2. Yol Maliyet Standartları (Kısa 16-bit vs Uzun 32-bit)',
    tourStep2Desc: 'IEEE 802.1D Kısa Maliyet (10M=100, 100M=19, 1G=4, 10G=2, 40G=1, 100G=1) ve IEEE 802.1t Uzun Maliyet (10M=2M, 100M=200K, 1G=20K, 10G=2K, 40G=500, 100G=200) arasında geçiş yapın. Maliyetler anında güncellenir.',
    tourStep3Title: '3. Hazır Topolojiler & Tuval Taşıma (2, 3, 4, 5 Switch)',
    tourStep3Desc: '"Hazır Topolojiler" menüsünden 2\'li Direkt, 3\'lü Üçgen, 4\'lü Halka veya 5\'li Mesh yapılarını yükleyin. Anahtarları veya tuval arka planını fareyle tutup serbestçe kaydırın; Sıfırla butonuyla topolojiyi sığdırın.',
    tourStep4Title: '4. Kablo Bağlama Sihirbazı (Port-to-Port Kablolama)',
    tourStep4Desc: '"🔌 Kablo Tak" butonuna basın. Adım 1: Kaynak anahtara ve portuna tıklayın. Adım 2: Hedef anahtara ve portuna tıklayarak (veya yeni port ekleyerek) kabloyu bağlayın. Kabloları sökmek için port ekranındaki ✂️ butonunu kullanın.',
    tourStep5Title: '5. Kök Köprü Öncelik Düzenleyicisi (En Düşük BID 👑)',
    tourStep5Desc: 'Herhangi bir anahtara çift tıklayarak veya başlığındaki ayarlar (kaydırıcı) ikonuna basarak Köprü Önceliğini (0–61440, 4096 katları), MAC adresini ve anahtar adını değiştirin. Her bağlı adada en düşük Bridge ID\'ye sahip anahtar Kök Köprü olur.',
    tourStep6Title: '6. Yol Maliyeti & Bant Genişliği Düzenleyicisi + STP Zamanlayıcılar',
    tourStep6Desc: 'Herhangi bir kabloya veya COST rozetine çift tıklayarak Hat Düzenleyiciyi açın. Özel Yol Maliyeti girin veya Hız (100G–10M) değiştirin. Üst çubuktaki Zamanlayıcılar butonuyla Max Age, Hello ve Forward Delay değerlerini IEEE 802.1D uyumlu ayarlayın.',
    tourStep7Title: '7. BPDU Çerçeve Görüntüleyici & Syslog İzi',
    tourStep7Desc: 'Hat Düzenleyicisinde yeşil BPDU butonuna tıklayarak simüle edilmiş BPDU çerçevesini (Root Bridge ID, Path Cost, Gönderici, Port ID, Mesaj Yaşı, Zamanlayıcılar) görüntüleyin. Sağ paneldeki Syslog izini kategori filtreleriyle takip edin.',
    tourStep8Title: '8. Hat Kesintisi Simülasyonu & Alternatif Rota (Failover)',
    tourStep8Desc: 'Bir kabloya çift tıklayıp Durumunu "HAT KESİK (DOWN / Shutdown)" yaparak fiziksel kablo kopmasını simüle edin! Engellenmiş Alternatif Portların (AP) anında Kök/Designated Porta dönüşerek trafiği sürdürdüğünü izleyin.',

    manualIntroTitle: 'STP Kök Köprü & Yol Maliyeti (Path Cost) Nedir?',
    manualIntroBody: 'Spanning Tree Protocol (STP), katman 2 Ethernet ağlarında sonsuz veri döngülerini (Broadcast Storm) önlemek için çalışır. Her bağlı ağ adasında en düşük Bridge ID (BID = Priority + MAC) değerine sahip cihaz Kök Köprü (Root Bridge 👑) seçilir.',
    manualRootCardTitle: '👑 Root Bridge Seçimi',
    manualRootCardBody: 'En düşük Priority (Varsayılan 32768, 4096\'nın katları) kazanır; eşitlikte sayısal olarak en küçük 48-bit MAC adresi belirleyicidir.',
    manualCostCardTitle: '⚡ Path Cost & Hızlar',
    manualCostCardBody: 'Kısa 16-bit (10G=2, 1G=4, 100M=19, 10M=100) veya Uzun 32-bit (10G=2K, 1G=20K, 100M=200K, 10M=2M). Özel maliyet için kabloya çift tıklayın.',
    manualOpsTitle: 'Operatör İşlemleri ve Özellikler Rehberi',
    manualOp1Label: 'Kablo Bağlama:',
    manualOp1Desc: '🔌 Kablo Tak modunu açıp sırayla 2 switch portuna tıklayın.',
    manualOp2Label: 'Kablo Sökme:',
    manualOp2Desc: 'Port seçme ekranında kırmızı ✂️ Bağlantıyı Kaldır butonuna basın.',
    manualOp3Label: 'Switch Silme:',
    manualOp3Desc: 'Switch başlığındaki çöp kutusuna veya Switch Düzenleyiciye tıklayın.',
    manualOp4Label: 'Hat Maliyeti Değiştirme:',
    manualOp4Desc: 'Kabloya veya COST rozetine çift tıklayıp hız veya özel maliyet verin.',
    manualOp5Label: 'Hat Kesme Simülasyonu:',
    manualOp5Desc: 'Kabloya çift tıklayıp durumunu HAT KESİK (DOWN / Shutdown) yapın.',
  },
};

export const getTranslation = (lang: Language): Translations => {
  return translations[lang] || translations.en;
};
