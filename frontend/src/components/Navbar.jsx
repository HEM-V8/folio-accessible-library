import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AccessibilityPopover from './AccessibilityPopover'
import { useLibrary } from '../context/LibraryContext'

const pillButton =
  'inline-flex items-center justify-center gap-1.5 min-h-[48px] px-3.5 rounded-full font-label text-label-md shrink-0 transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary'

export default function Navbar() {
  const { searchQuery, setSearchQuery, openScanModal, announcement, announce } =
    useLibrary()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [isListening, setIsListening] = useState(false)
  const recognitionRef = useRef(null)

  const isShelves = pathname === '/shelves'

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

  return (
    <header className="arch-header sticky top-0 z-30 flex items-center">
      <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-page-margin py-1.5 flex items-center justify-between gap-2 sm:gap-gutter-md">
        <Link
          to="/"
          aria-label="مكتبة فوليو — العودة إلى لوحة المكتبة"
          className="flex items-center gap-gutter-sm shrink-0 min-h-[48px] rounded-md focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="w-9 h-9 rounded-md arch-teal-btn flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
              local_library
            </span>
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
          <span
            className="material-symbols-outlined arch-ink-muted shrink-0"
            style={{ fontSize: '20px' }}
            aria-hidden="true"
          >
            search
          </span>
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
            <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
              {isListening ? 'graphic_eq' : 'mic'}
            </span>
          </button>
        </form>

        <div className="flex items-center gap-1.5 sm:gap-gutter-sm shrink-0">
          <div
            role="group"
            aria-label="طريقة العرض"
            className="inline-flex items-center bg-surface-card rounded-full gap-0.5 shadow-sm"
          >
            <button
              type="button"
              aria-label="عرض الأرفف"
              aria-pressed={isShelves}
              onClick={() => navigate('/shelves')}
              className={`${pillButton} ${
                isShelves ? 'arch-teal-btn' : 'arch-ink hover:bg-surface-container'
              }`}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                shelves
              </span>
              <span className="hidden lg:inline">الأرفف</span>
            </button>
            <button
              type="button"
              aria-label="عرض الشبكة"
              aria-pressed={!isShelves}
              onClick={() => navigate('/')}
              className={`${pillButton} ${
                !isShelves ? 'arch-teal-btn' : 'arch-ink hover:bg-surface-container'
              }`}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                grid_view
              </span>
              <span className="hidden lg:inline">شبكة</span>
            </button>
          </div>

          <button
            type="button"
            aria-label="إضافة كتب"
            onClick={openScanModal}
            className={`${pillButton} arch-teal-btn focus-visible:outline-offset-2 focus-visible:outline-outline-strong`}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
              add
            </span>
            <span className="hidden sm:inline">إضافة كتب</span>
          </button>

          <AccessibilityPopover onAnnounce={announce} />
        </div>
      </div>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </header>
  )
}
