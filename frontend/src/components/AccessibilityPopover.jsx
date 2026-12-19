import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAccessibility } from '../context/AccessibilityContext'

const popoverShadow =
  'shadow-[0_18px_40px_-12px_rgba(30,41,59,0.14),0_2px_8px_-2px_rgba(30,41,59,0.06)]'

const fontButtonClass =
  'min-h-[48px] rounded-sm border border-surface-container-high bg-surface-card hover:bg-surface-container text-[#1E293B] font-title text-title-md lang-latin transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:opacity-50 disabled:cursor-not-allowed'

const switchRowClass =
  'w-full min-h-[48px] px-3 rounded-sm hover:bg-surface-container/70 flex items-center justify-between gap-gutter-sm font-label text-label-md text-[#1E293B] lang-ar transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary'

function PopoverSwitch({ id, label, checked, onToggle }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={`${id}-label`}
      onClick={onToggle}
      className={switchRowClass}
    >
      <span
        id={`${id}-label`}
        className="flex items-center gap-2.5 text-[#1E293B]"
      >
        {label}
      </span>
      <span
        aria-hidden="true"
        className={`relative inline-flex items-center w-11 h-6 rounded-full transition-colors duration-state-change ease-state-change shrink-0 ${
          checked ? 'bg-primary' : 'bg-outline'
        }`}
      >
        <span
          className={`inline-block w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform duration-state-change ease-state-change ${
            checked ? '-translate-x-[22px]' : '-translate-x-0.5'
          }`}
        />
      </span>
    </button>
  )
}

export default function AccessibilityPopover({
  id = 'folio-a11y-popover',
  onAnnounce,
}) {
  const {
    fontScale,
    increaseFont,
    decreaseFont,
    highContrast,
    toggleHighContrast,
    dyslexicFont,
    toggleDyslexicFont,
  } = useAccessibility()
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const triggerRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    function handlePointerDown(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    function handleKeyDown(event) {
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  function changeFont(direction) {
    if (direction > 0 && fontScale < 150) {
      increaseFont()
      onAnnounce?.(`تم تكبير حجم النص إلى ${Math.min(150, fontScale + 10)}%.`)
    } else if (direction < 0 && fontScale > 100) {
      decreaseFont()
      onAnnounce?.(`تم تصغير حجم النص إلى ${Math.max(100, fontScale - 10)}%.`)
    }
  }

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-label="إمكانية الوصول والإعدادات"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((prev) => !prev)}
        className="arch-outline-btn inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-full shrink-0 transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
          tune
        </span>
      </button>

      {open ? (
        <aside
          id={id}
          aria-label="خيارات إمكانية الوصول والإعدادات"
          className={`absolute left-0 top-[calc(100%+8px)] z-50 w-80 max-w-[calc(100vw-2rem)] border border-[#E2DDD2] bg-[#FDFBF7] text-[#1E293B] rounded-md p-gutter-md ${popoverShadow} flex flex-col gap-gutter-sm`}
        >
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-[#1E293B] lang-ar">حجم النص</span>
            <div
              role="group"
              aria-label="حجم النص"
              className="grid grid-cols-3 gap-1.5 items-stretch"
            >
              <button
                type="button"
                dir="ltr"
                aria-label="تصغير النص"
                disabled={fontScale <= 100}
                onClick={() => changeFont(-1)}
                className={fontButtonClass}
              >
                A-
              </button>
              <div
                aria-live="polite"
                className="min-h-[48px] rounded-sm bg-surface-container flex items-center justify-center font-mono text-mono-badge text-[#1E293B] tabular-nums"
              >
                {fontScale}%
              </div>
              <button
                type="button"
                dir="ltr"
                aria-label="تكبير النص"
                disabled={fontScale >= 150}
                onClick={() => changeFont(1)}
                className={fontButtonClass}
              >
                A+
              </button>
            </div>
          </div>

          <PopoverSwitch
            id={`${id}-contrast`}
            checked={highContrast}
            onToggle={() => {
              toggleHighContrast()
              onAnnounce?.(
                highContrast
                  ? 'تمت استعادة سمة الورق الدافئ.'
                  : 'تم تفعيل سمة التباين العالي.',
              )
            }}
            label={
              <>
                <span
                  className="material-symbols-outlined text-[#1E293B]"
                  style={{ fontSize: '20px' }}
                  aria-hidden="true"
                >
                  contrast
                </span>
                <span className="flex flex-col items-start gap-0.5 text-[#1E293B]">
                  <span>تباين عالٍ / High Contrast</span>
                  <span className="font-body text-label-md text-[#1E293B]">
                    {highContrast ? 'مفعّل (AAA)' : 'ورق دافئ / Warm Paper'}
                  </span>
                </span>
              </>
            }
          />

          <PopoverSwitch
            id={`${id}-dyslexia`}
            checked={dyslexicFont}
            onToggle={() => {
              toggleDyslexicFont()
              onAnnounce?.(
                dyslexicFont
                  ? 'تم إيقاف الخط الميسّر لعسر القراءة.'
                  : 'تم تفعيل الخط الميسّر لعسر القراءة.',
              )
            }}
            label={
              <>
                <span
                  className="material-symbols-outlined text-[#1E293B]"
                  style={{ fontSize: '20px' }}
                  aria-hidden="true"
                >
                  font_download
                </span>
                <span className="text-[#1E293B]">خط ميسر لعسر القراءة</span>
              </>
            }
          />

          <div className="pt-gutter-xs border-t border-surface-container-high">
            <Link
              to="/settings"
              onClick={() => {
                setOpen(false)
                onAnnounce?.('تم فتح إدارة المجلدات المراقبة.')
              }}
              className="w-full min-h-[48px] px-3 rounded-sm hover:bg-surface-container/70 flex items-center justify-between font-label text-label-md text-[#1E293B] lang-ar transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary"
            >
              <span className="flex items-center gap-2.5">
                <span
                  className="material-symbols-outlined"
                  style={{ fontSize: '20px' }}
                  aria-hidden="true"
                >
                  folder_managed
                </span>
                <span>إدارة المجلدات المراقبة</span>
              </span>
              <span
                className="material-symbols-outlined"
                style={{ fontSize: '18px' }}
                aria-hidden="true"
              >
                arrow_back
              </span>
            </Link>
          </div>
        </aside>
      ) : null}
    </div>
  )
}
