import type { Branch, ItemType, TrackerDatabase } from '../types'
import { uid } from '../utils/metrics'

export function buildTemplateBranches(type: ItemType, mode: 'template' | 'empty'): Branch[] {
  if (mode === 'empty') return []

  if (type === 'makale') {
    return [
      {
        id: uid('br'),
        title: 'Literatür & Araştırma Sorusu',
        description: 'İlgili çalışmalar, araştırma boşluğu ve hipotezin netleştirilmesi.',
        owner: 'Ortak',
        tasks: [
          { id: uid('tk'), title: 'Temel anahtar kelimelerle son 5 yılın taraması', done: false, owner: 'Sen', priority: 'yuksek', subTasks: [] },
          { id: uid('tk'), title: '15–20 çekirdek makalenin karşılaştırma tablosu', done: false, owner: 'Sen', priority: 'normal', subTasks: [] },
          { id: uid('tk'), title: 'Araştırma boşluğu (research gap) onayı', done: false, owner: 'Hoca', priority: 'kritik', subTasks: [] },
          { id: uid('tk'), title: 'Hedef dergi / konferans seçimi', done: false, owner: 'Ortak', priority: 'normal', subTasks: [] },
        ],
      },
      {
        id: uid('br'),
        title: 'Veri & Yöntem Tasarımı',
        description: 'Veri seti hazırlığı, etik izinler ve önerilen yöntemin kurgulanması.',
        owner: 'Sen',
        tasks: [
          { id: uid('tk'), title: 'Veri seti seçimi / toplama protokolü', done: false, owner: 'Ortak', priority: 'kritik', subTasks: [] },
          { id: uid('tk'), title: 'Ön işleme ve temizleme pipeline', done: false, owner: 'Sen', priority: 'normal', subTasks: [] },
          { id: uid('tk'), title: 'Yöntem mimarisi ve baseline belirleme', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [] },
          { id: uid('tk'), title: 'Değerlendirme metriklerinin netleştirilmesi', done: false, owner: 'Hoca', priority: 'normal', subTasks: [] },
        ],
      },
      {
        id: uid('br'),
        title: 'Deneyler & Bulgular',
        description: 'Çalıştırmalar, ablation testleri, tablolar ve grafiklerin üretilmesi.',
        owner: 'Sen',
        tasks: [
          { id: uid('tk'), title: 'Baseline deney sonuçlarının alınması', done: false, owner: 'Sen', priority: 'yuksek', subTasks: [] },
          { id: uid('tk'), title: 'Önerilen yöntemin çalıştırılması', done: false, owner: 'Sen', priority: 'kritik', subTasks: [] },
          { id: uid('tk'), title: 'Ablation ve istatistiksel anlamlılık testleri', done: false, owner: 'Sen', priority: 'normal', subTasks: [] },
          { id: uid('tk'), title: 'Yüksek çözünürlüklü şekil ve tablolar', done: false, owner: 'Sen', priority: 'normal', subTasks: [] },
        ],
      },
      {
        id: uid('br'),
        title: 'Yazım & Taslak',
        description: 'LaTeX / Overleaf üzerinde bölümlerin yazımı ve iç revizyon.',
        owner: 'Ortak',
        tasks: [
          { id: uid('tk'), title: 'Giriş (Introduction) ve katkı maddeleri', done: false, owner: 'Sen', priority: 'yuksek', subTasks: [] },
          { id: uid('tk'), title: 'Yöntem ve Bulgular bölümlerinin yazımı', done: false, owner: 'Sen', priority: 'yuksek', subTasks: [] },
          { id: uid('tk'), title: 'Tartışma, Sınırlılıklar ve Sonuç', done: false, owner: 'Ortak', priority: 'normal', subTasks: [] },
          { id: uid('tk'), title: 'Hoca okuması ve taslak revizyonu', done: false, owner: 'Hoca', priority: 'kritik', subTasks: [] },
          { id: uid('tk'), title: 'Özet (Abstract), başlık ve referans kontrolü', done: false, owner: 'Ortak', priority: 'normal', subTasks: [] },
        ],
      },
      {
        id: uid('br'),
        title: 'Gönderim & Hakem Süreci',
        description: 'Dergi şablonu, cover letter ve hakem revizyonları.',
        owner: 'Hoca',
        tasks: [
          { id: uid('tk'), title: 'Cover letter hazırlanması', done: false, owner: 'Ortak', priority: 'normal', subTasks: [] },
          { id: uid('tk'), title: 'Benzerlik (iThenticate) kontrolü', done: false, owner: 'Hoca', priority: 'yuksek', subTasks: [] },
          { id: uid('tk'), title: 'Sisteme yükleme ve submission', done: false, owner: 'Ortak', priority: 'kritik', subTasks: [] },
          { id: uid('tk'), title: 'Hakem yanıt mektubu ve final revizyon', done: false, owner: 'Ortak', priority: 'normal', subTasks: [] },
        ],
      },
    ]
  }

  // Proje template
  return [
    {
      id: uid('br'),
      title: 'Kapsam & Planlama',
      description: 'Hedeflerin, iş paketlerinin ve başarı kriterlerinin belirlenmesi.',
      owner: 'Ortak',
      tasks: [
        { id: uid('tk'), title: 'Proje problem tanımı ve kapsam belgesi', done: false, owner: 'Ortak', priority: 'kritik', subTasks: [] },
        { id: uid('tk'), title: 'İş paketleri (İP) ve takvim planı', done: false, owner: 'Sen', priority: 'yuksek', subTasks: [] },
        { id: uid('tk'), title: 'Kaynak / donanım / bütçe listesi', done: false, owner: 'Hoca', priority: 'normal', subTasks: [] },
      ],
    },
    {
      id: uid('br'),
      title: 'Araştırma & Mimari',
      description: 'Teknik fizibilite, sistem diyagramı ve teknoloji seçimi.',
      owner: 'Sen',
      tasks: [
        { id: uid('tk'), title: 'Benzer proje ve araçların incelenmesi', done: false, owner: 'Sen', priority: 'normal', subTasks: [] },
        { id: uid('tk'), title: 'Sistem mimarisi ve veri akışı çizimi', done: false, owner: 'Sen', priority: 'yuksek', subTasks: [] },
        { id: uid('tk'), title: 'Hoca mimari değerlendirmesi ve onay', done: false, owner: 'Hoca', priority: 'kritik', subTasks: [] },
      ],
    },
    {
      id: uid('br'),
      title: 'Geliştirme & Uygulama',
      description: 'Çekirdek modüller, entegrasyon ve prototip üretimi.',
      owner: 'Sen',
      tasks: [
        { id: uid('tk'), title: 'Çalışma ortamı ve Git reposu kurulumu', done: false, owner: 'Sen', priority: 'normal', subTasks: [] },
        { id: uid('tk'), title: 'Temel modüllerin geliştirilmesi (MVP)', done: false, owner: 'Sen', priority: 'kritik', subTasks: [] },
        { id: uid('tk'), title: 'Ara yüz / API entegrasyonu', done: false, owner: 'Sen', priority: 'yuksek', subTasks: [] },
        { id: uid('tk'), title: 'Ara demo ve geri bildirim toplantısı', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [] },
      ],
    },
    {
      id: uid('br'),
      title: 'Test & Doğrulama',
      description: 'Performans ölçümleri, hata giderme ve kullanıcı testleri.',
      owner: 'Sen',
      tasks: [
        { id: uid('tk'), title: 'Fonksiyonel test senaryoları', done: false, owner: 'Sen', priority: 'normal', subTasks: [] },
        { id: uid('tk'), title: 'Performans / doğruluk metriklerinin ölçümü', done: false, owner: 'Sen', priority: 'yuksek', subTasks: [] },
        { id: uid('tk'), title: 'Kritik hata ve iyileştirme turu', done: false, owner: 'Sen', priority: 'normal', subTasks: [] },
      ],
    },
    {
      id: uid('br'),
      title: 'Raporlama & Teslim',
      description: 'Sonuç raporu, sunum ve arşivleme.',
      owner: 'Ortak',
      tasks: [
        { id: uid('tk'), title: 'Teknik rapor / dokümantasyon yazımı', done: false, owner: 'Sen', priority: 'yuksek', subTasks: [] },
        { id: uid('tk'), title: 'Hoca son kontrol ve düzeltmeler', done: false, owner: 'Hoca', priority: 'kritik', subTasks: [] },
        { id: uid('tk'), title: 'Sunum slaytları ve demo videosu', done: false, owner: 'Ortak', priority: 'normal', subTasks: [] },
      ],
    },
  ]
}

export const INITIAL_SEED_DATA: TrackerDatabase = {
  version: 2,
  updatedAt: new Date().toISOString(),
  updatedBy: '',
  items: [],
  activity: [],
}
