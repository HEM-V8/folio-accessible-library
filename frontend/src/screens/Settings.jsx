import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAccessibility } from '../context/AccessibilityContext'
import { scanFolders } from '../services/api'

const FONT_SCALE_OPTIONS = [90, 100, 120, 140]

const KEYBOARD_GUIDE = [
  { action: 'التنقل بين العناصر', key: 'Tab' },
  { action: 'تفعيل الزر أو الكتاب', key: 'Enter' },
  { action: 'إغلاق النافذة أو القائمة', key: 'Esc' },
  { action: 'الانتقال إلى البحث', key: '/' },
]

function SettingSwitch({ checked, onChange, labelId }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelId}
      onClick={onChange}
      className="a11y-switch relative inline-flex items-center shrink-0 w-14 min-h-[48px] h-12 rounded-full transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <span className="switch-track w-14 h-8 rounded-full flex items-center px-1">
        <span
          className={`switch-knob inline-block w-6 h-6 rounded-full shadow-sm transition-transform duration-state-change ease-state-change ${
            checked ? '-translate-x-6' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  )
}

export default function Settings() {
  const {
    fontScale,
    setFontScale,
    highContrast,
    toggleHighContrast,
    dyslexicFont,
    toggleDyslexicFont,
  } = useAccessibility()
  const [statusMessage, setStatusMessage] = useState('')
  const [voiceCommands, setVoiceCommands] = useState(true)
  const [watchedFolders, setWatchedFolders] = useState([
    '~/Documents/Books',
    '~/Downloads/Reading',
  ])
  const [folderInput, setFolderInput] = useState('')
  const [manualEntryOpen, setManualEntryOpen] = useState(false)
  const [isBrowsing, setIsBrowsing] = useState(false)
  const folderInputRef = useRef(null)

  const hasNativeFolderPicker =
    typeof window !== 'undefined' && Boolean(window.electronAPI?.selectFolders)
  const showManualEntry = !hasNativeFolderPicker || manualEntryOpen

  function announce(message) {
    setStatusMessage(message)
  }

  function selectTheme(isComfortTheme) {
    if (highContrast === isComfortTheme) return
    toggleHighContrast()
    announce(
      isComfortTheme
        ? 'تم تفعيل سمة التباين الليلي المريح.'
        : 'تم تفعيل سمة الورق الدافئ.',
    )
  }

  async function mergeWatchedFolders(paths) {
    const candidates = (Array.isArray(paths) ? paths : [])
      .filter((folder) => typeof folder === 'string')
      .map((folder) => folder.trim())
      .filter(Boolean)
    if (candidates.length === 0) return false

    const uniqueCandidates = [...new Set(candidates)]
    const freshFolders = uniqueCandidates.filter((folder) => !watchedFolders.includes(folder))
    if (freshFolders.length === 0) {
      announce('جميع المجلدات المختارة مضافة مسبقًا.')
      return false
    }

    const result = await scanFolders(freshFolders)
    if (result.success !== true) {
      announce(
        result.errors?.[0] || 'تعذّر تسجيل المجلدات للمراقبة. حاول مرة أخرى.',
      )
      return false
    }

    setWatchedFolders((prev) => [
      ...prev,
      ...freshFolders.filter((folder) => !prev.includes(folder)),
    ])
    announce(`تمت إضافة ${freshFolders.length} مجلد إلى المجلدات المراقبة.`)
    return true
  }

  async function handleAddWatchedFolder() {
    if (isBrowsing) return

    if (!hasNativeFolderPicker) {
      setManualEntryOpen(true)
      window.setTimeout(() => folderInputRef.current?.focus(), 0)
      announce('أدخل مسار المجلد يدويًا ثم اضغط إضافة المسار.')
      return
    }

    setIsBrowsing(true)
    try {
      const folders = await window.electronAPI.selectFolders()
      if (Array.isArray(folders) && folders.length > 0) {
        await mergeWatchedFolders(folders)
      } else {
        announce('لم يتم اختيار أي مجلد.')
      }
    } catch (error) {
      console.error('[settings] native folder picker failed:', error)
      setManualEntryOpen(true)
      window.setTimeout(() => folderInputRef.current?.focus(), 0)
      announce('تعذّر فتح منتقي المجلدات. أدخل المسار يدويًا.')
    } finally {
      setIsBrowsing(false)
    }
  }

  async function handleManualFolderSubmit(event) {
    event.preventDefault()
    const candidates = folderInput
      .split(/[\n,]+/)
      .map((folder) => folder.trim())
      .filter(Boolean)
    if (candidates.length === 0) {
      announce('أدخل مسار مجلد أولًا.')
      folderInputRef.current?.focus()
      return
    }
    if (await mergeWatchedFolders(candidates)) {
      setFolderInput('')
    }
  }

  function removeFolder(folder) {
    setWatchedFolders((prev) => prev.filter((item) => item !== folder))
    announce(`تمت إزالة المجلد ${folder} من المجلدات المراقبة.`)
  }

  return (
    <div className="set-shell min-h-screen font-body antialiased">
      <a
        href="#settings-main"
        className="set-accent-btn sr-only focus:not-sr-only focus:fixed focus:top-4 focus:right-4 focus:z-50 focus:px-gutter-lg focus:py-3 focus:rounded-md focus:font-label focus:text-label-lg focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-primary"
      >
        انتقل إلى الإعدادات
      </a>

      <header className="set-header sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-page-margin py-3 flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <Link
              to="/"
              className="set-pill-btn inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-4 rounded-full font-label text-label-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
                arrow_forward
              </span>
              العودة إلى المكتبة
            </Link>
            <span className="font-title text-title-md set-ink hidden sm:inline">
              إعدادات إمكانية الوصول والمكتبة
            </span>
          </div>
          <span className="font-label text-label-md set-ink-muted">
            يتم حفظ التغييرات تلقائيًا
          </span>
        </div>
      </header>

      <main
        id="settings-main"
        className="max-w-3xl mx-auto px-page-margin py-gutter-xl flex flex-col gap-gutter-xl"
      >
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-display text-display-lg set-ink">الإعدادات</h1>
          <p className="font-body text-body-lg set-ink-muted">
            اضبط راحة القراءة، والتحكم بالصوت ولوحة المفاتيح، ومجلدات الكتب المحلية.
          </p>
        </div>

        {statusMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="set-soft rounded-md px-gutter-lg py-gutter-md flex items-center gap-gutter-sm set-ink"
          >
            <span className="material-symbols-outlined set-accent-icon" style={{ fontSize: '22px' }} aria-hidden="true">
              check_circle
            </span>
            <p className="font-body text-body-md">{statusMessage}</p>
          </div>
        ) : null}

        <section
          aria-labelledby="heading-visual-comfort"
          className="set-card rounded-xl p-gutter-xl flex flex-col gap-gutter-lg"
        >
          <header className="flex items-center gap-gutter-sm pb-gutter-md border-b set-divider">
            <span className="material-symbols-outlined set-accent-icon" style={{ fontSize: '26px' }} aria-hidden="true">
              visibility
            </span>
            <h2 id="heading-visual-comfort" className="font-headline text-headline-lg set-ink">
              1. الراحة البصرية
            </h2>
          </header>

          <div className="flex flex-col gap-gutter-sm pb-gutter-md border-b set-divider">
            <div className="flex flex-col gap-1">
              <span className="font-title text-title-md set-ink">مظهر القراءة والواجهة</span>
              <p className="font-body text-body-md set-ink-muted">
                اختر بين الورق الدافئ للقراءة النهارية أو التباين الليلي المريح لإضاءة منخفضة.
              </p>
            </div>

            <div role="group" aria-label="اختيار السمة" className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <button
                type="button"
                aria-pressed={!highContrast}
                onClick={() => selectTheme(false)}
                className="set-theme-card set-pill-btn min-h-[72px] p-gutter-md rounded-md flex items-center justify-between gap-gutter-sm text-right transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="flex flex-col gap-0.5">
                  <span className="font-title text-title-md set-ink">ورق دافئ</span>
                  <span className="font-body text-body-md set-ink-muted">Warm Archival</span>
                </span>
                <span className="flex items-center gap-1 shrink-0" aria-hidden="true">
                  <span
                    className="w-6 h-6 rounded-full border border-surface-container-high"
                    style={{ backgroundColor: '#F8F6F0' }}
                  />
                  <span
                    className="w-6 h-6 rounded-full border border-surface-container-high"
                    style={{ backgroundColor: '#1E293B' }}
                  />
                </span>
              </button>

              <button
                type="button"
                aria-pressed={highContrast}
                onClick={() => selectTheme(true)}
                className="set-theme-card set-pill-btn min-h-[72px] p-gutter-md rounded-md flex items-center justify-between gap-gutter-sm text-right transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="flex flex-col gap-0.5">
                  <span className="font-title text-title-md set-ink">تباين ليلي مريح</span>
                  <span className="font-body text-body-md set-ink-muted">Comfort High Contrast</span>
                </span>
                <span className="flex items-center gap-1 shrink-0" aria-hidden="true">
                  <span
                    className="w-6 h-6 rounded-full border border-outline"
                    style={{ backgroundColor: '#14171D' }}
                  />
                  <span
                    className="w-6 h-6 rounded-full border border-outline"
                    style={{ backgroundColor: '#F59E0B' }}
                  />
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-sm pb-gutter-md border-b set-divider">
            <div className="flex flex-col gap-1">
              <span className="font-title text-title-md set-ink">حجم النص</span>
              <p className="font-body text-body-md set-ink-muted">
                اضبط مقياس الخطوط في المكتبة والقارئ بضغطة واحدة.
              </p>
            </div>

            <div role="group" aria-label="حجم النص" className="grid grid-cols-4 gap-gutter-xs">
              {FONT_SCALE_OPTIONS.map((scale) => (
                <button
                  key={scale}
                  type="button"
                  aria-pressed={fontScale === scale}
                  onClick={() => {
                    setFontScale(scale)
                    announce(`تم ضبط حجم النص على ${scale}%.`)
                  }}
                  className="set-seg-btn set-pill-btn min-h-[48px] rounded-md font-mono text-mono-badge tabular-nums transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary"
                >
                  {scale}%
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-gutter-lg">
            <div className="flex flex-col gap-1">
              <span id="label-dyslexia-font" className="font-title text-title-md set-ink">
                خط ميسّر لعسر القراءة
              </span>
              <p className="font-body text-body-md set-ink-muted">
                زيادة التباعد بين الحروف والسطور لتسهيل القراءة.
              </p>
            </div>
            <SettingSwitch
              checked={dyslexicFont}
              labelId="label-dyslexia-font"
              onChange={() => {
                toggleDyslexicFont()
                announce(
                  dyslexicFont ? 'تم إيقاف الخط الميسّر.' : 'تم تفعيل الخط الميسّر لعسر القراءة.',
                )
              }}
            />
          </div>
        </section>

        <section
          aria-labelledby="heading-interaction"
          className="set-card rounded-xl p-gutter-xl flex flex-col gap-gutter-lg"
        >
          <header className="flex items-center gap-gutter-sm pb-gutter-md border-b set-divider">
            <span className="material-symbols-outlined set-accent-icon" style={{ fontSize: '26px' }} aria-hidden="true">
              touch_app
            </span>
            <h2 id="heading-interaction" className="font-headline text-headline-lg set-ink">
              2. التفاعل والتحكم
            </h2>
          </header>

          <div className="flex items-center justify-between gap-gutter-lg pb-gutter-md border-b set-divider">
            <div className="flex flex-col gap-1">
              <span id="label-voice-commands" className="font-title text-title-md set-ink">
                تفعيل الأوامر الصوتية
              </span>
              <p className="font-body text-body-md set-ink-muted">
                البحث الصوتي والأوامر المنطوقة مثل «فتح الكتاب» أو «الصفحة التالية».
              </p>
            </div>
            <SettingSwitch
              checked={voiceCommands}
              labelId="label-voice-commands"
              onChange={() => {
                setVoiceCommands((prev) => !prev)
                announce(voiceCommands ? 'تم إيقاف الأوامر الصوتية.' : 'تم تفعيل الأوامر الصوتية.')
              }}
            />
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <h3 className="font-title text-title-md set-ink">اختصارات لوحة المفاتيح</h3>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              {KEYBOARD_GUIDE.map((item) => (
                <li
                  key={item.key}
                  className="set-soft flex items-center justify-between gap-gutter-sm px-gutter-md py-3 rounded-md"
                >
                  <span className="font-body text-body-md set-ink">{item.action}</span>
                  <kbd
                    dir="ltr"
                    className="set-pill-btn px-3 py-1 rounded-sm font-mono text-mono-badge"
                  >
                    {item.key}
                  </kbd>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          aria-labelledby="heading-storage"
          className="set-card rounded-xl p-gutter-xl flex flex-col gap-gutter-lg"
        >
          <header className="flex items-center gap-gutter-sm pb-gutter-md border-b set-divider">
            <span className="material-symbols-outlined set-accent-icon" style={{ fontSize: '26px' }} aria-hidden="true">
              folder_managed
            </span>
            <h2 id="heading-storage" className="font-headline text-headline-lg set-ink">
              3. المجلدات المراقبة
            </h2>
          </header>

          <div className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-md set-ink-muted">
              يفحص فوليو هذه المجلدات تلقائيًا لإضافة كتب EPUB و PDF الجديدة.
            </p>

            <ul className="flex flex-col gap-gutter-sm" aria-label="المجلدات المراقبة">
              {watchedFolders.map((folder) => (
                <li
                  key={folder}
                  className="set-soft flex flex-wrap items-center justify-between gap-gutter-md px-gutter-md py-3 rounded-md"
                >
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <span className="material-symbols-outlined set-accent-icon" style={{ fontSize: '22px' }} aria-hidden="true">
                      folder
                    </span>
                    <span dir="ltr" className="font-mono text-mono-badge set-ink break-all">
                      {folder}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`إزالة مجلد ${folder} من المجلدات المراقبة`}
                    onClick={() => removeFolder(folder)}
                    className="set-remove-btn set-pill-btn inline-flex items-center justify-center min-h-[48px] px-4 rounded-full font-label text-label-md transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    إزالة
                  </button>
                </li>
              ))}
            </ul>

            {showManualEntry ? (
              <form onSubmit={handleManualFolderSubmit} className="flex flex-col sm:flex-row gap-gutter-sm">
                <label htmlFor="settings-folder-path" className="sr-only">
                  مسار المجلد على الجهاز
                </label>
                <input
                  id="settings-folder-path"
                  ref={folderInputRef}
                  type="text"
                  dir="ltr"
                  value={folderInput}
                  onChange={(event) => setFolderInput(event.target.value)}
                  placeholder="/home/user/Documents/Books"
                  autoComplete="off"
                  spellCheck="false"
                  className="set-input flex-1 min-w-0 min-h-[48px] px-gutter-md rounded-md font-mono text-body-md focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
                <button
                  type="submit"
                  className="set-pill-btn inline-flex items-center justify-center min-h-[48px] px-5 rounded-md font-label text-label-md transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  إضافة المسار
                </button>
              </form>
            ) : null}

            <div className="pt-gutter-xs">
              <button
                type="button"
                onClick={handleAddWatchedFolder}
                disabled={isBrowsing}
                aria-busy={isBrowsing}
                className="set-accent-btn inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-md font-label text-label-md transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 disabled:cursor-wait"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
                  {isBrowsing ? 'hourglass_top' : 'create_new_folder'}
                </span>
                {isBrowsing ? 'جارٍ فتح منتقي المجلدات...' : '+ إضافة مجلد للمراقبة'}
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
