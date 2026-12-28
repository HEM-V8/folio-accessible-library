import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import AppIcon from './AppIcon'
import { useAccessibility } from '../context/AccessibilityContext'
import { useKeyboardNavigation } from '../utils/hof/withKeyboardNavigation'

const popoverShadow =
  'shadow-[0_18px_40px_-12px_rgba(30,41,59,0.14),0_2px_8px_-2px_rgba(30,41,59,0.06)]'

const fontButtonClass =
  'min-h-[48px] rounded-sm border border-primary bg-primary text-on-primary enabled:hover:bg-primary-hover font-title text-title-md lang-latin transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:border-outline disabled:bg-surface-container disabled:text-on-surface-muted disabled:cursor-not-allowed'

const switchRowClass =
  'w-full min-h-[48px] px-3 rounded-sm hover:bg-surface-container/70 flex items-center justify-between gap-gutter-sm font-label text-label-md text-on-surface lang-ar transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary'

function PopoverSwitch({ id, icon, label, subtitle, checked, onToggle }) {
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
      <span className="flex items-center gap-2.5 text-on-surface">
        <AppIcon name={icon} size={20} className="shrink-0" />
        <span className="flex flex-col items-start gap-0.5">
          <span id={`${id}-label`} className="text-on-surface">
            {label}
          </span>
          {subtitle ? (
            <span
              aria-hidden="true"
              className="font-body text-body-md text-on-surface-muted"
            >
              {subtitle}
            </span>
          ) : null}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={`relative inline-flex items-center w-11 h-6 rounded-full transition-colors duration-state-change ease-state-change shrink-0 ${
          checked ? 'bg-primary' : 'bg-outline'
        }`}
      >
        <span
          className={`inline-block w-5 h-5 rounded-full shadow-sm transform transition-transform duration-state-change ease-state-change ${
            checked ? 'bg-on-primary -translate-x-[22px]' : 'bg-white -translate-x-0.5'
          }`}
        />
      </span>
    </button>
  )
}

export default function AccessibilityPopover({
  id = 'folio-a11y-popover',
  onAnnounce,
  triggerClassName = 'arch-outline-btn inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-full shrink-0 transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary',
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
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  useKeyboardNavigation({
    enabled: open,
    onClose: () => {
      setOpen(false)
      triggerRef.current?.focus()
    },
  })

  function changeFont(direction) {
    if (direction > 0 && fontScale < 150) {
      increaseFont()
      onAnnounce?.(`تم تكبير حجم النص إلى ${Math.min(150, fontScale + 10)}%.`)
    } else if (direction < 0 && fontScale > 90) {
      decreaseFont()
      onAnnounce?.(`تم تصغير حجم النص إلى ${Math.max(90, fontScale - 10)}%.`)
    }
  }

  function handleToggleHighContrast() {
    const next = !highContrast
    toggleHighContrast()
    onAnnounce?.(
      next
        ? 'تم تفعيل سمة التباين الليلي المريح.'
        : 'تمت استعادة سمة الورق الدافئ.',
    )
  }

  function handleToggleDyslexicFont() {
    const next = !dyslexicFont
    toggleDyslexicFont()
    onAnnounce?.(
      next
        ? 'تم تفعيل الخط الميسّر لعسر القراءة.'
        : 'تم إيقاف الخط الميسّر لعسر القراءة.',
    )
  }

  function handleOpenSettings() {
    setOpen(false)
    onAnnounce?.('تم فتح إدارة المجلدات المراقبة.')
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
        className={triggerClassName}
      >
        <AppIcon name="tune" size={22} />
      </button>

      {open ? (
        <aside
          id={id}
          aria-label="خيارات إمكانية الوصول والإعدادات"
          className={`absolute end-0 top-[calc(100%+8px)] z-50 w-80 max-w-[calc(100vw-2rem)] border border-surface-container-high bg-surface-card text-on-surface rounded-md p-gutter-md ${popoverShadow} flex flex-col gap-gutter-sm`}
        >
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-on-surface lang-ar">حجم النص</span>
            <div
              role="group"
              aria-label="حجم النص"
              className="grid grid-cols-3 gap-1.5 items-stretch"
            >
              <button
                type="button"
                dir="ltr"
                aria-label="تصغير النص"
                disabled={fontScale <= 90}
                onClick={() => changeFont(-1)}
                className={fontButtonClass}
              >
                A-
              </button>
              <div
                aria-live="polite"
                className="min-h-[48px] rounded-sm bg-surface-container flex items-center justify-center font-mono text-mono-badge text-on-surface tabular-nums"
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
            icon="contrast"
            label="التباين الليلي المريح"
            subtitle={highContrast ? 'مفعّل — مستوى AAA' : 'غير مفعّل — ورق دافئ'}
            checked={highContrast}
            onToggle={handleToggleHighContrast}
          />

          <PopoverSwitch
            id={`${id}-dyslexia`}
            icon="font_download"
            label="خط ميسّر لعسر القراءة"
            subtitle={
              dyslexicFont ? 'مفعّل — تباعد موسّع' : 'غير مفعّل — الخط الافتراضي'
            }
            checked={dyslexicFont}
            onToggle={handleToggleDyslexicFont}
          />

          <div className="pt-gutter-xs border-t border-surface-container-high">
            <Link
              to="/settings"
              onClick={handleOpenSettings}
              className="w-full min-h-[48px] px-3 rounded-sm hover:bg-surface-container/70 flex items-center justify-between font-label text-label-md text-on-surface lang-ar transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary"
            >
              <span className="flex items-center gap-2.5">
                <AppIcon name="folder_managed" size={20} />
                <span>إدارة المجلدات المراقبة</span>
              </span>
              <AppIcon name="arrow_back" size={18} />
            </Link>
          </div>
        </aside>
      ) : null}
    </div>
  )
}
