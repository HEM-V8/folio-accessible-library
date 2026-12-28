import { useEffect, useRef, useState } from 'react'
import AppIcon from './AppIcon'
import { useLibrary } from '../context/LibraryContext'
import { useKeyboardNavigation } from '../utils/hof/withKeyboardNavigation'

const POPOVER_ID = 'tz-filter-sort-popover'
const TRIGGER_ID = 'tz-filter-btn'

const popoverShadow =
  'shadow-[0_18px_40px_-12px_rgba(30,41,59,0.14),0_2px_8px_-2px_rgba(30,41,59,0.06)]'

const SORT_OPTIONS = [
  { value: 'recent', label: 'الأحدث' },
  { value: 'title', label: 'العنوان (أ–ي)' },
  { value: 'progress', label: 'التقدّم' },
]

const FORMAT_OPTIONS = [
  { value: 'all', label: 'الكل' },
  { value: 'PDF', label: 'PDF' },
  { value: 'EPUB', label: 'EPUB' },
]

function getOptionLabel(options, value) {
  return options.find((option) => option.value === value)?.label ?? options[0].label
}

function RadioOptionGroup({ labelId, label, name, value, options, onSelect }) {
  return (
    <div role="radiogroup" aria-labelledby={labelId} className="flex flex-col gap-1">
      <span id={labelId} className="px-3 pt-1 font-label text-label-md tz-muted">
        {label}
      </span>
      {options.map((option) => {
        const checked = value === option.value
        return (
          <label
            key={option.value}
            className={`min-h-[48px] w-full cursor-pointer select-none rounded-xl px-3 flex items-center justify-between gap-2.5 font-label text-label-md transition-colors focus-within:outline focus-within:outline-4 focus-within:outline-offset-2 focus-within:outline-primary ${
              checked
                ? 'bg-primary-container text-primary'
                : 'tz-ink hover:bg-surface-container'
            }`}
          >
            <span>{option.label}</span>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={checked}
              onChange={() => onSelect(option.value)}
              className="sr-only"
            />
            {checked ? (
              <AppIcon name="check_circle" size={20} className="shrink-0" />
            ) : (
              <span aria-hidden="true" className="w-5 h-5 shrink-0" />
            )}
          </label>
        )
      })}
    </div>
  )
}

export default function FilterSortPopover({ triggerClassName = '' }) {
  const { sortBy, setSortBy, formatFilter, setFormatFilter, announce } = useLibrary()
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const triggerRef = useRef(null)
  const popoverRef = useRef(null)

  const activeSortLabel = getOptionLabel(SORT_OPTIONS, sortBy)
  const activeFormatLabel = getOptionLabel(FORMAT_OPTIONS, formatFilter)

  useEffect(() => {
    if (!open) return undefined
    function handlePointerDown(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const selected = popoverRef.current?.querySelector('input[type="radio"]:checked')
    const first = popoverRef.current?.querySelector('input[type="radio"]')
    const target = selected || first
    if (target) target.focus()
    return undefined
  }, [open])

  useKeyboardNavigation({
    enabled: open,
    onClose: () => {
      setOpen(false)
      triggerRef.current?.focus()
    },
  })

  function handleSortChange(nextSort) {
    setSortBy(nextSort)
    announce(`تم ترتيب الكتب حسب: ${getOptionLabel(SORT_OPTIONS, nextSort)}.`)
  }

  function handleFormatChange(nextFormat) {
    setFormatFilter(nextFormat)
    announce(
      nextFormat === 'all'
        ? 'تم عرض جميع صيغ الكتب.'
        : `تمت تصفية الكتب حسب صيغة ${nextFormat}.`,
    )
  }

  function handleBlur(event) {
    if (
      event.relatedTarget &&
      !event.currentTarget.contains(event.relatedTarget)
    ) {
      setOpen(false)
    }
  }

  return (
    <div ref={rootRef} onBlur={handleBlur} className="relative shrink-0">
      <button
        id={TRIGGER_ID}
        ref={triggerRef}
        type="button"
        aria-label={`تصفية وترتيب الكتب — الترتيب: ${activeSortLabel}، الصيغة: ${activeFormatLabel}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={POPOVER_ID}
        onClick={() => setOpen((previous) => !previous)}
        className={triggerClassName}
      >
        <AppIcon name="tune" size={18} />
        <span className="hidden lg:inline">تصفية وترتيب</span>
        <AppIcon
          name={open ? 'expand_less' : 'expand_more'}
          size={18}
          className="hidden lg:inline"
        />
      </button>

      {open ? (
        <div
          id={POPOVER_ID}
          ref={popoverRef}
          role="dialog"
          aria-label="خيارات التصفية والترتيب"
          className={`absolute end-0 top-[calc(100%+8px)] z-50 w-64 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-6rem)] overflow-y-auto rounded-xl border border-surface-container-high bg-surface-card text-on-surface p-2 ${popoverShadow} flex flex-col gap-2`}
        >
          <RadioOptionGroup
            labelId="tz-sort-label"
            label="الترتيب"
            name="tz-sort"
            value={sortBy}
            options={SORT_OPTIONS}
            onSelect={handleSortChange}
          />
          <div className="pt-2 border-t border-surface-container-high">
            <RadioOptionGroup
              labelId="tz-format-label"
              label="الصيغة"
              name="tz-format"
              value={formatFilter}
              options={FORMAT_OPTIONS}
              onSelect={handleFormatChange}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
