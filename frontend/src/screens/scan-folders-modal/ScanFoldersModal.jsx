import { useEffect, useRef, useState } from 'react'
import { useLibrary } from '../../context/LibraryContext'
import { scanFolders } from '../../services/api'

const focusRing =
  'focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary'

export default function ScanFoldersModal() {
  const { isScanModalOpen, closeScanModal, announce, refreshLibrary } = useLibrary()
  const [selectedFolders, setSelectedFolders] = useState([])
  const [folderInput, setFolderInput] = useState('')
  const [isScanning, setIsScanning] = useState(false)
  const [isBrowsing, setIsBrowsing] = useState(false)
  const [result, setResult] = useState(null)
  const inputRef = useRef(null)
  const requestIdRef = useRef(0)

  useEffect(() => {
    if (!isScanModalOpen) return undefined
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        requestIdRef.current += 1
        setIsScanning(false)
        setResult(null)
        closeScanModal()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isScanModalOpen, closeScanModal])

  if (!isScanModalOpen) return null

  const errors = result?.errors ?? []
  const hasErrors = errors.length > 0
  const isFinished = Boolean(result && !isScanning)
  const hasNativeFolderPicker = Boolean(
    typeof window !== 'undefined' && window.electronAPI?.selectFolders,
  )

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
    if (!window.electronAPI?.selectFolders) return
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
      announce('تعذّر فتح منتقي المجلدات. أدخل المسار يدويًا.')
    } finally {
      setIsBrowsing(false)
    }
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
      announce('أضف مجلدًا واحدًا على الأقل قبل بدء الفحص.')
      inputRef.current?.focus()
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

  function handleClose() {
    requestIdRef.current += 1
    setIsScanning(false)
    setResult(null)
    closeScanModal()
    announce('تم إغلاق نافذة الفحص.')
  }

  const statusLabel = isScanning
    ? 'جارٍ فحص المجلدات المختارة...'
    : isFinished
      ? hasErrors
        ? 'انتهى الفحص مع ملاحظات'
        : 'اكتمل الفحص — تم التحقق من جميع الملفات'
      : 'جاهز للفحص'

  return (
    <div
      className="fixed inset-0 bg-on-surface/50 flex items-center justify-center p-gutter-lg z-40"
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="scan-modal-title"
        aria-describedby="scan-modal-desc"
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-surface-card border-2 border-outline-strong rounded-xl p-gutter-lg flex flex-col gap-gutter-md shadow-2xl"
      >
        <header className="flex items-start justify-between gap-gutter-md pb-gutter-sm border-b-2 border-surface-container-high">
          <div className="flex flex-col gap-gutter-xs">
            <h1
              id="scan-modal-title"
              className="font-display text-display-lg-mobile text-on-surface"
            >
              فحص مجلدات الحاسوب بحثًا عن الكتب
            </h1>
            <p id="scan-modal-desc" className="font-body text-body-lg text-on-surface-muted text-pretty">
              أدخل مسارات المجلدات على جهازك. ستبقى ملفاتك الأصلية بأمان في مكانها.
            </p>
          </div>
          <button
            type="button"
            aria-label="إغلاق نافذة فحص المجلدات"
            onClick={handleClose}
            className="inline-flex items-center justify-center min-w-[52px] min-h-[52px] bg-surface-container hover:bg-primary-container text-on-surface border-2 border-outline-strong rounded-md shrink-0 transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="material-symbols-outlined" style={{ fontSize: '28px' }} aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="flex flex-col gap-gutter-sm">
          {hasNativeFolderPicker ? (
            <button
              type="button"
              onClick={handleBrowseFolders}
              disabled={isBrowsing}
              aria-busy={isBrowsing}
              className="hc-primary-btn w-full min-h-[104px] p-gutter-md bg-on-surface hover:bg-primary-hover disabled:opacity-70 disabled:cursor-wait text-surface border-4 border-outline-strong rounded-lg flex flex-col sm:flex-row items-center justify-center gap-gutter-md text-center sm:text-start transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
            >
              <div className="w-16 h-16 rounded-md bg-surface-card text-on-surface flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined" style={{ fontSize: '36px' }} aria-hidden="true">
                  {isBrowsing ? 'hourglass_top' : 'folder_open'}
                </span>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-lg">
                  استعراض المجلدات / Browse Folders
                </span>
                <span className="font-body text-body-md">
                  {isBrowsing
                    ? 'جارٍ فتح منتقي مجلدات النظام...'
                    : 'افتح منتقي مجلدات النظام واختر مجلدًا أو أكثر لإضافته مباشرة إلى الفحص'}
                </span>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => inputRef.current?.focus()}
              className="w-full min-h-[104px] p-gutter-md bg-primary-container hover:bg-surface-container border-2 border-dashed border-primary rounded-lg flex flex-col sm:flex-row items-center justify-center gap-gutter-md text-center sm:text-start transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
            >
              <div className="w-16 h-16 rounded-md bg-primary text-on-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined" style={{ fontSize: '36px' }} aria-hidden="true">
                  folder_open
                </span>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-lg text-on-primary-container">
                  اختيار المجلدات
                </span>
                <span className="font-body text-body-md text-on-primary-container">
                  أدخل مسار المجلد في الحقل أدناه ثم أضفه إلى قائمة الفحص (EPUB أو PDF)
                </span>
              </div>
            </button>
          )}

          {hasNativeFolderPicker ? (
            <p className="font-label text-label-md text-on-surface-muted">
              أو أدخل المسار يدويًا:
            </p>
          ) : null}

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
              className={`flex-1 min-w-0 min-h-[56px] px-gutter-md bg-surface-card border-2 border-outline-strong rounded-md font-mono text-body-md text-on-surface placeholder:text-on-surface-muted ${focusRing}`}
            />
            <button
              type="submit"
              className={`min-h-[56px] px-gutter-lg bg-surface-container hover:bg-primary-container text-on-surface border-2 border-outline-strong rounded-md font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs whitespace-nowrap transition-colors duration-state-change ease-state-change ${focusRing}`}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                add
              </span>
              إضافة مجلد
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-gutter-sm" aria-label="المجلدات المختارة">
            <span className="font-label text-label-md text-on-surface-muted">المختارة:</span>
            {selectedFolders.length === 0 ? (
              <span className="font-body text-body-md text-on-surface-muted">
                لم تتم إضافة أي مجلد بعد.
              </span>
            ) : (
              selectedFolders.map((folder) => (
                <span
                  key={folder}
                  dir="ltr"
                  className="inline-flex items-center gap-gutter-xs ps-3 rounded-sm bg-surface-container border border-outline text-on-surface font-mono text-mono-badge max-w-full"
                >
                  <span className="material-symbols-outlined shrink-0" style={{ fontSize: '18px' }} aria-hidden="true">
                    folder
                  </span>
                  <span className="break-all">{folder}</span>
                  <button
                    type="button"
                    aria-label={`إزالة المجلد ${folder}`}
                    onClick={() => removeFolder(folder)}
                    className={`inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-sm text-on-surface hover:bg-primary-container shrink-0 ${focusRing}`}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
                      close
                    </span>
                  </button>
                </span>
              ))
            )}
          </div>
        </div>

        <section
          aria-label="تقدم الفحص"
          className="bg-surface-container border-2 border-surface-container-high rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <span className="font-title text-title-md text-on-surface flex items-center gap-gutter-xs">
              <span
                className={`material-symbols-outlined ${
                  isFinished && !hasErrors ? 'text-success' : 'text-primary'
                }`}
                style={{ fontSize: '24px' }}
                aria-hidden="true"
              >
                {isFinished && !hasErrors ? 'check_circle' : isScanning ? 'sync' : 'folder'}
              </span>
              <span>{statusLabel}</span>
            </span>
            <span className="font-title text-title-md text-on-surface tabular-nums">
              {isScanning
                ? 'جارٍ الفحص...'
                : result
                  ? `${result.scanned} ملفًا (${result.found} كتابًا)`
                  : '0 ملفًا'}
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="تقدم فحص المجلدات"
            aria-busy={isScanning}
            aria-valuenow={isScanning ? undefined : result ? 100 : 0}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuetext={isScanning ? 'جارٍ فحص المجلدات' : result ? 'اكتمل الفحص' : 'لم يبدأ الفحص'}
            className="w-full h-7 bg-surface-card border-2 border-outline-strong rounded-full overflow-hidden p-0.5"
          >
            <div
              className={`h-full rounded-full transition-all duration-surface-enter ${
                isScanning
                  ? 'w-1/2 bg-primary animate-pulse'
                  : isFinished && !hasErrors
                    ? 'w-full bg-success'
                    : isFinished
                      ? 'w-full bg-badge-pdf-text'
                      : 'w-0 bg-primary'
              }`}
            />
          </div>
        </section>

        <section
          aria-label="ملخص نتائج الفحص"
          className="bg-surface-card border-2 border-outline-strong rounded-lg p-gutter-lg grid grid-cols-1 sm:grid-cols-3 gap-gutter-lg"
        >
          <div className="flex flex-col items-center text-center gap-gutter-xs p-gutter-md bg-surface rounded-md border border-surface-container-high">
            <span className="font-display text-display-lg text-on-surface tabular-nums">
              {result ? result.found : 0}
            </span>
            <span className="font-title text-title-md text-on-surface">كتب تم العثور عليها</span>
          </div>
          <div className="flex flex-col items-center text-center gap-gutter-xs p-gutter-md bg-surface rounded-md border border-surface-container-high">
            <span className="font-display text-display-lg text-on-surface tabular-nums">
              {result ? result.duplicatesSkipped : 0}
            </span>
            <span className="font-title text-title-md text-on-surface">
              تكرارات متخطاة <span dir="ltr" className="whitespace-nowrap">(SHA-256)</span>
            </span>
          </div>
          <div className="flex flex-col items-center text-center gap-gutter-xs p-gutter-md bg-success-container rounded-md border-2 border-success">
            <span className="font-display text-display-lg text-on-success-container tabular-nums">
              {result ? result.ready : 0}
            </span>
            <span className="font-title text-title-md text-on-success-container">جاهز للقراءة</span>
          </div>
        </section>

        {hasErrors && (
          <div
            role="alert"
            className="bg-badge-pdf-bg border-2 border-badge-pdf-text rounded-md p-gutter-md flex flex-col gap-gutter-xs"
          >
            <span className="font-title text-title-md text-badge-pdf-text flex items-center gap-gutter-xs">
              <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                warning
              </span>
              ملاحظات الفحص
            </span>
            <ul className="list-disc ps-6 flex flex-col gap-gutter-xs">
              {errors.map((error, index) => (
                <li
                  key={`${index}-${error}`}
                  dir="auto"
                  className="font-body text-body-md text-badge-pdf-text break-words"
                >
                  {error}
                </li>
              ))}
            </ul>
          </div>
        )}

        <p role="status" aria-live="polite" className="sr-only">
          {isFinished ? 'اكتمل الفحص وتم تحديث المكتبة.' : ''}
        </p>

        <footer className="pt-gutter-xs flex flex-col sm:flex-row gap-gutter-sm">
          <button
            type="button"
            onClick={handleScan}
            disabled={isScanning}
            className={`flex-1 min-h-[60px] px-gutter-xl py-4 bg-primary hover:bg-primary-hover disabled:opacity-60 disabled:cursor-not-allowed text-on-primary rounded-md font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong`}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '26px' }} aria-hidden="true">
              {isScanning ? 'sync' : 'search'}
            </span>
            {isScanning ? 'جارٍ الفحص...' : 'بدء الفحص'}
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 min-h-[60px] px-gutter-xl py-4 bg-success hover:bg-success-hover text-on-success rounded-md font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
          >
            <span className="material-symbols-outlined" style={{ fontSize: '26px' }} aria-hidden="true">
              check_circle
            </span>
            تم
          </button>
        </footer>
      </section>
    </div>
  )
}
