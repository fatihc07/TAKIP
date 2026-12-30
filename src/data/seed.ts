import type { Branch, ItemType, TrackerDatabase } from '../types'
import { uid } from '../utils/metrics'

export function buildTemplateBranches(type: ItemType, mode: 'template' | 'empty'): Branch[] {
  if (mode === 'empty') return []

  if (type === 'makale') {
    return [
      {
        id: uid('br'),
        title: 'Literatür ve Araştırma Sorusu',
        description: 'İlgili çalışmaların taranması, araştırma boşluğu ve hedef belirleme.',
        owner: 'Ortak',
        tasks: [
          { id: uid('tk'), title: 'Anahtar kelimelerle son 5 yılın taraması', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [], attachments: [] },
          { id: uid('tk'), title: 'Çekirdek makalelerin karşılaştırma tablosu', done: false, owner: 'Ortak', priority: 'normal', subTasks: [], attachments: [] },
          { id: uid('tk'), title: 'Araştırma boşluğu (research gap) ve hipotez onayı', done: false, owner: 'Ortak', priority: 'kritik', subTasks: [], attachments: [] },
          { id: uid('tk'), title: 'Hedef dergi / konferans seçimi', done: false, owner: 'Ortak', priority: 'normal', subTasks: [], attachments: [] },
        ],
      },
      {
        id: uid('br'),
        title: 'Materyal Metot',
        description: 'Veri seti, yöntem tasarımı, protokoller ve değerlendirme metrikleri.',
        owner: 'Ortak',
        tasks: [
          { id: uid('tk'), title: 'Veri seti seçimi / toplama protokolü', done: false, owner: 'Ortak', priority: 'kritik', subTasks: [], attachments: [] },
          { id: uid('tk'), title: 'Ön işleme ve yöntem tasarımı', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [], attachments: [] },
          { id: uid('tk'), title: 'Değerlendirme metriklerinin belirlenmesi', done: false, owner: 'Ortak', priority: 'normal', subTasks: [], attachments: [] },
          { id: uid('tk'), title: 'Materyal Metot bölümünün Word taslağı', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [], attachments: [] },
        ],
      },
      {
        id: uid('br'),
        title: 'Deneyler ve Tartışma',
        description: 'Deney sonuçları, ablation testleri, şekil/tablolar ve tartışma yazımı.',
        owner: 'Ortak',
        tasks: [
          { id: uid('tk'), title: 'Baseline ve önerilen yöntem deneyleri', done: false, owner: 'Ortak', priority: 'kritik', subTasks: [], attachments: [] },
          { id: uid('tk'), title: 'Ablation, istatistiksel testler ve tablo/şekiller', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [], attachments: [] },
          { id: uid('tk'), title: 'Bulgular ve Tartışma bölümünün yazılması', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [], attachments: [] },
        ],
      },
      {
        id: uid('br'),
        title: 'Sonuç',
        description: 'Sonuç bölümü, özet, kaynakça ve taslak bütünlük kontrolü.',
        owner: 'Ortak',
        tasks: [
          { id: uid('tk'), title: 'Sonuç ve sınırlılıklar bölümünün yazımı', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [], attachments: [] },
          { id: uid('tk'), title: 'Özet (Abstract), başlık ve kaynakça kontrolü', done: false, owner: 'Ortak', priority: 'normal', subTasks: [], attachments: [] },
          { id: uid('tk'), title: 'Son taslak okuması ve düzeltmeler', done: false, owner: 'Ortak', priority: 'kritik', subTasks: [], attachments: [] },
        ],
      },
      {
        id: uid('br'),
        title: 'Gönderim ve Hakem Süreci',
        description: 'Dergi şablonu, benzerlik kontrolü ve gönderim hazırlığı.',
        owner: 'Ortak',
        tasks: [
          { id: uid('tk'), title: 'Dergi formatına uygun düzenleme', done: false, owner: 'Ortak', priority: 'normal', subTasks: [], attachments: [] },
          { id: uid('tk'), title: 'Cover letter hazırlanması', done: false, owner: 'Ortak', priority: 'normal', subTasks: [], attachments: [] },
          { id: uid('tk'), title: 'Benzerlik (iThenticate) kontrolü', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [], attachments: [] },
          { id: uid('tk'), title: 'Son kontrol ve sisteme yükleme onayı', done: false, owner: 'Ortak', priority: 'kritik', subTasks: [], attachments: [] },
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
          { id: uid('tk'), title: 'İş paketleri (İP) ve takvim planı', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [] },
          { id: uid('tk'), title: 'Kaynak / donanım / bütçe listesi', done: false, owner: 'Ortak', priority: 'normal', subTasks: [] },
        ],
      },
      {
        id: uid('br'),
        title: 'Araştırma & Mimari',
        description: 'Teknik fizibilite, sistem diyagramı ve teknoloji seçimi.',
        owner: 'Ortak',
        tasks: [
          { id: uid('tk'), title: 'Benzer proje ve araçların incelenmesi', done: false, owner: 'Ortak', priority: 'normal', subTasks: [] },
          { id: uid('tk'), title: 'Sistem mimarisi ve veri akışı çizimi', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [] },
          { id: uid('tk'), title: 'Mimari değerlendirme ve onay', done: false, owner: 'Ortak', priority: 'kritik', subTasks: [] },
        ],
      },
      {
        id: uid('br'),
        title: 'Geliştirme & Uygulama',
        description: 'Çekirdek modüller, entegrasyon ve prototip üretimi.',
        owner: 'Ortak',
        tasks: [
          { id: uid('tk'), title: 'Çalışma ortamı ve Git reposu kurulumu', done: false, owner: 'Ortak', priority: 'normal', subTasks: [] },
          { id: uid('tk'), title: 'Temel modüllerin geliştirilmesi (MVP)', done: false, owner: 'Ortak', priority: 'kritik', subTasks: [] },
          { id: uid('tk'), title: 'Ara yüz / API entegrasyonu', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [] },
          { id: uid('tk'), title: 'Ara demo ve geri bildirim toplantısı', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [] },
        ],
      },
      {
        id: uid('br'),
        title: 'Test & Doğrulama',
        description: 'Performans ölçümleri, hata giderme ve kullanıcı testleri.',
        owner: 'Ortak',
        tasks: [
          { id: uid('tk'), title: 'Fonksiyonel test senaryoları', done: false, owner: 'Ortak', priority: 'normal', subTasks: [] },
          { id: uid('tk'), title: 'Performans / doğruluk metriklerinin ölçümü', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [] },
          { id: uid('tk'), title: 'Kritik hata ve iyileştirme turu', done: false, owner: 'Ortak', priority: 'normal', subTasks: [] },
        ],
      },
      {
        id: uid('br'),
        title: 'Raporlama & Teslim',
        description: 'Sonuç raporu, sunum ve arşivleme.',
        owner: 'Ortak',
        tasks: [
          { id: uid('tk'), title: 'Teknik rapor / dokümantasyon yazımı', done: false, owner: 'Ortak', priority: 'yuksek', subTasks: [] },
          { id: uid('tk'), title: 'Son kontrol ve düzeltmeler', done: false, owner: 'Ortak', priority: 'kritik', subTasks: [] },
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
