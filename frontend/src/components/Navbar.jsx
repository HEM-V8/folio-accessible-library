import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AccessibilityPopover from './AccessibilityPopover'
import AppIcon from './AppIcon'
import { useLibrary } from '../context/LibraryContext'

const pillButton =
  'inline-flex items-center justify-center gap-1.5 min-h-[48px] px-3.5 rounded-full font-label text-label-md shrink-0 transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary'

export default function Navbar() {
  const {
    searchQuery,
    setSearchQuery,
    openScanModal,
    announcement,
    announce,
    filteredBooks,
    isSelectionMode,
    toggleSelectionMode,
    allFilteredSelected,
    toggleSelectAllFiltered,
    selectedCount,
  } = useLibrary()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [isListening, setIsListening] = useState(false)
  const recognitionRef = useRef(null)

  const isShelves = pathname === '/shelves'
  const isLibraryRoute = pathname === '/' || pathname === '/shelves'
  const showSelectionToolbar =
    isLibraryRoute && (filteredBooks.length > 0 || isSelectionMode)

  function handleVoiceSearch() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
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

  function handleToggleSelectionMode() {
    const entering = !isSelectionMode
    toggleSelectionMode()
    announce(
      entering
        ? 'تم تفعيل وضع تحديد الكتب. اختر الكتب التي تريد تحديدها.'
        : 'تم إنهاء وضع تحديد الكتب وإلغاء التحديد.',
    )
  }

  function handleToggleSelectAll() {
    const selectingAll = !allFilteredSelected
    toggleSelectAllFiltered()
    announce(
      selectingAll
        ? `تم تحديد جميع الكتب المعروضة (${filteredBooks.length}).`
        : 'تم إلغاء تحديد جميع الكتب المعروضة.',
    )
  }

  return (
    <header className="arch-header sticky top-0 z-30 flex items-center">
      <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-page-margin py-1.5 flex items-center justify-between gap-2 sm:gap-gutter-md">
        <Link
          to="/"
          aria-label="مكتبة فوليو — العودة إلى لوحة المكتبة"
          className="flex items-center gap-gutter-sm shrink-0 min-h-[48px] rounded-md focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="w-9 h-9 rounded-md arch-teal-btn flex items-center justify-center shrink-0">
            <AppIcon name="local_library" size={20} />
          </span>
          <h1 className="hidden md:block font-headline text-title-lg arch-ink lang-ar whitespace-nowrap">
            مكتبة فوليو
          </h1>
        </Link>

        <form
          role="search"
          onSubmit={(event) => event.preventDefault()}
          className="capsule-search flex-1 min-w-0 max-w-md min-h-[48px] flex items-center rounded-full px-3 gap-1.5 focus-within:outline focus-within:outline-4 focus-within:outline-offset-2 focus-within:outline-primary"
        >
          <AppIcon name="search" size={20} className="arch-ink-muted shrink-0" />
          <label htmlFor="library-search-input" className="sr-only">
            ابحث في مكتبة فوليو
          </label>
          <input
            id="library-search-input"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="ابحث عن كتاب أو مؤلف..."
            className="flex-1 min-w-0 min-h-[44px] bg-transparent border-0 arch-ink placeholder:text-outline font-body text-body-md focus:ring-0 focus:outline-none"
          />
          <button
            type="button"
            aria-label={isListening ? 'إيقاف البحث الصوتي' : 'البحث الصوتي'}
            aria-pressed={isListening}
            onClick={handleVoiceSearch}
            className={`inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-full transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary ${
              isListening
                ? 'bg-primary-container text-primary'
                : 'arch-ink-muted hover:text-primary hover:bg-surface-container'
            }`}
          >
            <AppIcon name={isListening ? 'graphic_eq' : 'mic'} size={20} />
          </button>
        </form>

        <div className="flex items-center gap-1.5 sm:gap-gutter-sm shrink-0">
          <div
            role="group"
            aria-label="طريقة العرض"
            className="arch-view-toggle inline-flex items-center rounded-full gap-0.5 p-0.5"
          >
            <button
              type="button"
              aria-label="عرض الأرفف"
              aria-pressed={isShelves}
              onClick={() => navigate('/shelves')}
              className={`${pillButton} ${
                isShelves ? 'arch-view-toggle-active' : 'arch-view-toggle-inactive'
              }`}
            >
              <AppIcon name="shelves" size={18} />
              <span className="hidden lg:inline">الأرفف</span>
            </button>
            <button
              type="button"
              aria-label="عرض الشبكة"
              aria-pressed={!isShelves}
              onClick={() => navigate('/')}
              className={`${pillButton} ${
                !isShelves ? 'arch-view-toggle-active' : 'arch-view-toggle-inactive'
              }`}
            >
              <AppIcon name="grid_view" size={18} />
              <span className="hidden lg:inline">شبكة</span>
            </button>
          </div>

          <button
            type="button"
            aria-label="إضافة كتب"
            onClick={openScanModal}
            className={`${pillButton} arch-teal-btn focus-visible:outline-offset-2 focus-visible:outline-outline-strong`}
          >
            <AppIcon name="add" size={18} />
            <span className="hidden sm:inline">إضافة كتب</span>
          </button>

          <AccessibilityPopover onAnnounce={announce} />
        </div>
      </div>

      {showSelectionToolbar ? (
        <div
          role="region"
          aria-label="شريط تحديد الكتب"
          className="w-full border-t border-surface-container-high"
        >
          <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-page-margin py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={isSelectionMode}
                aria-label={
                  isSelectionMode
                    ? 'إنهاء وضع تحديد الكتب'
                    : 'تفعيل وضع تحديد الكتب'
                }
                onClick={handleToggleSelectionMode}
                className={`${pillButton} ${
                  isSelectionMode
                    ? 'arch-teal-btn focus-visible:outline-offset-2 focus-visible:outline-outline-strong'
                    : 'arch-outline-btn'
                }`}
              >
                <AppIcon
                  name={isSelectionMode ? 'close' : 'check_circle'}
                  size={18}
                />
                <span>{isSelectionMode ? 'إنهاء التحديد' : 'تحديد كتب'}</span>
              </button>

              {isSelectionMode && filteredBooks.length > 0 ? (
                <button
                  type="button"
                  aria-label={
                    allFilteredSelected
                      ? 'إلغاء تحديد جميع الكتب المعروضة'
                      : 'تحديد جميع الكتب المعروضة'
                  }
                  onClick={handleToggleSelectAll}
                  className={`${pillButton} ${
                    allFilteredSelected
                      ? 'arch-teal-btn focus-visible:outline-offset-2 focus-visible:outline-outline-strong'
                      : 'arch-outline-btn'
                  }`}
                >
                  <AppIcon
                    name={allFilteredSelected ? 'close' : 'check_circle'}
                    size={18}
                  />
                  <span>
                    {allFilteredSelected
                      ? 'إلغاء تحديد الكل'
                      : 'تحديد الكل'}
                  </span>
                </button>
              ) : null}
            </div>

            <p className="hidden md:block font-body text-body-md arch-ink-muted">
              {isSelectionMode
                ? selectedCount > 0
                  ? `عدد الكتب المحددة: ${selectedCount}`
                  : 'اختر كتبًا لتظهر إجراءات النقل والإزالة في الأسفل.'
                : 'فعّل وضع التحديد لاختيار عدة كتب ونقلها أو إزالتها دفعة واحدة.'}
            </p>
          </div>
        </div>
      ) : null}

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </header>
  )
}
