import AppIcon from './AppIcon'
import { useLibrary } from '../context/LibraryContext'

const actionButton =
  'inline-flex items-center justify-center gap-2 min-h-[52px] min-w-[48px] px-4 rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2'

function formatSelectedCount(count) {
  if (count === 1) return 'كتاب واحد محدد'
  if (count === 2) return 'كتابان محددان'
  if (count >= 3 && count <= 10) return `${count} كتب محددة`
  return `${count} كتابًا محددًا`
}

export default function FloatingActionBar() {
  const {
    selectedCount,
    selectedBooks,
    openMoveModal,
    openRemoveConfirm,
    exitSelectionMode,
    announce,
  } = useLibrary()

  if (selectedCount === 0) return null

  function handleCancelSelection() {
    announce('تم إلغاء تحديد الكتب وإنهاء وضع التحديد.')
    exitSelectionMode()
  }

  return (
    <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 pointer-events-none">
      <section
        aria-label="إجراءات الكتب المحددة"
        className="pointer-events-auto w-full max-w-3xl bg-surface-card border-2 border-primary rounded-2xl shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"
      >
        <p className="font-label text-label-lg arch-ink">
          {formatSelectedCount(selectedCount)}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openMoveModal(selectedBooks)}
            className={`${actionButton} arch-teal-btn focus-visible:outline-outline-strong`}
          >
            <AppIcon name="swap_horiz" size={20} />
            <span>نقل إلى رف</span>
          </button>

          <button
            type="button"
            onClick={() => openRemoveConfirm(selectedBooks)}
            className={`${actionButton} arch-outline-btn focus-visible:outline-primary`}
          >
            <AppIcon name="warning" size={20} />
            <span>إزالة من المكتبة</span>
          </button>

          <button
            type="button"
            onClick={handleCancelSelection}
            className={`${actionButton} arch-outline-btn focus-visible:outline-primary`}
          >
            <AppIcon name="close" size={20} />
            <span>إلغاء التحديد</span>
          </button>
        </div>
      </section>
    </div>
  )
}
