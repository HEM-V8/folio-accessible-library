import { useRef, useState } from 'react'
import { useLibrary } from '../../context/LibraryContext'
import { scanFolders, uploadBooks } from '../../services/api'
import { useKeyboardNavigation } from '../../utils/hof/withKeyboardNavigation'

const focusRing =
  'focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary'
const largeActionClass =
  'inline-flex items-center justify-center gap-gutter-sm min-h-[56px] px-gutter-md py-3 rounded-lg font-label text-label-lg text-center transition-colors disabled:opacity-60 disabled:cursor-wait'
const SUPPORTED_BOOK_EXTENSIONS = new Set(['epub', 'pdf'])

function isSupportedBookFile(file) {
  const name = typeof file?.name === 'string' ? file.name.toLowerCase() : ''
  const extension = name.includes('.') ? name.split('.').pop() : ''
  return SUPPORTED_BOOK_EXTENSIONS.has(extension)
}

function emptyUploadResult(message) {
  return {
    success: false,
    uploaded: 0,
    scanned: 0,
    added: 0,
    duplicatesSkipped: 0,
    duplicates: 0,
    found: 0,
    ready: 0,
    errors: [message],
    books: [],
    book: null,
    offline: false,
  }
}

export default function ScanFoldersModal() {
  const { isScanModalOpen, closeScanModal, announce, refreshLibrary } = useLibrary()
  const [selectedFolders, setSelectedFolders] = useState([])
  const [folderInput, setFolderInput] = useState('')
  const [showManualInput, setShowManualInput] = useState(false)
  const [isScanning, setIsScanning] = useState(false)
  const [isBrowsing, setIsBrowsing] = useState(false)
  const [operation, setOperation] = useState('scan')
  const [result, setResult] = useState(null)
  const inputRef = useRef(null)
  const panelRef = useRef(null)
  const bookFileInputRef = useRef(null)
  const folderFileInputRef = useRef(null)
  const requestIdRef = useRef(0)

  useKeyboardNavigation({
    enabled: isScanModalOpen,
    target: 'window',
    trapFocusRef: panelRef,
    onClose: () => {
      requestIdRef.current += 1
      setIsScanning(false)
      setIsBrowsing(false)
      setResult(null)
      closeScanModal()
    },
  })

  if (!isScanModalOpen) return null

  const isUploadAction = operation === 'upload'
  const errors = Array.isArray(result?.errors) ? result.errors : []
  const hasErrors = errors.length > 0
  const isFinished = Boolean(result && !isScanning)
  const hasNativeFolderPicker = Boolean(
    typeof window !== 'undefined' && window.electronAPI?.selectFolders,
  )
  const scannedCount = Number(result?.scanned ?? result?.uploaded ?? 0) || 0
  const foundCount = Number(result?.found ?? 0) || 0
  const duplicatesCount =
    Number(result?.duplicatesSkipped ?? result?.duplicates ?? 0) || 0
  const readyCount = Number(result?.ready ?? result?.added ?? 0) || 0

  function mergeFolders(paths) {
    const candidates = (Array.isArray(paths) ? paths : [])
      .filter((folder) => typeof folder === 'string')
      .map((folder) => folder.trim())
      .filter(Boolean)
    if (candidates.length === 0) return false
    const newFolders = [
      ...new Set(candidates.filter((folder) => !selectedFolders.includes(folder))),
    ]
    if (newFolders.length === 0) {
      announce('جميع المجلدات المختارة مضافة مسبقًا.')
      return false
    }
    setSelectedFolders((prev) => [
      ...prev,
      ...newFolders.filter((folder) => !prev.includes(folder)),
    ])
    setResult(null)
    announce(`تمت إضافة ${newFolders.length} مجلد إلى قائمة الفحص.`)
    return true
  }

  async function handleBrowseFolders() {
    if (isScanning || isBrowsing) return
    if (!hasNativeFolderPicker) {
      folderFileInputRef.current?.click()
      return
    }
    setIsBrowsing(true)
    try {
      const folders = await window.electronAPI.selectFolders()
      if (Array.isArray(folders) && folders.length > 0) {
        mergeFolders(folders)
      } else {
        announce('لم يتم اختيار أي مجلد.')
      }
    } catch (error) {
      console.error('[scan] native folder picker failed:', error)
      announce('تعذّر فتح منتقي المجلدات. يمكنك استخدام الإدخال اليدوي في الأسفل.')
    } finally {
      setIsBrowsing(false)
    }
  }

  async function uploadSelectedFiles(files, skippedCount = 0) {
    if (isScanning) return
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    setOperation('upload')
    setIsScanning(true)
    setResult(null)
    announce('جارٍ رفع وفهرسة الملفات المختارة.')
    const summary = await uploadBooks(files)
    if (skippedCount > 0) {
      summary.errors = [
        ...(Array.isArray(summary.errors) ? summary.errors : []),
        `تم تجاهل ${skippedCount} ملفًا غير مدعوم؛ يُقبل EPUB و PDF فقط.`,
      ]
    }
    if (summary.added > 0 || (Array.isArray(summary.books) && summary.books.length > 0)) {
      await refreshLibrary()
    }
    if (requestIdRef.current !== requestId) return
    setIsScanning(false)
    setResult(summary)
    if (summary.errors.length > 0) {
      announce(
        summary.added > 0
          ? `تمت إضافة ${summary.added} كتاب، مع ملاحظات: ${summary.errors[0]}`
          : `تعذّر إكمال إضافة الكتب: ${summary.errors[0]}`,
      )
    } else if (summary.added > 0) {
      announce(
        summary.duplicatesSkipped > 0
          ? `تمت إضافة ${summary.added} كتاب، وتخطي ${summary.duplicatesSkipped} تكرار.`
          : `تمت إضافة ${summary.added} كتاب إلى المكتبة.`,
      )
    } else if (summary.duplicatesSkipped > 0) {
      announce(
        `الكتب المختارة موجودة مسبقًا؛ تم تخطي ${summary.duplicatesSkipped} تكرار.`,
      )
    } else {
      announce('لم تتم إضافة أي كتب.')
    }
  }

  async function handleBookFilesSelected(event) {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (files.length === 0) return
    const supported = files.filter(isSupportedBookFile)
    const skipped = files.length - supported.length
    if (supported.length === 0) {
      const summary = emptyUploadResult('يرجى اختيار ملف EPUB أو PDF صالح.')
      setOperation('upload')
      setResult(summary)
      announce(summary.errors[0])
      return
    }
    await uploadSelectedFiles(supported, skipped)
  }

  async function handleFolderDirectorySelected(event) {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (files.length === 0) {
      announce('لم يتم اختيار أي مجلد.')
      return
    }
    const supported = files.filter(isSupportedBookFile)
    const skipped = files.length - supported.length
    if (supported.length === 0) {
      const summary = emptyUploadResult(
        'لم يتم العثور على ملفات EPUB أو PDF داخل المجلد المختار.',
      )
      setOperation('upload')
      setResult(summary)
      announce(summary.errors[0])
      return
    }
    await uploadSelectedFiles(supported, skipped)
  }

  function handleAddFolders(event) {
    event.preventDefault()
    const candidates = folderInput
      .split(/[\n,]+/)
      .map((folder) => folder.trim())
      .filter(Boolean)
    if (candidates.length === 0) {
      announce('أدخل مسار مجلد أولًا.')
      inputRef.current?.focus()
      return
    }
    mergeFolders(candidates)
    setFolderInput('')
  }

  function removeFolder(folder) {
    setSelectedFolders((prev) => prev.filter((item) => item !== folder))
    setResult(null)
    announce(`تمت إزالة المجلد ${folder} من قائمة الفحص.`)
  }

  async function handleScan() {
    if (isScanning) return
    setOperation('scan')
    if (selectedFolders.length === 0) {
      setResult({
        scanned: 0,
        added: 0,
        duplicatesSkipped: 0,
        found: 0,
        duplicates: 0,
        ready: 0,
        errors: ['أضف مجلدًا واحدًا على الأقل قبل بدء الفحص.'],
        offline: false,
      })
      announce(
        showManualInput
          ? 'أضف مجلدًا واحدًا على الأقل قبل بدء الفحص.'
          : 'أضف مجلدًا واحدًا على الأقل قبل بدء الفحص. استخدم زر اختيار مجلد كامل أو الإدخال اليدوي للمتقدمين.',
      )
      if (showManualInput) inputRef.current?.focus()
      return
    }
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    setIsScanning(true)
    setResult(null)
    announce('جارٍ فحص المجلدات المختارة بحثًا عن الكتب الإلكترونية.')
    const summary = await scanFolders(selectedFolders)
    if (summary.scanned > 0 || summary.added > 0) {
      await refreshLibrary()
    }
    if (requestIdRef.current !== requestId) return
    setIsScanning(false)
    setResult(summary)
    if (summary.errors.length > 0) {
      announce(
        summary.added > 0
          ? `تمت إضافة ${summary.added} كتاب، مع ملاحظات: ${summary.errors[0]}`
          : `تعذّر إكمال الفحص: ${summary.errors[0]}`,
      )
    } else if (summary.added > 0) {
      announce(
        `اكتمل الفحص. تمت إضافة ${summary.added} كتاب، وتخطي ${summary.duplicatesSkipped} تكرار.`,
      )
    } else {
      announce('اكتمل الفحص. لم يتم العثور على كتب جديدة.')
    }
  }

  function toggleManualInput() {
    const next = !showManualInput
    setShowManualInput(next)
    if (next) requestAnimationFrame(() => inputRef.current?.focus())
  }

  function handleClose() {
    requestIdRef.current += 1
    setIsScanning(false)
    setIsBrowsing(false)
    setResult(null)
    closeScanModal()
    announce('تم إغلاق نافذة إضافة الكتب.')
  }

  const statusLabel = isScanning
    ? isUploadAction
      ? 'جارٍ رفع وفهرسة الملفات المختارة...'
      : 'جارٍ فحص المجلدات المختارة...'
    : isFinished
      ? hasErrors
        ? isUploadAction
          ? 'انتهت الإضافة مع ملاحظات'
          : 'انتهى الفحص مع ملاحظات'
        : isUploadAction
          ? 'اكتملت الإضافة — الكتب جاهزة للمكتبة'
          : 'اكتمل الفحص — تم التحقق من جميع الملفات'
      : 'جاهز للإضافة'

  const progressDetail = isScanning
    ? isUploadAction
      ? 'جارٍ رفع وفهرسة الملفات...'
      : 'جارٍ الفحص...'
    : result
      ? `${scannedCount} ملفًا (${foundCount} كتابًا)`
      : '0 ملفًا'

  return (
    <div
      className="arch-modal-backdrop fixed inset-0 flex items-center justify-center p-gutter-lg z-40"
      role="presentation"
    >
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="scan-modal-title"
        aria-describedby="scan-modal-desc"
        className="arch-modal-card w-full max-w-2xl max-h-[92vh] overflow-y-auto p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg"
      >
        <header className="flex items-start justify-between gap-gutter-md pb-gutter-md border-b border-surface-container-high">
          <div className="flex flex-col gap-1">
            <h1 id="scan-modal-title" className="font-headline text-headline-lg arch-ink">
              إضافة كتب من جهازك
            </h1>
            <p id="scan-modal-desc" className="font-body text-body-md arch-muted text-pretty">
              اختر كتابًا أو مجلدًا كاملًا مباشرة من جهازك. لا حاجة لكتابة أي مسار،
              وتبقى ملفاتك الأصلية آمنة في مكانها.
            </p>
          </div>
          <button
            type="button"
            aria-label="إغلاق نافذة إضافة الكتب"
            onClick={handleClose}
            className={`arch-outline-btn inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-full shrink-0 transition-colors ${focusRing}`}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <section aria-label="اختيار الكتب أو المجلدات" className="flex flex-col gap-gutter-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <button
              type="button"
              onClick={() => bookFileInputRef.current?.click()}
              disabled={isScanning}
              className={`arch-teal-btn ${largeActionClass} ${focusRing}`}
            >
              <span aria-hidden="true" className="text-[24px] leading-none">
                📄
              </span>
              <span>اختيار كتاب واحد (PDF / EPUB)</span>
            </button>
            <button
              type="button"
              onClick={handleBrowseFolders}
              disabled={isScanning || isBrowsing}
              aria-busy={isBrowsing}
              className={`arch-tinted-btn ${largeActionClass} ${focusRing}`}
            >
              <span aria-hidden="true" className="text-[24px] leading-none">
                📁
              </span>
              <span>
                {isBrowsing ? 'جارٍ فتح منتقي المجلدات...' : 'اختيار مجلد كامل'}
              </span>
            </button>
          </div>

          <input
            ref={bookFileInputRef}
            type="file"
            accept=".pdf,.epub"
            multiple
            hidden
            aria-hidden="true"
            tabIndex={-1}
            onChange={handleBookFilesSelected}
          />
          <input
            ref={folderFileInputRef}
            type="file"
            multiple
            webkitdirectory=""
            directory=""
            hidden
            aria-hidden="true"
            tabIndex={-1}
            onChange={handleFolderDirectorySelected}
          />

          <p className="font-body text-body-md arch-muted text-pretty">
            زر الكتاب يرفع الكتاب ويفهرسه فورًا. زر المجلد يضيف كتب EPUB و PDF من
            المجلد المختار مباشرةً.
          </p>
        </section>

        {selectedFolders.length > 0 ? (
          <section className="flex flex-wrap items-center gap-2" aria-label="المجلدات المختارة">
            <span className="font-label text-label-md arch-muted">المجلدات المختارة:</span>
            {selectedFolders.map((folder) => (
              <span
                key={folder}
                dir="ltr"
                className="arch-outline-btn inline-flex items-center gap-1.5 ps-3 rounded-full font-mono text-mono-badge max-w-full"
              >
                <span className="material-symbols-outlined arch-teal-text shrink-0" style={{ fontSize: '16px' }} aria-hidden="true">
                  folder
                </span>
                <span className="break-all">{folder}</span>
                <button
                  type="button"
                  aria-label={`إزالة المجلد ${folder}`}
                  onClick={() => removeFolder(folder)}
                  className={`inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-full shrink-0 transition-colors hover:bg-surface-container ${focusRing}`}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                    close
                  </span>
                </button>
              </span>
            ))}
          </section>
        ) : null}

        <section
          aria-label="تقدم العملية"
          className="arch-soft-panel p-gutter-md flex flex-col gap-gutter-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <span className="font-title text-title-md arch-ink flex items-center gap-2">
              <span
                className={`material-symbols-outlined ${
                  isFinished && hasErrors ? 'arch-amber-text' : 'arch-teal-text'
                }`}
                style={{ fontSize: '20px' }}
                aria-hidden="true"
              >
                {isFinished
                  ? hasErrors
                    ? 'warning'
                    : 'check_circle'
                  : isScanning
                    ? 'sync'
                    : 'folder'}
              </span>
              <span>{statusLabel}</span>
            </span>
            <span className="font-mono text-mono-badge arch-muted tabular-nums">
              {progressDetail}
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="تقدم إضافة الكتب"
            aria-busy={isScanning}
            aria-valuenow={isScanning ? undefined : result ? 100 : 0}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuetext={isScanning ? 'جارٍ رفع وفهرسة الملفات' : result ? 'اكتملت العملية' : 'لم تبدأ العملية'}
            className="w-full h-2 bg-surface-card rounded-full overflow-hidden"
          >
            <div
              className={`h-full rounded-full transition-all duration-surface-enter ${
                isScanning
                  ? 'w-1/2 arch-progress-fill animate-pulse'
                  : isFinished && !hasErrors
                    ? 'w-full arch-progress-fill'
                    : isFinished
                      ? 'w-full arch-amber-fill'
                      : 'w-0 arch-progress-fill'
              }`}
            />
          </div>
        </section>

        <section
          aria-label="ملخص نتائج الإضافة"
          className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md"
        >
          <div className="arch-stat-card flex flex-col items-center text-center gap-1 p-gutter-md">
            <span className="font-display text-display-lg arch-ink tabular-nums">
              {result ? foundCount : 0}
            </span>
            <span className="font-label text-label-md arch-muted">كتب تم العثور عليها</span>
          </div>
          <div className="arch-stat-card flex flex-col items-center text-center gap-1 p-gutter-md">
            <span className="font-display text-display-lg arch-ink tabular-nums">
              {result ? duplicatesCount : 0}
            </span>
            <span className="font-label text-label-md arch-muted">
              تكرارات متخطاة <span dir="ltr" className="whitespace-nowrap">(SHA-256)</span>
            </span>
          </div>
          <div className="arch-stat-ready flex flex-col items-center text-center gap-1 p-gutter-md">
            <span className="font-display text-display-lg arch-teal-text tabular-nums">
              {result ? readyCount : 0}
            </span>
            <span className="font-label text-label-md arch-teal-text">جاهز للقراءة</span>
          </div>
        </section>

        {hasErrors ? (
          <div
            role="alert"
            className="arch-alert rounded-md p-gutter-md flex flex-col gap-gutter-xs"
          >
            <span className="font-title text-title-md flex items-center gap-2">
              <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                warning
              </span>
              {isUploadAction ? 'ملاحظات الإضافة' : 'ملاحظات الفحص'}
            </span>
            <ul className="list-disc ps-6 flex flex-col gap-gutter-xs">
              {errors.map((error, index) => (
                <li
                  key={`${index}-${error}`}
                  dir="auto"
                  className="font-body text-body-md arch-ink break-words"
                >
                  {error}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <p role="status" aria-live="polite" className="sr-only">
          {isFinished ? 'اكتملت العملية وتم تحديث المكتبة.' : ''}
        </p>

        <div className="pt-gutter-xs border-t border-surface-container-high flex flex-col gap-gutter-sm">
          <button
            type="button"
            aria-expanded={showManualInput}
            aria-controls="scan-manual-path-panel"
            onClick={toggleManualInput}
            className={`self-start inline-flex items-center justify-center gap-1.5 min-h-[48px] px-2 rounded-md font-label text-label-md arch-muted hover:arch-ink transition-colors ${focusRing}`}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
              {showManualInput ? 'expand_less' : 'expand_more'}
            </span>
            <span>إدخال مسار يدوياً (للمتقدمين)</span>
          </button>

          {showManualInput ? (
            <div id="scan-manual-path-panel" className="flex flex-col gap-gutter-sm">
              <p className="font-body text-body-md arch-muted">
                أدخل مسار مجلد على الجهاز لفحصه بحثًا عن كتب EPUB و PDF:
              </p>
              <form onSubmit={handleAddFolders} className="flex flex-col sm:flex-row gap-gutter-sm">
                <label htmlFor="scan-folder-path" className="sr-only">
                  مسار المجلد على الجهاز
                </label>
                <input
                  id="scan-folder-path"
                  ref={inputRef}
                  type="text"
                  dir="ltr"
                  value={folderInput}
                  onChange={(event) => setFolderInput(event.target.value)}
                  placeholder="/home/user/Documents/Books"
                  autoComplete="off"
                  spellCheck="false"
                  className={`arch-input flex-1 min-w-0 min-h-[48px] px-gutter-md rounded-md font-mono text-body-md ${focusRing}`}
                />
                <button
                  type="submit"
                  className={`arch-outline-btn inline-flex items-center justify-center gap-1.5 min-h-[48px] px-5 rounded-md font-label text-label-md whitespace-nowrap transition-colors ${focusRing}`}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
                    add
                  </span>
                  إضافة مجلد
                </button>
              </form>
            </div>
          ) : null}
        </div>

        <footer className="pt-gutter-xs flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-gutter-sm">
          <button
            type="button"
            onClick={handleClose}
            className={`arch-outline-btn inline-flex items-center justify-center min-h-[48px] px-6 rounded-md font-label text-label-md transition-colors ${focusRing}`}
          >
            إغلاق / تم
          </button>
          <button
            type="button"
            onClick={handleScan}
            disabled={isScanning}
            className={`arch-teal-btn inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-md font-label text-label-md transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${focusRing}`}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
              {isScanning ? 'sync' : 'play_arrow'}
            </span>
            {isScanning
              ? isUploadAction
                ? 'جارٍ العمل...'
                : 'جارٍ الفحص...'
              : 'بدء الفحص'}
          </button>
        </footer>
      </section>
    </div>
  )
}
