import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAccessibility } from '../context/AccessibilityContext'
import { useLibrary } from '../context/LibraryContext'

const LANGUAGE_FILTERS = [
  { value: 'ALL', label: 'الكل', latin: false },
  { value: 'ar', label: 'العربية', latin: false },
  { value: 'fr', label: 'Français', latin: true },
  { value: 'en', label: 'English', latin: true },
]

const controlBase =
  'hc-control-btn inline-flex items-center justify-center gap-gutter-xs h-12 bg-surface-card hover:bg-primary-container text-on-surface border-2 border-outline-strong rounded-sm font-label text-label-md whitespace-nowrap transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary'

export default function Navbar() {
  const {
    books,
    filteredBooks,
    languageFilter,
    setLanguageFilter,
    searchQuery,
    setSearchQuery,
    viewMode,
    setViewMode,
    openScanModal,
    announcement,
    dismissAnnouncement,
    announce,
  } = useLibrary()
  const { increaseFont, decreaseFont, highContrast, toggleHighContrast, fontScale } =
    useAccessibility()
  const [isListening, setIsListening] = useState(false)
  const recognitionRef = useRef(null)

  function handleVoiceSearch() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      announce('البحث الصوتي غير مدعوم في هذا المتصفح. يمكنك الكتابة في حقل البحث.')
      return
    }
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop()
      setIsListening(false)
      announce('تم إيقاف البحث الصوتي.')
      return
    }
    const recognition = new SpeechRecognition()
    recognition.lang = 'ar-SA'
    recognition.interimResults = false
    recognition.maxAlternatives = 1
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript
      setSearchQuery(transcript)
      announce(`تم البحث صوتيًا عن: «${transcript}».`)
    }
    recognition.onerror = () => {
      setIsListening(false)
      announce('تعذّر بدء البحث الصوتي. تحقّق من إذن الميكروفون.')
    }
    recognition.onend = () => setIsListening(false)
    recognitionRef.current = recognition
    recognition.start()
    setIsListening(true)
    announce('البحث الصوتي قيد الاستماع. انطق عنوان الكتاب أو اسم المؤلف.')
  }

  return (
    <header className="hc-surface-panel bg-surface-card border-b-2 border-outline-strong sticky top-0 z-30">
      <div className="max-w-[1360px] mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-col lg:flex-row lg:flex-nowrap lg:items-center lg:justify-between gap-gutter-lg">
          <Link
            to="/"
            className="flex items-center gap-gutter-md shrink-0 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
            aria-label="مكتبة فوليو — العودة إلى لوحة المكتبة"
          >
            <div className="w-12 h-12 rounded-md bg-primary text-on-primary hc-primary-btn flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined" style={{ fontSize: '28px' }} aria-hidden="true">
                local_library
              </span>
            </div>
            <div>
              <h1 className="font-headline text-headline-lg text-on-surface hc-text-muted">
                مكتبة فوليو
              </h1>
              <p className="font-body text-body-md text-on-surface-muted hc-text-muted">
                مدير الكتب الإلكترونية متعددة اللغات
              </p>
            </div>
          </Link>

          <form
            role="search"
            className="hc-search-box flex-1 min-w-0 max-w-2xl flex items-center bg-surface-card border-2 border-outline-strong rounded-md p-1.5 gap-gutter-sm focus-within:outline focus-within:outline-4 focus-within:outline-offset-2 focus-within:outline-primary"
            onSubmit={(event) => event.preventDefault()}
          >
            <span
              className="material-symbols-outlined text-on-surface hc-text-muted ps-3 shrink-0"
              style={{ fontSize: '28px' }}
              aria-hidden="true"
            >
              search
            </span>
            <label htmlFor="library-search-input" className="sr-only">
              ابحث في مكتبتك المحلية بالعنوان أو المؤلف أو اللغة
            </label>
            <input
              id="library-search-input"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              aria-label="ابحث في المكتبة بالعنوان أو المؤلف أو الصيغة"
              placeholder="ابحث بالعنوان أو المؤلف أو الصيغة (EPUB، PDF)..."
              className="hc-search-input flex-1 min-w-0 min-h-[52px] bg-transparent border-0 text-on-surface placeholder:text-outline font-body text-body-lg focus:ring-0"
            />
            <button
              type="button"
              aria-label="البحث الصوتي"
              aria-pressed={isListening}
              onClick={handleVoiceSearch}
              className="hc-control-btn inline-flex items-center justify-center gap-gutter-xs min-w-[52px] min-h-[52px] px-4 bg-surface-container hover:bg-primary-container text-on-surface hover:text-on-primary-container rounded-sm border-2 border-outline-strong transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '26px' }} aria-hidden="true">
                {isListening ? 'mic' : 'mic_none'}
              </span>
              <span className="font-label text-label-md hidden sm:inline">صوت</span>
            </button>
          </form>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={openScanModal}
              className="hc-primary-btn inline-flex items-center justify-center gap-gutter-sm h-12 px-gutter-lg bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                create_new_folder
              </span>
              <span>+ فحص المجلدات</span>
            </button>
            <Link to="/settings" className={`${controlBase} px-4`}>
              <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                settings
              </span>
              الإعدادات
            </Link>
          </div>
        </div>

        <div className="flex flex-col gap-gutter-sm lg:flex-row lg:flex-nowrap lg:items-center lg:justify-between lg:gap-gutter-xs xl:gap-gutter-md pt-gutter-md border-t border-surface-container-high">
          <nav
            aria-label="تصفية الكتب حسب اللغة"
            className="flex flex-wrap lg:flex-nowrap items-center gap-gutter-xs xl:gap-gutter-sm"
          >
            {LANGUAGE_FILTERS.map((filter) => {
              const isActive = languageFilter === filter.value
              return (
                <button
                  key={filter.value}
                  type="button"
                  data-lang-filter={filter.value}
                  aria-pressed={isActive}
                  onClick={() => {
                    setLanguageFilter(filter.value)
                    announce(`تم تصفية المكتبة حسب: ${filter.label}.`)
                  }}
                  className={`hc-control-btn ${filter.latin ? 'lang-latin' : 'lang-ar'} inline-flex items-center justify-center h-12 px-3 xl:px-4 shrink-0 whitespace-nowrap border-2 border-outline-strong rounded-full font-label text-label-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    isActive
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-card hover:bg-primary-container text-on-surface'
                  }`}
                >
                  {filter.label}
                </button>
              )
            })}
          </nav>

          <p className="font-label text-label-md text-on-surface hc-text-muted whitespace-nowrap text-center">
            عرض <span className="tabular-nums">{filteredBooks.length}</span> من{' '}
            <span className="tabular-nums">{books.length}</span>
          </p>

          <div className="flex flex-wrap lg:flex-nowrap items-center gap-gutter-xs xl:gap-gutter-sm">
            <div
              className="flex items-center gap-gutter-xs shrink-0"
              role="group"
              aria-label="التحكم في حجم النص"
            >
              <button
                type="button"
                aria-label="تصغير حجم الخط"
                onClick={decreaseFont}
                disabled={fontScale <= 100}
                className={`${controlBase} min-w-[48px] px-2.5 xl:px-3 font-title text-title-md disabled:opacity-50`}
              >
                A-
              </button>
              <button
                type="button"
                aria-label="تكبير حجم الخط"
                onClick={increaseFont}
                disabled={fontScale >= 150}
                className={`${controlBase} min-w-[48px] px-2.5 xl:px-3 font-title text-title-md disabled:opacity-50`}
              >
                A+
              </button>
            </div>

            <button
              type="button"
              aria-pressed={highContrast}
              onClick={() => {
                toggleHighContrast()
                announce(
                  highContrast ? 'تمت استعادة وضع الورق الدافئ.' : 'تم تفعيل وضع التباين العالي.',
                )
              }}
              className={`${controlBase} px-3 xl:px-4 shrink-0`}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                contrast
              </span>
              تباين عالٍ
            </button>

            <div
              className="flex items-center gap-gutter-xs shrink-0"
              role="group"
              aria-label="طريقة عرض المكتبة"
            >
              <Link to="/shelves" className={`${controlBase} px-3 xl:px-4 shrink-0`}>
                <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                  shelves
                </span>
                الأرفف
              </Link>
              <button
                type="button"
                aria-pressed={viewMode === 'grid'}
                aria-label="عرض الشبكة"
                onClick={() => setViewMode('grid')}
                className={`hc-control-btn inline-flex items-center justify-center gap-gutter-xs h-12 px-3 xl:px-4 whitespace-nowrap border-2 border-outline-strong rounded-sm font-label text-label-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  viewMode === 'grid'
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-card hover:bg-primary-container text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                  grid_view
                </span>
                شبكة
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                aria-label="عرض القائمة"
                onClick={() => setViewMode('list')}
                className={`hc-control-btn inline-flex items-center justify-center gap-gutter-xs h-12 px-3 xl:px-4 whitespace-nowrap border-2 border-outline-strong rounded-sm font-label text-label-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  viewMode === 'list'
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-card hover:bg-primary-container text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                  view_list
                </span>
                قائمة
              </button>
            </div>
          </div>
        </div>
      </div>

      {announcement ? (
        <div className="max-w-[1360px] mx-auto px-page-margin pb-gutter-md">
          <div
            role="status"
            aria-live="polite"
            className="hc-card bg-primary-container text-on-primary-container border-2 border-primary rounded-md px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md"
          >
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                info
              </span>
              <p className="font-body text-body-lg">{announcement}</p>
            </div>
            <button
              type="button"
              aria-label="إغلاق رسالة الحالة"
              onClick={dismissAnnouncement}
              className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-sm hover:bg-surface-card focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>
      ) : null}
    </header>
  )
}
