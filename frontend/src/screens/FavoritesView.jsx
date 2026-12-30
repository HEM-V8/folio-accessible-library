import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import AppIcon from '../components/AppIcon'
import BookCard from '../components/BookCard'
import { useLibrary } from '../context/LibraryContext'
import { REMINDERS } from '../data/reminders'
import { formatBookTitle } from '../utils/bookTitle'
import { useKeyboardNavigation } from '../utils/hof/withKeyboardNavigation'

const SORT_OPTIONS = [
  { value: 'recent', label: 'الأحدث إضافة' },
  { value: 'title', label: 'العنوان (أ - ي)' },
  { value: 'progress', label: 'تقدم القراءة' },
]

const TITLE_COLLATOR = new Intl.Collator(['ar', 'fr', 'en'], {
  numeric: true,
  sensitivity: 'base',
})

function parseBookTimestamp(value) {
  const timestamp = Date.parse(value)
  return Number.isNaN(timestamp) ? 0 : timestamp
}

const FAVORITE_SORT_COMPARATORS = {
  recent: (first, second) =>
    parseBookTimestamp(second.addedAt) - parseBookTimestamp(first.addedAt),
  title: (first, second) =>
    TITLE_COLLATOR.compare(
      formatBookTitle(first.title) || '',
      formatBookTitle(second.title) || '',
    ),
  progress: (first, second) =>
    (Number(second.progress) || 0) - (Number(first.progress) || 0),
}

function getSortLabel(value) {
  return (
    SORT_OPTIONS.find((option) => option.value === value)?.label ??
    SORT_OPTIONS[0].label
  )
}

function getDailyReminderIndex(total, now = new Date()) {
  const dayNumber = Math.floor(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000,
  )
  return ((dayNumber % total) + total) % total
}

export default function FavoritesView() {
  const {
    books,
    isSelectionMode,
    openDetailsDrawer,
    openMoveModal,
    announce,
  } = useLibrary()
  const [sortBy, setSortBy] = useState('recent')
  const [isSortOpen, setIsSortOpen] = useState(false)
  const [reminderIndex, setReminderIndex] = useState(() =>
    getDailyReminderIndex(REMINDERS.length),
  )
  const [isReminderCollapsed, setIsReminderCollapsed] = useState(false)
  const sortRootRef = useRef(null)
  const sortButtonRef = useRef(null)
  const sortMenuRef = useRef(null)

  const favorites = useMemo(() => {
    const comparator =
      FAVORITE_SORT_COMPARATORS[sortBy] || FAVORITE_SORT_COMPARATORS.recent
    return books
      .filter((book) => Boolean(book.isFavorite))
      .sort(comparator)
  }, [books, sortBy])

  const activeSortLabel = getSortLabel(sortBy)
  const reminder = REMINDERS[reminderIndex]

  useEffect(() => {
    if (!isSortOpen) return undefined
    function handlePointerDown(event) {
      if (!sortRootRef.current?.contains(event.target)) {
        setIsSortOpen(false)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    const selectedOption = sortMenuRef.current?.querySelector(
      '[aria-checked="true"]',
    )
    const firstOption = sortMenuRef.current?.querySelector(
      '[role="menuitemradio"]',
    )
    const target = selectedOption || firstOption
    target?.focus()
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [isSortOpen])

  function closeSortMenu() {
    setIsSortOpen(false)
    sortButtonRef.current?.focus()
  }

  useKeyboardNavigation({
    enabled: isSortOpen,
    onClose: closeSortMenu,
  })

  function handleSortSelect(nextSort) {
    setSortBy(nextSort)
    closeSortMenu()
    announce(`تم الترتيب حسب ${getSortLabel(nextSort)}.`)
  }

  function handleNextReminder() {
    setReminderIndex((currentIndex) => (currentIndex + 1) % REMINDERS.length)
  }

  function handleSortBlur(event) {
    if (
      event.relatedTarget &&
      !event.currentTarget.contains(event.relatedTarget)
    ) {
      setIsSortOpen(false)
    }
  }

  function handleSortMenuKeyDown(event) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const options = Array.from(
      sortMenuRef.current?.querySelectorAll('[role="menuitemradio"]') ?? [],
    )
    if (options.length === 0) return
    event.preventDefault()
    const currentIndex = options.indexOf(document.activeElement)
    const direction = event.key === 'ArrowDown' ? 1 : -1
    const nextIndex = (currentIndex + direction + options.length) % options.length
    options[nextIndex]?.focus()
  }

  return (
    <>
      <a
        href="#tz-main-canvas"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:start-4 focus:z-50 focus:inline-flex focus:items-center focus:justify-center focus:min-h-[48px] focus:min-w-[48px] focus:px-4 focus:py-2 tz-teal-btn focus:rounded-md focus:font-label focus:text-label-md focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-outline-strong"
      >
        انتقل إلى الكتب المفضلة
      </a>

      <main
        id="tz-main-canvas"
        className="flex-1 px-8 py-6 flex flex-col gap-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1
              id="favorites-heading"
              className="font-headline text-headline-lg font-bold tz-ink"
            >
              الكتب المفضلة ({favorites.length})
            </h1>
            <p className="font-body text-body-md tz-muted">
              كتبك المختارة للوصول السريع والقراءة المتكررة
            </p>
          </div>

          {favorites.length > 0 ? (
            <div
              ref={sortRootRef}
              onBlur={handleSortBlur}
              className="relative shrink-0"
            >
              <button
                ref={sortButtonRef}
                id="fav-sort-btn"
                type="button"
                aria-label={`ترتيب الكتب المفضلة — ${activeSortLabel}`}
                aria-haspopup="menu"
                aria-expanded={isSortOpen}
                aria-controls={isSortOpen ? 'fav-sort-menu' : undefined}
                onClick={() => setIsSortOpen((open) => !open)}
                className="tz-outline-btn inline-flex items-center gap-2 min-h-12 min-w-12 px-4 rounded-full font-label text-label-md shadow-sm transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
              >
                <span>{activeSortLabel}</span>
                <AppIcon
                  name={isSortOpen ? 'expand_less' : 'expand_more'}
                  size={18}
                  className="tz-muted"
                />
              </button>

              {isSortOpen ? (
                <div
                  ref={sortMenuRef}
                  id="fav-sort-menu"
                  role="menu"
                  aria-label="خيارات ترتيب الكتب المفضلة"
                  onKeyDown={handleSortMenuKeyDown}
                  className="absolute end-0 top-[calc(100%+8px)] z-30 w-48 rounded-xl border border-surface-container-high bg-surface-card p-1.5 shadow-lg flex flex-col gap-1"
                >
                  {SORT_OPTIONS.map((option) => {
                    const isSelected = sortBy === option.value
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isSelected}
                        onClick={() => handleSortSelect(option.value)}
                        className="tz-nav-item w-full min-h-12 rounded-xl px-3 flex items-center justify-between gap-2 text-start font-label text-label-md cursor-pointer focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
                      >
                        <span>{option.label}</span>
                        {isSelected ? (
                          <AppIcon
                            name="check_circle"
                            size={18}
                            className="shrink-0 text-primary"
                          />
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {favorites.length > 0 ? (
          <section
            id="fav-reminder-strip"
            aria-label="إشراقة العلم والهمة"
            className={`tz-reminder-card w-full px-4 flex items-center ${
              isReminderCollapsed ? 'py-2 min-h-0' : 'py-3'
            }`}
          >
            <div className="flex w-full flex-wrap items-center gap-3">
              {isReminderCollapsed ? (
                <span className="inline-flex min-w-0 flex-1 items-center gap-2 font-label text-label-md tz-muted">
                  <AppIcon
                    name="menu_book"
                    size={18}
                    className="shrink-0 tz-teal-text"
                  />
                  <span>إشراقة العلم والهمة</span>
                </span>
              ) : (
                <>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-(--tz-teal-soft) px-3 py-1.5 font-label text-label-md tz-teal-text">
                    <AppIcon name="menu_book" size={16} />
                    <span>{reminder.category}</span>
                  </span>
                  <div
                    aria-live="polite"
                    aria-atomic="true"
                    className="flex min-w-[260px] flex-1 flex-wrap items-baseline justify-center gap-x-3 gap-y-1 text-center"
                  >
                    <span className="sr-only">{reminder.category}: </span>
                    <p className="font-reading-ar text-xl leading-loose tz-ink">
                      «{reminder.text}»
                    </p>
                    <span className="font-body text-body-md tz-muted">
                      — {reminder.source}
                    </span>
                  </div>
                </>
              )}

              <div className="flex shrink-0 items-center gap-1">
                {!isReminderCollapsed ? (
                  <button
                    key="next-reminder"
                    type="button"
                    onClick={handleNextReminder}
                    aria-label="عرض تذكرة أخرى"
                    className="inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-full px-3 font-label text-label-md tz-muted transition-colors hover:bg-black/5 hover:text-primary focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
                  >
                    <AppIcon name="sync" size={18} />
                    <span>تذكرة أخرى</span>
                  </button>
                ) : null}
                <button
                  key="toggle-reminder"
                  type="button"
                  onClick={() =>
                    setIsReminderCollapsed((collapsed) => !collapsed)
                  }
                  aria-expanded={!isReminderCollapsed}
                  aria-controls="fav-reminder-strip"
                  aria-label={
                    isReminderCollapsed
                      ? 'إظهار إشراقة العلم والهمة'
                      : 'طي إشراقة العلم والهمة'
                  }
                  className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-full tz-muted transition-colors hover:bg-black/5 hover:text-primary focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
                >
                  <AppIcon
                    name={isReminderCollapsed ? 'expand_more' : 'expand_less'}
                    size={20}
                  />
                </button>
              </div>
            </div>
          </section>
        ) : null}

        {favorites.length === 0 ? (
          <div className="flex flex-1 items-center justify-center py-12">
            <section
              aria-labelledby="fav-empty-title"
              className="w-full max-w-[460px] rounded-2xl border border-(--tz-border) bg-(--tz-card) p-8 sm:p-10 flex flex-col items-center text-center gap-5 shadow-[0_8px_28px_-8px_rgba(30,41,59,0.07)]"
            >
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-(--tz-teal-soft) text-(--tz-teal)">
                <AppIcon name="bookmark" size={32} fill="currentColor" />
              </div>

              <div className="flex flex-col gap-2">
                <h2
                  id="fav-empty-title"
                  className="font-headline text-headline-lg font-bold tz-ink"
                >
                  قائمة مفضلاتك فارغة حالياً
                </h2>
                <p className="font-body text-body-md tz-muted leading-relaxed">
                  اضغط على أيقونة الإشارة المرجعية في بطاقة أي كتاب لإضافته هنا
                  للوصول السريع
                </p>
              </div>

              <section
                aria-label="إشراقة العلم والهمة"
                className="tz-reminder-card w-full p-4 sm:p-5 flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-(--tz-teal-soft) px-3 py-1.5 font-label text-label-md tz-teal-text">
                    <AppIcon name="menu_book" size={16} />
                    <span>{reminder.category}</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleNextReminder}
                    aria-label="عرض تذكرة أخرى"
                    className="inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-full px-3 font-label text-label-md tz-muted transition-colors hover:bg-black/5 hover:text-primary focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
                  >
                    <AppIcon name="sync" size={18} />
                    <span>تذكرة أخرى</span>
                  </button>
                </div>

                <div
                  aria-live="polite"
                  aria-atomic="true"
                  className="flex flex-col items-center gap-1.5 text-center"
                >
                  <span className="sr-only">{reminder.category}: </span>
                  <p className="font-reading-ar text-xl leading-loose tz-ink">
                    «{reminder.text}»
                  </p>
                  <p className="font-body text-body-md tz-muted">
                    {reminder.source}
                  </p>
                </div>
              </section>

              <Link
                to="/"
                className="tz-teal-btn inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-full font-label text-label-md shadow-sm transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
              >
                <AppIcon name="library_books" size={20} />
                <span>استعراض جميع الكتب</span>
              </Link>
            </section>
          </div>
        ) : (
          <section
            id="tz-fav-grid"
            dir="rtl"
            aria-label="شبكة الكتب المفضلة"
            className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch ${
              isSelectionMode ? 'tz-selection-active' : ''
            }`}
          >
            {favorites.map((book, index) => (
              <BookCard
                key={book.id}
                book={book}
                priority={index === 0}
                onDetails={openDetailsDrawer}
                onMove={openMoveModal}
              />
            ))}
          </section>
        )}
      </main>
    </>
  )
}
