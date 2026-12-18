import { useState } from 'react'
import { Link } from 'react-router-dom'
import BookCard from '../components/BookCard'
import { useLibrary } from '../context/LibraryContext'

const BOOKS_PER_TIER = 5

function chunk(items, size) {
  const result = []
  for (let i = 0; i < items.length; i += size) {
    result.push(items.slice(i, i + size))
  }
  return result
}

function ShelfBookCard({ book, isSelected, isDragging, onSelect, onMove, onDragStart, onDragEnd }) {
  const isArabic = book.language === 'ar'

  return (
    <article
      tabIndex={0}
      draggable
      aria-selected={isSelected}
      data-book-id={book.id}
      data-book-title={book.title}
      onClick={() => onSelect(book.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelect(book.id)
        }
      }}
      onDragStart={(event) => onDragStart(event, book)}
      onDragEnd={onDragEnd}
      className={`book-card-selectable bg-surface-card rounded-md p-gutter-md flex flex-col gap-gutter-sm book-stand-shadow cursor-grab active:cursor-grabbing transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong ${
        isDragging ? 'book-dragging-float' : ''
      } ${
        isSelected
          ? 'border-4 border-primary ring-2 ring-primary-container'
          : 'border-2 border-outline-strong hover:border-primary'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        {isSelected ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-primary text-on-primary font-mono text-mono-badge">
            <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
              check_circle
            </span>
            محدد
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-on-surface-muted" aria-hidden="true">
            <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
              drag_indicator
            </span>
          </span>
        )}
        <span
          className={`inline-flex items-center px-2.5 py-1 rounded-sm border-2 font-mono text-mono-badge ${
            isArabic
              ? 'bg-badge-ar-bg text-badge-ar-text border-badge-ar-border'
              : 'bg-badge-latin-bg text-badge-latin-text border-badge-latin-border'
          }`}
        >
          [{book.language.toUpperCase()}]
        </span>
      </div>

      <div className="w-full aspect-[2/3] rounded-sm overflow-hidden border-2 border-outline-strong bg-surface-container">
        <img
          src={book.cover}
          alt={`غلاف كتاب ${book.title}`}
          className="w-full h-full object-cover pointer-events-none"
          loading="lazy"
        />
      </div>

      <div
        dir={isArabic ? 'rtl' : 'ltr'}
        className={`flex flex-col gap-1 ${isArabic ? 'lang-ar text-right' : 'lang-latin text-left'}`}
      >
        <h3 className="font-title text-title-md text-on-surface text-balance">{book.title}</h3>
        <p className="font-body text-body-md text-on-surface-muted">{book.author}</p>
      </div>

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation()
          onMove(book)
        }}
        className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-4 py-2.5 bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
      >
        <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
          drive_file_move
        </span>
        نقل إلى رف
      </button>
    </article>
  )
}

export default function BookshelfView() {
  const {
    books,
    shelves,
    booksByShelf,
    moveBookToShelf,
    openMoveModal,
    addShelf,
    announcement,
  } = useLibrary()
  const [view, setView] = useState('shelf')
  const [selectedBookId, setSelectedBookId] = useState(null)
  const [draggingBookId, setDraggingBookId] = useState(null)
  const [dragOverShelfId, setDragOverShelfId] = useState(null)
  const [expandedShelves, setExpandedShelves] = useState({})
  const [createOpen, setCreateOpen] = useState(false)
  const [newShelfName, setNewShelfName] = useState('')

  function isShelfExpanded(shelfId) {
    return expandedShelves[shelfId] !== false
  }

  function toggleShelf(shelfId) {
    setExpandedShelves((prev) => ({
      ...prev,
      [shelfId]: !(prev[shelfId] !== false),
    }))
  }

  function handleDragStart(event, book) {
    event.dataTransfer.setData('text/plain', book.id)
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

  const selectedBook = books.find(
    (book) => String(book.id) === String(selectedBookId),
  )

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body antialiased">
      <a
        href="#bookshelf-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-gutter-lg focus:py-3 focus:bg-primary focus:text-on-primary focus:rounded-md focus:font-label focus:text-label-lg focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-outline-strong"
      >
        انتقل إلى الأرفف
      </a>

      <header className="bg-surface-card border-b-2 border-outline-strong sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-page-margin py-gutter-lg flex flex-wrap items-center justify-between gap-gutter-lg">
          <Link
            to="/"
            className="flex items-center gap-gutter-md shrink-0 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <div className="w-12 h-12 rounded-md bg-primary text-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined" style={{ fontSize: '28px' }} aria-hidden="true">
                shelves
              </span>
            </div>
            <div>
              <h1 className="font-headline text-headline-lg text-on-surface lang-latin">
                Folio Bookshelf
              </h1>
              <p className="font-body text-body-md text-on-surface-muted lang-latin">
                نظّم كتبك على أرفف خشبية ميسّرة أو بدّل إلى عرض الشبكة
              </p>
            </div>
          </Link>

          <div className="flex flex-wrap items-center gap-gutter-md">
            <div
              role="group"
              aria-label="طريقة عرض المكتبة"
              className="inline-flex items-center p-1 bg-surface-container border-2 border-outline-strong rounded-md gap-1"
            >
              <button
                type="button"
                aria-pressed={view === 'shelf'}
                onClick={() => setView('shelf')}
                className={`inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-5 py-2.5 rounded-sm font-label text-label-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong ${
                  view === 'shelf'
                    ? 'bg-primary text-on-primary'
                    : 'bg-transparent hover:bg-primary-container text-on-surface hover:text-on-primary-container'
                }`}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                  shelves
                </span>
                عرض الأرفف
              </button>
              <button
                type="button"
                aria-pressed={view === 'grid'}
                onClick={() => setView('grid')}
                className={`inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-5 py-2.5 rounded-sm font-label text-label-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  view === 'grid'
                    ? 'bg-primary text-on-primary'
                    : 'bg-transparent hover:bg-primary-container text-on-surface hover:text-on-primary-container'
                }`}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                  grid_view
                </span>
                عرض الشبكة
              </button>
            </div>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-lg py-3 bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-lg shrink-0 transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                playlist_add
              </span>
              + رف جديد
            </button>
          </div>
        </div>
      </header>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {selectedBook
          ? `تم تحديد كتاب ${selectedBook.title}. استخدم زر نقل إلى رف أو اسحب الكتاب.`
          : announcement}
      </div>

      <main id="bookshelf-main" className="max-w-[1360px] mx-auto px-page-margin py-section">
        <div className="mb-gutter-xl bg-surface-card border-2 border-outline rounded-md px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <span
              className="material-symbols-outlined text-primary shrink-0"
              style={{ fontSize: '26px' }}
              aria-hidden="true"
            >
              accessibility_new
            </span>
            <p className="font-body text-body-md text-on-surface">
              اسحب أي كتاب إلى رف، أو حدّد كتابًا ثم اضغط{' '}
              <strong className="font-bold">نقل إلى رف</strong> للتحكم بلوحة المفاتيح.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-sm bg-primary-container text-on-primary-container border border-outline font-mono text-mono-badge tabular-nums">
            {books.length} كتابًا · {shelves.length} أرفف
          </span>
        </div>

        {view === 'shelf' ? (
          <div className="flex flex-col gap-section">
            {shelves.map((shelf) => {
              const shelfBooks = booksByShelf(shelf.id)
              const tiers = chunk(shelfBooks, BOOKS_PER_TIER)
              const expanded = isShelfExpanded(shelf.id)
              const visibleTiers = expanded ? tiers : tiers.slice(0, 1)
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
                  <div className="flex flex-wrap items-center justify-between gap-gutter-md mb-gutter-lg">
                    <div className="flex flex-wrap items-center gap-gutter-md">
                      <h2
                        id={`shelf-${shelf.id}-heading`}
                        dir={shelf.direction}
                        className={`font-headline text-title-lg text-on-surface ${isArabicShelf ? 'lang-ar' : 'lang-latin'}`}
                      >
                        {shelf.name}
                      </h2>
                      <span className="inline-flex items-center justify-center px-3 py-1 rounded-sm bg-primary-container text-on-primary-container border border-outline font-mono text-mono-badge tabular-nums">
                        {shelfBooks.length} كتب
                      </span>
                      {tiers.length > 1 ? (
                        <span className="inline-flex items-center justify-center px-3 py-1 rounded-sm bg-surface-container text-on-surface border border-outline font-mono text-mono-badge tabular-nums">
                          {tiers.length} طوابق · {BOOKS_PER_TIER} لكل صف
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      {isDropActive ? (
                        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-sm bg-primary-container text-on-primary-container border border-primary font-label text-label-md">
                          <span
                            className="material-symbols-outlined text-primary"
                            style={{ fontSize: '20px' }}
                            aria-hidden="true"
                          >
                            arrow_downward
                          </span>
                          منطقة إفلات نشطة
                        </span>
                      ) : null}

                      {tiers.length > 1 ? (
                        <button
                          type="button"
                          aria-expanded={expanded}
                          aria-controls={`shelf-${shelf.id}-tiers`}
                          onClick={() => toggleShelf(shelf.id)}
                          className="inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-lg py-2.5 bg-surface-container hover:bg-primary-container text-on-surface hover:text-on-primary-container border-2 border-outline-strong rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <span
                            className="material-symbols-outlined"
                            style={{ fontSize: '24px' }}
                            aria-hidden="true"
                          >
                            {expanded ? 'unfold_less' : 'unfold_more'}
                          </span>
                          {expanded ? 'طيّ الرف' : 'توسيع الرف'}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div
                    id={`shelf-${shelf.id}-tiers`}
                    className={`flex flex-col gap-gutter-xl px-gutter-lg pt-gutter-lg pb-4 rounded-md ${
                      isDropActive
                        ? 'bg-primary-container/75 border-4 border-dashed border-primary shelf-drop-glow'
                        : ''
                    }`}
                  >
                    {shelfBooks.length === 0 ? (
                      <div className="bg-surface-container/60 border-2 border-dashed border-outline rounded-md p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm min-h-[220px]">
                        <span
                          className="material-symbols-outlined text-outline"
                          style={{ fontSize: '36px' }}
                          aria-hidden="true"
                        >
                          auto_stories
                        </span>
                        <p className="font-title text-title-md text-on-surface-muted">
                          لا توجد كتب على هذا الرف بعد
                        </p>
                        <p className="font-body text-body-md text-on-surface-muted">
                          اسحب كتابًا هنا أو استخدم زر «نقل إلى رف».
                        </p>
                      </div>
                    ) : (
                      visibleTiers.map((tierBooks, tierIndex) => (
                        <div key={`${shelf.id}-tier-${tierIndex}`} className="flex flex-col">
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-gutter-lg items-end">
                            {tierBooks.map((book) => (
                              <ShelfBookCard
                                key={book.id}
                                book={book}
                                isSelected={selectedBookId === book.id}
                                isDragging={draggingBookId === book.id}
                                onSelect={(bookId) =>
                                  setSelectedBookId((prev) => (prev === bookId ? null : bookId))
                                }
                                onMove={openMoveModal}
                                onDragStart={handleDragStart}
                                onDragEnd={handleDragEnd}
                              />
                            ))}
                          </div>
                          <div className="wooden-shelf-plank w-full" aria-hidden="true" />
                        </div>
                      ))
                    )}
                  </div>
                </section>
              )
            })}
          </div>
        ) : (
          <section aria-label="عرض شبكة المكتبة">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch">
              {books.map((book) => (
                <BookCard key={book.id} book={book} forceGrid />
              ))}
            </div>
          </section>
        )}
      </main>

      {createOpen ? (
        <div className="fixed inset-0 z-50 bg-dark-slate/70 flex items-center justify-center p-gutter-lg">
          <form
            onSubmit={handleCreateShelf}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-modal-title"
            className="w-full max-w-lg bg-surface-card border-4 border-outline-strong rounded-md p-gutter-xl flex flex-col gap-gutter-lg"
          >
            <div className="flex items-start justify-between gap-gutter-md">
              <h2 id="create-modal-title" className="font-headline text-title-lg text-on-surface">
                إنشاء رف جديد
              </h2>
              <button
                type="button"
                aria-label="إغلاق نافذة إنشاء رف"
                onClick={() => setCreateOpen(false)}
                className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] bg-surface-container hover:bg-primary-container text-on-surface border-2 border-outline-strong rounded-md focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <label htmlFor="new-shelf-name" className="font-label text-label-lg text-on-surface">
              اسم الرف الجديد
            </label>
            <input
              id="new-shelf-name"
              type="text"
              required
              value={newShelfName}
              onChange={(event) => setNewShelfName(event.target.value)}
              placeholder="مثال: روايات عربية أو Favorites"
              className="w-full min-h-[52px] px-4 py-3 bg-surface-card border-2 border-outline-strong rounded-md font-body text-body-lg text-on-surface focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-primary"
            />

            <div className="flex flex-wrap items-center justify-end gap-gutter-md">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[52px] px-gutter-lg py-3 bg-surface-container hover:bg-primary-container text-on-surface border-2 border-outline-strong rounded-md font-label text-label-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="min-h-[52px] px-gutter-lg py-3 bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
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
