import { useEffect, useState } from 'react'
import { useLibrary } from '../context/LibraryContext'

export default function MoveToShelfModal() {
  const { moveModalBook, closeMoveModal } = useLibrary()

  useEffect(() => {
    if (!moveModalBook) return undefined
    function onKeyDown(event) {
      if (event.key === 'Escape') closeMoveModal()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [moveModalBook, closeMoveModal])

  if (!moveModalBook) return null

  return <MoveToShelfDialog key={moveModalBook.id} book={moveModalBook} />
}

function MoveToShelfDialog({ book }) {
  const { shelves, closeMoveModal, moveBookToShelf, addShelf } = useLibrary()
  const [newShelfOpen, setNewShelfOpen] = useState(false)
  const [newShelfName, setNewShelfName] = useState('')
  const moveModalBook = book
  const isArabicBook = moveModalBook.language === 'ar'

  async function handleCreateAndMove(event) {
    event.preventDefault()
    const shelf = await addShelf(newShelfName)
    if (shelf) {
      await moveBookToShelf(moveModalBook.id, shelf.id)
      setNewShelfOpen(false)
      setNewShelfName('')
    }
  }

  return (
    <div className="fixed inset-0 bg-on-surface/50 flex items-center justify-center p-gutter-lg z-40">
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        نافذة نقل الكتاب «{moveModalBook.title}» إلى رف مفتوحة.
      </p>

      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="move-modal-title"
        aria-describedby="move-modal-desc"
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-surface-card border-4 border-outline-strong rounded-xl p-gutter-lg flex flex-col gap-gutter-md shadow-2xl"
      >
        <header className="flex items-start justify-between gap-gutter-md pb-gutter-md border-b-2 border-surface-container-high">
          <div className="flex flex-col gap-gutter-xs">
            <h1 id="move-modal-title" className="font-headline text-headline-lg text-on-surface">
              نقل الكتاب إلى رف
            </h1>
            <p id="move-modal-desc" className="font-body text-body-md text-on-surface-muted">
              اختر رفًا أدناه لنقل هذا الكتاب بنقرة واحدة.
            </p>
          </div>
          <button
            type="button"
            aria-label="إغلاق نافذة نقل الكتاب"
            onClick={closeMoveModal}
            className="inline-flex items-center justify-center min-w-[52px] min-h-[52px] bg-surface-container hover:bg-primary-container text-on-surface border-2 border-outline-strong rounded-md shrink-0 transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="material-symbols-outlined" style={{ fontSize: '28px' }} aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="bg-surface-container border-2 border-outline-strong rounded-md p-gutter-md flex items-center gap-gutter-lg">
          <div className="w-20 aspect-[2/3] rounded-sm overflow-hidden border-2 border-outline-strong bg-surface-card shrink-0">
            <img
              src={moveModalBook.cover}
              alt={`غلاف كتاب ${moveModalBook.title}`}
              className="w-full h-full object-cover"
            />
          </div>
          <div
            dir={isArabicBook ? 'rtl' : 'ltr'}
            className={`flex flex-col gap-gutter-xs min-w-0 flex-1 ${isArabicBook ? 'text-right lang-ar' : 'text-left lang-latin'}`}
          >
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-sm bg-badge-latin-bg text-badge-latin-text border-2 border-badge-latin-border font-mono text-mono-badge">
                [{moveModalBook.language.toUpperCase()}]
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-sm bg-badge-epub-bg text-badge-epub-text border border-primary font-mono text-mono-badge">
                {moveModalBook.format}
              </span>
            </div>
            <h2 className="font-headline text-title-lg text-on-surface text-balance">
              {moveModalBook.title}
            </h2>
            <p className="font-body text-body-md text-on-surface-muted">
              {moveModalBook.author} ·{' '}
              <strong className="font-bold text-on-surface">
                {shelves.find((shelf) => String(shelf.id) === String(moveModalBook.shelfId))?.name || 'بدون رف'}
              </strong>
            </p>
          </div>
        </div>

        <div role="radiogroup" aria-label="الأرفف المتاحة" className="flex flex-col gap-gutter-sm">
          {shelves.map((shelf) => {
            const isCurrent = moveModalBook.shelfId === shelf.id
            return (
              <button
                key={shelf.id}
                type="button"
                role="radio"
                aria-checked={isCurrent}
                onClick={() => moveBookToShelf(moveModalBook.id, shelf.id)}
                className={`w-full min-h-[56px] px-gutter-lg py-2.5 rounded-md flex items-center justify-between gap-gutter-md text-start transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong ${
                  isCurrent
                    ? 'bg-primary-container text-on-primary-container border-4 border-primary'
                    : 'bg-surface-card hover:bg-primary-container text-on-surface hover:text-on-primary-container border-2 border-outline-strong'
                }`}
              >
                <span className="flex items-center gap-gutter-md min-w-0">
                  <span
                    className={`w-11 h-11 rounded-sm flex items-center justify-center shrink-0 ${
                      isCurrent ? 'bg-primary text-on-primary' : 'bg-surface-container border border-outline text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                      {shelf.direction === 'rtl' ? 'folder_open' : 'shelves'}
                    </span>
                  </span>
                  <span className="flex flex-col">
                    <span
                      dir={shelf.direction}
                      className={`font-title text-title-md ${shelf.direction === 'rtl' ? 'lang-ar' : 'lang-latin'}`}
                    >
                      {shelf.name}
                    </span>
                    <span className="font-body text-body-md text-on-surface-muted">
                      {isCurrent ? 'الرف الحالي' : 'نقل إلى هذا الرف'}
                    </span>
                  </span>
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 shrink-0 ${
                    isCurrent
                      ? 'px-3 py-1 rounded-sm bg-primary text-on-primary font-label text-label-md'
                      : 'text-primary font-label text-label-md'
                  }`}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                    {isCurrent ? 'check_circle' : 'arrow_forward'}
                  </span>
                  {isCurrent ? 'الحالي' : null}
                </span>
              </button>
            )
          })}

          <button
            type="button"
            onClick={() => setNewShelfOpen(true)}
            className="w-full min-h-[56px] px-gutter-lg py-3 bg-surface-container hover:bg-primary-container text-on-surface border-2 border-dashed border-primary rounded-md flex items-center justify-between gap-gutter-md text-start transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="flex items-center gap-gutter-md">
              <span className="w-11 h-11 rounded-sm bg-primary text-on-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                  create_new_folder
                </span>
              </span>
              <span className="font-title text-title-md text-on-surface">+ رف جديد</span>
            </span>
            <span className="font-label text-label-md text-primary">إنشاء ونقل</span>
          </button>

          {newShelfOpen ? (
            <form
              onSubmit={handleCreateAndMove}
              className="bg-surface-container border-2 border-primary rounded-md p-gutter-md flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm"
            >
              <label htmlFor="inline-shelf-input" className="sr-only">
                اسم الرف الجديد
              </label>
              <input
                id="inline-shelf-input"
                type="text"
                required
                value={newShelfName}
                onChange={(event) => setNewShelfName(event.target.value)}
                placeholder="أدخل اسم الرف الجديد..."
                className="flex-1 min-h-[52px] px-4 py-2 bg-surface-card border-2 border-outline-strong rounded-md font-body text-body-lg text-on-surface focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-primary"
              />
              <button
                type="submit"
                className="min-h-[52px] px-gutter-lg py-2 bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
              >
                إنشاء ونقل
              </button>
            </form>
          ) : null}
        </div>

        <footer className="pt-gutter-sm border-t-2 border-surface-container-high flex flex-wrap items-center justify-between gap-gutter-md">
          <span className="font-body text-body-md text-on-surface-muted">
            استخدم Tab أو مفاتيح الأسهم لاختيار رف
          </span>
          <button
            type="button"
            onClick={closeMoveModal}
            className="min-h-[52px] px-gutter-lg py-3 bg-surface-container hover:bg-primary-container text-on-surface border-2 border-outline-strong rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            إلغاء
          </button>
        </footer>
      </section>
    </div>
  )
}
