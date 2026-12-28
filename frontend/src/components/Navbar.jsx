import { useRef, useState } from 'react'
import AccessibilityPopover from './AccessibilityPopover'
import AppIcon from './AppIcon'
import FilterSortPopover from './FilterSortPopover'
import { useLibrary } from '../context/LibraryContext'

const pillButton =
  'inline-flex items-center justify-center gap-2 min-h-[48px] min-w-[48px] px-4 rounded-full font-label text-label-md shrink-0 transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary'

const iconButton =
  'inline-flex items-center justify-center w-12 h-12 min-w-[48px] min-h-[48px] rounded-full shrink-0 transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary'

const VOICE_LOCALE_BY_LANG = {
  ar: 'ar-SA',
  fr: 'fr-FR',
  en: 'en-US',
}

const VOICE_ERROR_MESSAGES = {
  'audio-capture': 'لم يُعثر على ميكروفون متاح. وصّل ميكروفونًا أو اكتب في حقل البحث.',
  'language-not-supported': 'لغة البحث الصوتي غير مدعومة على هذا الجهاز. يمكنك الكتابة في حقل البحث.',
  network: 'تعذّر الاتصال بخدمة التعرّف على الكلام، وقد يكون الجهاز دون اتصال. يمكنك الكتابة في حقل البحث.',
  'no-speech': 'لم يُسمع أي كلام. أعد المحاولة وتحدّث بوضوح، أو اكتب في حقل البحث.',
  'not-allowed': 'إذن الميكروفون مرفوض. اسمح للميكروفون من إعدادات النظام أو المتصفح ثم أعد المحاولة، أو اكتب في حقل البحث.',
  'service-not-allowed': 'خدمة التعرّف على الكلام غير مسموح بها على هذا الجهاز. يمكنك الكتابة في حقل البحث.',
}

const VOICE_SEARCH_FALLBACK_ERROR =
  'تعذّر بدء البحث الصوتي على هذا الجهاز أو دون اتصال بالإنترنت. تحقّق من إذن الميكروفون أو اكتب في حقل البحث.'

const VOICE_UNSUPPORTED_MESSAGE =
  'البحث الصوتي غير متاح في هذا المتصفح أو دون اتصال بالإنترنت. يمكنك كتابة بحثك في حقل البحث.'

function resolveVoiceLocale() {
  const primaryLanguage = (document.documentElement.lang || 'ar')
    .split('-')[0]
    .toLowerCase()
  return VOICE_LOCALE_BY_LANG[primaryLanguage] || 'ar-SA'
}

export default function Navbar({ isSidebarOpen = true, onToggleSidebar }) {
  const {
    searchQuery,
    setSearchQuery,
    announcement,
    announce,
    filteredBooks,
    isSelectionMode,
    toggleSelectionMode,
    allFilteredSelected,
    toggleSelectAllFiltered,
    selectedCount,
    selectedBooks,
    openMoveModal,
    openRemoveConfirm,
    exitSelectionMode,
  } = useLibrary()
  const [isListening, setIsListening] = useState(false)
  const [voiceStatus, setVoiceStatus] = useState(null)
  const searchInputRef = useRef(null)
  const recognitionRef = useRef(null)

  function showVoiceStatus(tone, message) {
    setVoiceStatus({ tone, message })
    announce(message)
  }

  function handleVoiceSearch() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      showVoiceStatus('error', VOICE_UNSUPPORTED_MESSAGE)
      return
    }
    if (recognitionRef.current) {
      const activeRecognition = recognitionRef.current
      recognitionRef.current = null
      setIsListening(false)
      setVoiceStatus(null)
      try {
        activeRecognition.stop()
      } catch {
        activeRecognition.abort?.()
      }
      announce('تم إيقاف البحث الصوتي.')
      return
    }
    const recognition = new SpeechRecognition()
    recognition.lang = resolveVoiceLocale()
    recognition.interimResults = false
    recognition.maxAlternatives = 1
    recognition.onstart = () => {
      if (recognitionRef.current !== recognition) return
      setIsListening(true)
      showVoiceStatus('listening', 'جارٍ الاستماع... انطق عنوان الكتاب أو اسم المؤلف.')
    }
    recognition.onresult = (event) => {
      if (recognitionRef.current !== recognition) return
      const transcript = event.results?.[0]?.[0]?.transcript?.trim()
      if (!transcript) {
        showVoiceStatus('error', 'لم يُسمع أي كلام. أعد المحاولة أو اكتب في حقل البحث.')
        return
      }
      setSearchQuery(transcript)
      setVoiceStatus(null)
      announce(`تم البحث صوتيًا عن: «${transcript}».`)
    }
    recognition.onerror = (event) => {
      if (recognitionRef.current !== recognition || event.error === 'aborted') return
      recognitionRef.current = null
      setIsListening(false)
      showVoiceStatus('error', VOICE_ERROR_MESSAGES[event.error] || VOICE_SEARCH_FALLBACK_ERROR)
    }
    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return
      recognitionRef.current = null
      setIsListening(false)
      setVoiceStatus((current) =>
        current?.tone === 'listening' ? null : current,
      )
    }
    recognitionRef.current = recognition
    setIsListening(true)
    showVoiceStatus('listening', 'جارٍ بدء البحث الصوتي...')
    try {
      recognition.start()
    } catch {
      recognitionRef.current = null
      setIsListening(false)
      showVoiceStatus('error', VOICE_SEARCH_FALLBACK_ERROR)
    }
  }

  function handleClearSearch() {
    setSearchQuery('')
    searchInputRef.current?.focus()
    announce('تم مسح البحث وعرض جميع الكتب.')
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

  function handleMoveSelected() {
    if (selectedCount === 0) {
      announce('اختر كتابًا واحدًا على الأقل أولًا.')
      return
    }
    openMoveModal(selectedBooks)
  }

  function handleRemoveSelected() {
    if (selectedCount === 0) {
      announce('اختر كتابًا واحدًا على الأقل أولًا.')
      return
    }
    openRemoveConfirm(selectedBooks)
  }

  function handleCancelSelection() {
    exitSelectionMode()
    announce('تم إنهاء وضع تحديد الكتب وإلغاء التحديد.')
  }

  return (
    <header className="tz-header sticky top-0 z-20 flex items-center px-8">
      {!isSelectionMode ? (
        <div
          id="tz-header-default"
          className="w-full flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {!isSidebarOpen ? (
              <button
                id="tz-sidebar-toggle"
                type="button"
                aria-controls="tz-sidebar"
                aria-expanded={false}
                aria-label="إظهار القائمة الجانبية"
                onClick={onToggleSidebar}
                className="tz-outline-btn inline-flex items-center justify-center min-w-[48px] min-h-[48px] w-12 h-12 rounded-xl shrink-0 transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
              >
                <AppIcon name="dock_to_right" size={20} />
              </button>
            ) : null}

            <form
              role="search"
              onSubmit={(event) => event.preventDefault()}
              className="relative flex-1 max-w-xl flex items-center bg-surface-card border border-surface-container-high hover:border-primary/40 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 rounded-full ps-4 pe-1 min-h-[52px] gap-2.5 shadow-sm transition-all"
            >
              <AppIcon name="search" size={20} className="tz-muted shrink-0" />
              <label htmlFor="library-search-input" className="sr-only">
                ابحث عن كتاب أو مؤلف
              </label>
              <input
                id="library-search-input"
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="ابحث عن كتاب أو مؤلف..."
                className="flex-1 h-full min-w-0 bg-transparent border-0 focus:ring-0 font-body text-body-md tz-ink placeholder:text-on-surface-muted p-0 focus:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label="مسح البحث"
                  onClick={handleClearSearch}
                  className={`${iconButton} tz-muted hover:bg-surface-container hover:text-primary`}
                >
                  <AppIcon name="close" size={20} />
                </button>
              ) : null}
              <span
                className="w-px h-5 bg-surface-container-high shrink-0"
                aria-hidden="true"
              />
              <button
                type="button"
                aria-label={isListening ? 'إيقاف البحث الصوتي' : 'البحث الصوتي'}
                aria-pressed={isListening}
                onClick={handleVoiceSearch}
                className={`${iconButton} ${
                  isListening
                    ? 'bg-primary-container text-primary ring-2 ring-primary/40'
                    : 'tz-muted hover:text-primary hover:bg-surface-container'
                }`}
              >
                <AppIcon name={isListening ? 'graphic_eq' : 'mic'} size={20} />
              </button>
              {voiceStatus ? (
                <div
                  id="tz-voice-status"
                  className={`absolute start-0 top-[calc(100%+8px)] z-30 w-80 max-w-[calc(100vw-4rem)] min-h-[48px] rounded-xl border p-2 ps-3 pe-2 flex items-center gap-2.5 shadow-lg ${
                    voiceStatus.tone === 'error'
                      ? 'border-[var(--tz-danger-border)] bg-[var(--tz-danger-soft)] tz-danger-text'
                      : 'border-primary/30 bg-primary-container text-primary'
                  }`}
                >
                  <AppIcon
                    name={voiceStatus.tone === 'error' ? 'warning' : 'graphic_eq'}
                    size={20}
                    className={`shrink-0 ${
                      voiceStatus.tone === 'listening' ? 'motion-safe:animate-pulse' : ''
                    }`}
                  />
                  <p className="min-w-0 flex-1 font-body text-body-md">
                    {voiceStatus.message}
                  </p>
                  <button
                    type="button"
                    aria-label="إغلاق إشعار البحث الصوتي"
                    onClick={() => setVoiceStatus(null)}
                    className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] shrink-0 rounded-xl transition-colors hover:bg-black/5 focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
                  >
                    <AppIcon name="close" size={18} />
                  </button>
                </div>
              ) : null}
            </form>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <FilterSortPopover triggerClassName={`${pillButton} tz-outline-btn`} />

            <button
              id="tz-select-mode-btn"
              type="button"
              aria-pressed={false}
              aria-label="تفعيل وضع تحديد الكتب"
              onClick={handleToggleSelectionMode}
              className={`${pillButton} tz-outline-btn`}
            >
              <AppIcon name="check_box" size={18} />
              <span className="hidden sm:inline">تحديد كتب</span>
            </button>

            <AccessibilityPopover
              onAnnounce={announce}
              triggerClassName="tz-outline-btn inline-flex items-center justify-center w-12 h-12 min-w-[48px] min-h-[48px] rounded-full shrink-0 transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
            />
          </div>
        </div>
      ) : (
        <div
          id="tz-header-selection"
          role="region"
          aria-label="شريط تحديد الكتب"
          className="w-full flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3">
            {filteredBooks.length > 0 ? (
              <button
                id="tz-select-all-btn"
                type="button"
                aria-pressed={allFilteredSelected}
                aria-label={
                  allFilteredSelected
                    ? 'إلغاء تحديد جميع الكتب المعروضة'
                    : 'تحديد جميع الكتب المعروضة'
                }
                onClick={handleToggleSelectAll}
                className={`${pillButton} tz-outline-btn`}
              >
                <AppIcon name="select_all" size={18} />
                <span className="hidden lg:inline">تحديد الكل</span>
              </button>
            ) : null}

            <span
              id="tz-selected-count"
              aria-live="polite"
              className="inline-flex items-center min-h-[48px] px-4 rounded-full font-label text-label-md tz-teal-text bg-surface-card border border-surface-container-high whitespace-nowrap"
            >
              تم تحديد {selectedCount}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              aria-label="نقل الكتب المحددة إلى رف"
              onClick={handleMoveSelected}
              className={`${pillButton} tz-outline-btn`}
            >
              <AppIcon name="shelves" size={18} />
              <span className="hidden lg:inline">نقل إلى رف</span>
            </button>

            <button
              type="button"
              aria-label="إزالة الكتب المحددة من المكتبة"
              onClick={handleRemoveSelected}
              className={`${pillButton} tz-danger-btn`}
            >
              <AppIcon name="delete_outline" size={18} />
              <span className="hidden lg:inline">إزالة من المكتبة</span>
            </button>

            <button
              id="tz-cancel-selection-btn"
              type="button"
              aria-label="إنهاء وضع تحديد الكتب وإلغاء التحديد"
              onClick={handleCancelSelection}
              className="tz-teal-btn inline-flex items-center justify-center min-h-[48px] px-5 rounded-full font-label text-label-md shrink-0 transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
            >
              إلغاء
            </button>
          </div>
        </div>
      )}

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </header>
  )
}
