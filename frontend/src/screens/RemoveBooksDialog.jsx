import { useEffect, useRef, useState } from 'react'
import AppIcon from '../components/AppIcon'
import { useLibrary } from '../context/LibraryContext'
import { formatBookTitle } from '../utils/bookTitle'
import { useKeyboardNavigation } from '../utils/hof/withKeyboardNavigation'

const actionButton =
  'inline-flex items-center justify-center gap-2 min-h-[52px] px-4 rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 disabled:opacity-60 disabled:cursor-not-allowed'

function formatBookCount(count) {
  if (count === 1) return 'كتاب واحد'
  if (count === 2) return 'كتابين'
  if (count >= 3 && count <= 10) return `${count} كتب`
  return `${count} كتابًا`
}

export default function RemoveBooksDialog() {
  const { removeConfirmBooks, closeRemoveConfirm } = useLibrary()

  if (removeConfirmBooks.length === 0) return null

  return (
    <RemoveBooksDialogPanel
      key={removeConfirmBooks.map((book) => book.id).join('|')}
      books={removeConfirmBooks}
      closeRemoveConfirm={closeRemoveConfirm}
    />
  )
}

function RemoveBooksDialogPanel({ books, closeRemoveConfirm }) {
  const { confirmRemove } = useLibrary()
  const [isRemoving, setIsRemoving] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const panelRef = useRef(null)
  const cancelRef = useRef(null)
  const isBatch = books.length > 1
  const singleBook = isBatch ? null : books[0]

  useKeyboardNavigation({
    enabled: true,
    target: 'window',
    trapFocusRef: panelRef,
    onClose: () => {
      if (!isRemoving) closeRemoveConfirm()
    },
  })

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const previousFocus = document.activeElement
    document.body.style.overflow = 'hidden'
    const focusTimer = window.setTimeout(() => cancelRef.current?.focus(), 0)

    return () => {
      window.clearTimeout(focusTimer)
      document.body.style.overflow = previousOverflow
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus()
      }
    }
  }, [])

  function handleCancel() {
    if (!isRemoving) closeRemoveConfirm()
  }

  async function handleConfirm() {
    if (isRemoving) return
    setIsRemoving(true)
    setStatusMessage('')
    const result = await confirmRemove()
    if (result?.success) return
    setIsRemoving(false)
    setStatusMessage(
      'تعذّرت إزالة الكتب من المكتبة. تحقّق من الاتصال بالخادم المحلي وحاول مرة أخرى.',
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/50 flex items-center justify-center p-gutter-lg"
      onClick={(event) => {
        if (event.target === event.currentTarget) handleCancel()
      }}
    >
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="remove-dialog-title"
        aria-describedby="remove-dialog-desc remove-dialog-note"
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-surface-card border border-surface-container-high rounded-xl p-gutter-lg flex flex-col gap-gutter-md shadow-2xl"
      >
        <header className="flex items-start justify-between gap-gutter-md pb-gutter-md border-b border-surface-container-high">
          <div className="flex items-start gap-gutter-md">
            <span
              aria-hidden="true"
              className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center text-on-surface shrink-0"
            >
              <AppIcon name="warning" size={26} />
            </span>
            <div className="flex flex-col gap-gutter-xs">
              <h2
                id="remove-dialog-title"
                className="font-headline text-headline-lg arch-ink"
              >
                تأكيد الإزالة من المكتبة
              </h2>
              <p
                id="remove-dialog-desc"
                className="font-body text-body-md arch-ink-muted"
              >
                {isBatch
                  ? `سيتم إزالة ${formatBookCount(books.length)} من مكتبتك.`
                  : `سيتم إزالة كتاب «${formatBookTitle(singleBook.title) || 'كتاب بلا عنوان'}» من مكتبتك.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="إغلاق نافذة تأكيد الإزالة"
            disabled={isRemoving}
            onClick={handleCancel}
            className="hc-control-btn inline-flex items-center justify-center min-w-[48px] min-h-[48px] bg-surface-container hover:bg-primary-container text-on-surface border border-surface-container-high rounded-md shrink-0 transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <AppIcon name="close" size={24} />
          </button>
        </header>

        <div className="bg-surface-container border border-surface-container-high rounded-md p-gutter-md flex flex-col gap-gutter-sm">
          <p className="font-label text-label-lg arch-ink">
            {isBatch
              ? `الكتب المحددة (${books.length})`
              : 'الكتاب المحدد للإزالة'}
          </p>
          {isBatch ? (
            <ul className="flex flex-col gap-1.5">
              {books.slice(0, 5).map((book) => (
                <li
                  key={book.id}
                  dir={book.language === 'ar' ? 'rtl' : 'ltr'}
                  className={`font-body text-body-md arch-ink ${
                    book.language === 'ar' ? 'lang-ar' : 'lang-latin'
                  }`}
                >
                  {formatBookTitle(book.title) || 'كتاب بلا عنوان'}
                </li>
              ))}
              {books.length > 5 ? (
                <li className="font-body text-body-md arch-ink-muted">
                  و{books.length - 5} كتب أخرى
                </li>
              ) : null}
            </ul>
          ) : (
            <p
              dir={singleBook.language === 'ar' ? 'rtl' : 'ltr'}
              className={`font-title text-title-md arch-ink ${
                singleBook.language === 'ar' ? 'lang-ar' : 'lang-latin'
              }`}
            >
              {formatBookTitle(singleBook.title) || 'كتاب بلا عنوان'}
            </p>
          )}
        </div>

        <div
          id="remove-dialog-note"
          className="bg-surface-container border border-surface-container-high rounded-md p-gutter-md flex items-start gap-gutter-sm"
        >
          <AppIcon
            name="info"
            size={22}
            className="text-primary shrink-0 mt-0.5"
          />
          <p className="font-body text-body-md arch-ink">
            تُزال هذه الكتب من فهرس المكتبة فقط. لن تُحذف ملفات الكتب الأصلية من
            القرص، ويمكنك إضافتها مرة أخرى لاحقًا.
          </p>
        </div>

        {statusMessage ? (
          <p className="font-body text-body-md arch-ink">{statusMessage}</p>
        ) : null}

        <footer className="pt-gutter-sm border-t border-surface-container-high flex flex-wrap items-center justify-end gap-gutter-md">
          <button
            ref={cancelRef}
            type="button"
            disabled={isRemoving}
            onClick={handleCancel}
            className={`${actionButton} arch-outline-btn focus-visible:outline-primary`}
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={isRemoving}
            aria-busy={isRemoving}
            onClick={handleConfirm}
            className={`${actionButton} bg-[#8f1d1d] text-white hover:bg-[#741616] focus-visible:outline-outline-strong`}
          >
            <AppIcon name="warning" size={20} />
            <span>{isRemoving ? 'جارٍ الإزالة...' : 'إزالة من المكتبة'}</span>
          </button>
        </footer>
      </section>
    </div>
  )
}
