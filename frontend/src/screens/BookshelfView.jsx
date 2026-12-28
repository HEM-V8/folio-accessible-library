import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AppIcon from '../components/AppIcon'
import { useLibrary } from '../context/LibraryContext'
import { formatBookTitle } from '../utils/bookTitle'
import { createTierPartitioner, pipe } from '../utils/hof/collectionPipelines'
import { useKeyboardNavigation } from '../utils/hof/withKeyboardNavigation'

const BOOKS_PER_TIER = 5
const partitionTiers = createTierPartitioner(BOOKS_PER_TIER)

const buildShelfSections = pipe((shelfList, context) =>
  shelfList.map((shelf) => {
    const books = context.booksByShelf(shelf.id)
    const expanded = context.expandedShelves[shelf.id] !== false
    const { tiers, visibleTiers } = partitionTiers.visible(books, expanded)
    return { shelf, books, tiers, expanded, visibleTiers }
  }),
)

function ShelfBookCard({ book, isDragging, onDragStart, onDragEnd, onDetails, priority = false }) {
  const navigate = useNavigate()
  const {
    announce,
    isBookSelected,
    toggleBookSelection,
    isSelectionMode,
  } = useLibrary()
  const [imageFailed, setImageFailed] = useState(false)
  const isArabic = book.language === 'ar'
  const title = formatBookTitle(book.title) || 'كتاب بلا عنوان'
  const author = book.author || 'مؤلف غير معروف'
  const showCover = Boolean(book.cover) && !imageFailed
  const isSelected = isBookSelected(book.id)

  function openReader() {
    announce(`جارٍ فتح كتاب «${title}» في القارئ.`)
    navigate(`/reader/${encodeURIComponent(book.id)}`)
  }

  function handleToggleSelection() {
    toggleBookSelection(book.id)
    announce(
      isSelected
        ? `تم إلغاء تحديد كتاب «${title}».`
        : `تم تحديد كتاب «${title}».`,
    )
  }

  return (
    <article
      draggable
      data-book-id={book.id}
      data-book-title={title}
      onDragStart={(event) => onDragStart(event, book)}
      onDragEnd={onDragEnd}
      className={`arch-book-group book-slot-col relative flex flex-col ${
        isDragging ? 'book-dragging-float' : ''
      } ${isSelected ? 'is-selected' : ''}`}
    >
      <div className="arch-book-cover">
        <button
          type="button"
          onClick={openReader}
          aria-label={`اقرأ كتاب ${title}${author ? ` للمؤلف ${author}` : ''}`}
          className="pull-to-read-btn w-full h-full block focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {showCover ? (
            <img
              src={book.cover}
              alt=""
              draggable="false"
              loading={priority ? 'eager' : 'lazy'}
              decoding="async"
              fetchPriority={priority ? 'high' : undefined}
              onError={() => setImageFailed(true)}
              className="w-full h-full object-cover pointer-events-none"
            />
          ) : (
            <span
              className="w-full h-full flex flex-col items-center justify-center bg-surface-container text-on-surface-muted"
              aria-hidden="true"
            >
              <span className="font-headline text-display-lg-mobile">{title.trim().charAt(0)}</span>
              <span className="font-label text-label-md mt-1">{book.format}</span>
            </span>
          )}
        </button>
        <div className="arch-spine-crease" aria-hidden="true" />
        <button
          type="button"
          onClick={() => onDetails(book)}
          aria-label={`خيارات كتاب ${title} — التفاصيل أو النقل إلى رف`}
          aria-haspopup="dialog"
          className="arch-more-btn absolute top-2.5 start-2.5 min-w-[48px] min-h-[48px] rounded-full inline-flex items-center justify-center focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
        >
          <AppIcon name="more_horiz" size={20} />
        </button>

        <label
          className={`arch-select-control ${
            isSelectionMode ? 'is-visible' : ''
          } ${isSelected ? 'is-checked' : ''} absolute bottom-2.5 end-2.5 z-10 inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-full cursor-pointer focus-within:outline focus-within:outline-4 focus-within:outline-offset-2 focus-within:outline-primary`}
        >
          <input
            type="checkbox"
            checked={isSelected}
            onChange={handleToggleSelection}
            aria-label={
              isSelected
                ? `إلغاء تحديد كتاب ${title}`
                : `تحديد كتاب ${title}`
            }
            className="sr-only"
          />
          <span
            aria-hidden="true"
            className={`w-11 h-11 rounded-full flex items-center justify-center border-2 shadow-[0_4px_12px_rgba(15,23,42,0.18)] transition-colors duration-state-change ease-state-change ${
              isSelected
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-card/95 arch-ink border-surface-container-high'
            }`}
          >
            {isSelected ? (
              <AppIcon name="check_circle" size={26} />
            ) : (
              <span className="w-5 h-5 rounded-sm border-2 border-current" />
            )}
          </span>
        </label>
        {isArabic ? <span className="sr-only">اللغة العربية</span> : null}
      </div>
    </article>
  )
}

export default function BookshelfView() {
  const {
    filteredBooks,
    shelves,
    booksByShelf,
    moveBookToShelf,
    addShelf,
    openDetailsDrawer,
    searchQuery,
    setSearchQuery,
    formatFilter,
    setFormatFilter,
    announce,
    announcement,
  } = useLibrary()
  const [draggingBookId, setDraggingBookId] = useState(null)
  const [dragOverShelfId, setDragOverShelfId] = useState(null)
  const [expandedShelves, setExpandedShelves] = useState({})
  const [createOpen, setCreateOpen] = useState(false)
  const [newShelfName, setNewShelfName] = useState('')

  const shelfSections = useMemo(
    () => buildShelfSections(shelves, { booksByShelf, expandedShelves }),
    [shelves, booksByShelf, expandedShelves],
  )

  const priorityCoverIds = useMemo(() => {
    const ids = new Set()
    for (const section of shelfSections) {
      for (const tier of section.visibleTiers) {
        for (const book of tier) {
          if (ids.size >= 1) return ids
          ids.add(book.id)
        }
      }
    }
    return ids
  }, [shelfSections])

  useKeyboardNavigation({
    enabled: createOpen,
    onClose: () => setCreateOpen(false),
  })

  function toggleShelf(shelfId) {
    setExpandedShelves((prev) => ({
      ...prev,
      [shelfId]: !(prev[shelfId] !== false),
    }))
  }

  function handleDragStart(event, book) {
    event.dataTransfer.setData('text/plain', String(book.id))
    event.dataTransfer.effectAllowed = 'move'
    setDraggingBookId(book.id)
  }

  function handleDragEnd() {
    setDraggingBookId(null)
    setDragOverShelfId(null)
  }

  function handleDragOver(event, shelfId) {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    if (dragOverShelfId !== shelfId) setDragOverShelfId(shelfId)
  }

  function handleDrop(event, shelf) {
    event.preventDefault()
    const bookId = event.dataTransfer.getData('text/plain') || draggingBookId
    setDraggingBookId(null)
    setDragOverShelfId(null)
    if (bookId) moveBookToShelf(bookId, shelf.id)
  }

  async function handleCreateShelf(event) {
    event.preventDefault()
    const shelf = await addShelf(newShelfName)
    if (shelf) {
      setNewShelfName('')
      setCreateOpen(false)
    }
  }

  const activeSearch = searchQuery.trim()
  const hasActiveFormatFilter = formatFilter !== 'all'
  const hasNoMatches =
    (Boolean(activeSearch) || hasActiveFormatFilter) &&
    filteredBooks.length === 0

  function handleResetFilters() {
    setSearchQuery('')
    if (hasActiveFormatFilter) setFormatFilter('all')
    announce(
      activeSearch && hasActiveFormatFilter
        ? 'تم مسح البحث وإلغاء تصفية الصيغة وعرض جميع الكتب على الأرفف.'
        : hasActiveFormatFilter
          ? 'تم إلغاء تصفية الصيغة وعرض جميع الكتب على الأرفف.'
          : 'تم مسح البحث وعرض جميع الكتب على الأرفف.',
    )
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body antialiased">
      <a
        href="#bookshelf-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:start-4 focus:z-50 focus:inline-flex focus:items-center focus:justify-center focus:min-h-[48px] focus:min-w-[48px] focus:px-gutter-lg focus:py-3 arch-teal-btn focus:rounded-md focus:font-label focus:text-label-lg focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-outline-strong"
      >
        انتقل إلى الأرفف
      </a>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      <main id="bookshelf-main" className="max-w-[1360px] mx-auto px-page-margin py-section flex flex-col gap-16">
        <div className="bg-surface-card border border-surface-container-high rounded-md px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <AppIcon name="accessibility_new" size={26} className="text-primary shrink-0" />
            <p className="font-body text-body-md arch-ink">
              اسحب أي كتاب إلى رف، أو افتح زر الخيارات (•••) ثم اختر{' '}
              <strong className="font-bold">نقل إلى رف</strong> للتحكم بلوحة المفاتيح.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-container text-primary font-mono text-mono-badge tabular-nums">
            {filteredBooks.length} كتابًا · {shelves.length} أرفف
          </span>
        </div>

        {hasNoMatches ? (
          <div className="bg-surface-card border border-surface-container-high rounded-md p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
            <p className="font-body text-body-md arch-ink">
              {activeSearch
                ? `لا توجد كتب مطابقة لـ «${activeSearch}» على الأرفف.`
                : `لا توجد كتب بصيغة ${formatFilter} على الأرفف.`}
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="arch-outline-btn inline-flex items-center justify-center min-h-[48px] px-4 rounded-md font-label text-label-md focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              عرض جميع الكتب
            </button>
          </div>
        ) : null}

        {shelves.length === 0 ? (
          <div className="bg-surface-card border border-dashed border-outline rounded-md p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-md min-h-[220px]">
            <AppIcon name="shelves" size={40} className="text-outline" />
            <p className="font-title text-title-md arch-ink">لا توجد أرفف بعد</p>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="arch-teal-btn inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-md font-label text-label-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
            >
              <AppIcon name="add" size={20} />
              رف جديد
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-16">
            {shelfSections.map(
              ({ shelf, books: shelfBooks, tiers, expanded, visibleTiers }, shelfIndex) => {
                const isDropActive = dragOverShelfId === shelf.id
                const isArabicShelf = shelf.direction === 'rtl'

                return (
                  <section
                    key={shelf.id}
                    aria-labelledby={`shelf-${shelf.id}-heading`}
                    className="flex flex-col"
                    onDragOver={(event) => handleDragOver(event, shelf.id)}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget)) {
                        setDragOverShelfId((prev) => (prev === shelf.id ? null : prev))
                      }
                    }}
                    onDrop={(event) => handleDrop(event, shelf)}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-gutter-md mb-gutter-xl">
                      <div className="flex flex-wrap items-center gap-gutter-md">
                        <h2
                          id={`shelf-${shelf.id}-heading`}
                          dir={shelf.direction}
                          className={`font-headline text-headline-lg arch-ink ${
                            isArabicShelf ? 'lang-ar' : 'lang-latin'
                          }`}
                        >
                        {shelf.name}
                      </h2>
                      <span className="arch-soft-pill inline-flex items-center px-3 py-1 rounded-full font-mono text-mono-badge tabular-nums">
                        {shelfBooks.length} كتب
                      </span>
                      {tiers.length > 1 ? (
                        <span className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-surface-container text-on-surface-muted font-mono text-mono-badge tabular-nums">
                          {tiers.length} طوابق · {BOOKS_PER_TIER} لكل صف
                        </span>
                      ) : null}
                      {shelfIndex === 0 ? (
                        <button
                          type="button"
                          onClick={() => setCreateOpen(true)}
                          className="inline-flex items-center gap-1 min-h-[48px] px-3 rounded-full text-primary hover:bg-primary-container font-label text-label-md lang-ar transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
                        >
                          <AppIcon name="add" size={20} />
                          <span>+ رف جديد</span>
                        </button>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      {isDropActive ? (
                        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-container text-primary font-label text-label-md">
                          <AppIcon name="arrow_downward" size={20} />
                          منطقة إفلات نشطة
                        </span>
                      ) : null}

                      {tiers.length > 1 ? (
                        <button
                          type="button"
                          aria-expanded={expanded}
                          aria-controls={`shelf-${shelf.id}-tiers`}
                          onClick={() => toggleShelf(shelf.id)}
                          className="arch-outline-btn inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-5 py-2.5 rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <AppIcon name={expanded ? 'unfold_less' : 'unfold_more'} size={22} />
                          {expanded ? 'طيّ الرف' : 'توسيع الرف'}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div
                    id={`shelf-${shelf.id}-tiers`}
                    className={`flex flex-col gap-gutter-xl rounded-md transition-colors duration-state-change ease-state-change ${
                      isDropActive
                        ? 'bg-primary-container/60 outline-2 outline-dashed outline-primary shelf-drop-glow'
                        : ''
                    }`}
                  >
                    {shelfBooks.length === 0 ? (
                      <div className="bg-surface-container/60 border border-dashed border-outline rounded-md p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm min-h-[220px]">
                        <AppIcon name="auto_stories" size={36} className="text-outline" />
                        <p className="font-title text-title-md arch-ink-muted">
                          لا توجد كتب على هذا الرف بعد
                        </p>
                        <p className="font-body text-body-md arch-ink-muted">
                          اسحب كتابًا هنا أو استخدم زر «نقل إلى رف».
                        </p>
                      </div>
                    ) : (
                      visibleTiers.map((tierBooks, tierIndex) => (
                        <div key={`${shelf.id}-tier-${tierIndex}`} className="flex flex-col">
                          <div className="px-gutter-lg flex flex-wrap items-end justify-start gap-x-12 gap-y-8">
                            {tierBooks.map((book) => (
                              <ShelfBookCard
                                key={book.id}
                                book={book}
                                isDragging={draggingBookId === book.id}
                                priority={priorityCoverIds.has(book.id)}
                                onDragStart={handleDragStart}
                                onDragEnd={handleDragEnd}
                                onDetails={openDetailsDrawer}
                              />
                            ))}
                          </div>
                          <div className="arch-oak-ledge" aria-hidden="true" />
                          <div className="px-gutter-lg pt-gutter-md flex flex-wrap items-start justify-start gap-x-12 gap-y-6">
                            {tierBooks.map((book) => {
                              const isArabic = book.language === 'ar'
                              return (
                                <div
                                  key={`${book.id}-meta`}
                                  dir={isArabic ? 'rtl' : 'ltr'}
                                  className={`book-slot-col flex flex-col gap-1 ${
                                    isArabic ? 'lang-ar text-start' : 'lang-latin text-start'
                                  }`}
                                >
                                  <h3 className="font-title text-title-md arch-ink title-clamp-2">
                                    {formatBookTitle(book.title) || 'كتاب بلا عنوان'}
                                  </h3>
                                  <p className="font-body text-body-md arch-ink-muted">
                                    {book.author || 'مؤلف غير معروف'}
                                  </p>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>
                )
              },
            )}
          </div>
        )}
      </main>

      {createOpen ? (
        <div
          className="fixed inset-0 z-50 bg-dark-slate/60 flex items-center justify-center p-gutter-lg"
          onClick={(event) => {
            if (event.target === event.currentTarget) setCreateOpen(false)
          }}
        >
          <form
            onSubmit={handleCreateShelf}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-modal-title"
            className="w-full max-w-lg bg-surface-card border border-surface-container-high rounded-xl p-gutter-xl flex flex-col gap-gutter-lg shadow-2xl"
          >
            <div className="flex items-start justify-between gap-gutter-md">
              <h2 id="create-modal-title" className="font-headline text-title-lg arch-ink">
                إنشاء رف جديد
              </h2>
              <button
                type="button"
                aria-label="إغلاق نافذة إنشاء رف"
                onClick={() => setCreateOpen(false)}
                className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] bg-surface-container hover:bg-primary-container text-on-surface rounded-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <AppIcon name="close" size={24} />
              </button>
            </div>

            <label htmlFor="new-shelf-name" className="font-label text-label-lg arch-ink">
              اسم الرف الجديد
            </label>
            <input
              id="new-shelf-name"
              type="text"
              required
              autoFocus
              value={newShelfName}
              onChange={(event) => setNewShelfName(event.target.value)}
              placeholder="مثال: روايات عربية أو Favorites"
              className="w-full min-h-[52px] px-4 py-3 bg-surface-card border border-surface-container-high rounded-md font-body text-body-lg arch-ink focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-primary"
            />

            <div className="flex flex-wrap items-center justify-end gap-gutter-md">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="arch-outline-btn min-h-[52px] px-gutter-lg py-3 rounded-md font-label text-label-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="arch-teal-btn min-h-[52px] px-gutter-lg py-3 rounded-md font-label text-label-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
              >
                إنشاء الرف
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}
