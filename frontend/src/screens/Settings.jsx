import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAccessibility } from '../context/AccessibilityContext'

function Switch({ checked, onChange, labelId, size = 'large' }) {
  const isLarge = size === 'large'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelId}
      onClick={onChange}
      className={`a11y-switch relative inline-flex items-center shrink-0 rounded-full border-2 border-outline-strong transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        isLarge ? 'w-[76px] min-h-[48px] h-[48px]' : 'w-[72px] h-[40px]'
      } ${checked ? 'bg-primary' : 'bg-surface-container-high'}`}
    >
      <span
        className={`switch-knob inline-block w-8 h-8 rounded-full transition-transform duration-state-change ease-state-change ${
          checked ? 'bg-on-primary -translate-x-8' : 'bg-on-surface -translate-x-0.5'
        }`}
      />
    </button>
  )
}

const KEYBOARD_GUIDE = [
  { action: 'التنقل بين العناصر', key: 'Tab' },
  { action: 'تفعيل الزر أو الكتاب', key: 'Enter' },
  { action: 'الانتقال إلى شريط البحث', key: '/' },
  { action: 'إغلاق النافذة أو القائمة', key: 'Esc' },
]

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

  function announce(message) {
    setStatusMessage(message)
  }

  function removeFolder(folder) {
    setWatchedFolders((prev) => prev.filter((item) => item !== folder))
    announce(`تمت إزالة المجلد المراقب ${folder}.`)
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body antialiased">
      <a
        href="#settings-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:right-4 focus:z-50 focus:px-gutter-lg focus:py-3 focus:bg-primary focus:text-on-primary focus:rounded-md focus:font-label focus:text-label-lg focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-outline-strong"
      >
        انتقل إلى الإعدادات
      </a>

      <header className="hc-panel bg-surface-card border-b-2 border-outline-strong sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-page-margin py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-lg py-3 bg-surface-container hover:bg-primary-container text-on-surface hover:text-on-primary-container border-2 border-outline-strong rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                arrow_forward
              </span>
              العودة إلى المكتبة
            </Link>
            <span className="font-title text-title-lg text-on-surface hc-text hidden sm:inline">
              إعدادات إمكانية الوصول والمكتبة
            </span>
          </div>
          <span className="font-label text-label-md text-on-surface-muted hc-text">
            يتم حفظ التغييرات تلقائيًا
          </span>
        </div>
      </header>

      <main
        id="settings-main"
        className="max-w-3xl mx-auto px-page-margin py-gutter-xl flex flex-col gap-gutter-xl"
      >
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-display text-display-lg text-on-surface hc-text">الإعدادات</h1>
          <p className="font-body text-body-lg text-on-surface-muted hc-text">
            اضبط راحة القراءة، والتحكم بالصوت ولوحة المفاتيح، ومجلدات الكتب المحلية.
          </p>
        </div>

        {statusMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="bg-primary-container text-on-primary-container border-2 border-primary rounded-md px-gutter-lg py-gutter-md flex items-center gap-gutter-sm"
          >
            <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
              check_circle
            </span>
            <p className="font-body text-body-lg">{statusMessage}</p>
          </div>
        ) : null}

        <section
          aria-labelledby="heading-visual-comfort"
          className="hc-panel bg-surface-card border-2 border-outline-strong rounded-xl p-gutter-xl flex flex-col gap-gutter-lg"
        >
          <header className="flex items-center gap-gutter-sm pb-gutter-md border-b-2 border-surface-container-high">
            <span className="material-symbols-outlined text-primary" style={{ fontSize: '28px' }} aria-hidden="true">
              visibility
            </span>
            <h2 id="heading-visual-comfort" className="font-headline text-headline-lg text-on-surface hc-text">
              1. الراحة البصرية
            </h2>
          </header>

          <div className="flex flex-col gap-gutter-md pb-gutter-md border-b border-surface-container-high">
            <div className="flex items-center justify-between gap-gutter-md">
              <div>
                <label
                  htmlFor="text-size-slider"
                  className="font-title text-title-lg text-on-surface hc-text block"
                >
                  حجم النص
                </label>
                <p className="font-body text-body-md text-on-surface-muted hc-text">
                  تكبير العناوين ووصف الكتب والأزرار في جميع أنحاء التطبيق.
                </p>
              </div>
              <span
                dir="ltr"
                className="px-3.5 py-1.5 rounded-sm bg-primary-container text-on-primary-container border border-primary font-mono text-mono-badge tabular-nums shrink-0"
              >
                {fontScale}%
              </span>
            </div>

            <div className="flex items-center gap-gutter-md">
              <span className="font-title text-title-md text-on-surface hc-text" aria-hidden="true">
                أ-
              </span>
              <input
                id="text-size-slider"
                type="range"
                min="100"
                max="150"
                step="10"
                value={fontScale}
                aria-label="نسبة حجم النص"
                onChange={(event) => {
                  setFontScale(Number(event.target.value))
                  announce(`تم ضبط حجم النص على ${event.target.value}%.`)
                }}
                className="flex-1 h-4 bg-surface-container-high rounded-full accent-primary cursor-pointer focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-primary"
              />
              <span className="font-headline text-headline-lg text-on-surface hc-text" aria-hidden="true">
                أ+
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-gutter-lg pb-gutter-md border-b border-surface-container-high">
            <div className="flex flex-col gap-gutter-xs">
              <span id="label-high-contrast" className="font-title text-title-lg text-on-surface hc-text">
                سمة التباين العالي
              </span>
              <p className="font-body text-body-md text-on-surface-muted hc-text">
                استخدام خلفية سوداء داكنة مع نصوص بيضاء وصفراء واضحة لأقصى درجات الوضوح.
              </p>
            </div>
            <Switch
              checked={highContrast}
              labelId="label-high-contrast"
              onChange={() => {
                toggleHighContrast()
                announce(
                  highContrast ? 'تمت استعادة سمة الورق الدافئ.' : 'تم تفعيل سمة التباين العالي.',
                )
              }}
            />
          </div>

          <div className="flex items-center justify-between gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span id="label-dyslexia-font" className="font-title text-title-lg text-on-surface hc-text">
                خط ميسّر لعسر القراءة
              </span>
              <p className="font-body text-body-md text-on-surface-muted hc-text">
                زيادة التباعد بين الحروف والسطور لتقليل تداخل الأحرف وتسهيل القراءة.
              </p>
            </div>
            <Switch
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
          className="hc-panel bg-surface-card border-2 border-outline-strong rounded-xl p-gutter-xl flex flex-col gap-gutter-lg"
        >
          <header className="flex items-center gap-gutter-sm pb-gutter-md border-b-2 border-surface-container-high">
            <span className="material-symbols-outlined text-primary" style={{ fontSize: '28px' }} aria-hidden="true">
              touch_app
            </span>
            <h2 id="heading-interaction" className="font-headline text-headline-lg text-on-surface hc-text">
              2. التفاعل والتحكم
            </h2>
          </header>

          <div className="flex items-center justify-between gap-gutter-lg pb-gutter-md border-b border-surface-container-high">
            <div className="flex flex-col gap-gutter-xs">
              <span id="label-voice-commands" className="font-title text-title-lg text-on-surface hc-text">
                تفعيل الأوامر الصوتية
              </span>
              <p className="font-body text-body-md text-on-surface-muted hc-text">
                السماح بالبحث الصوتي والأوامر المنطوقة مثل «فتح الكتاب» أو «الصفحة التالية».
              </p>
            </div>
            <Switch
              checked={voiceCommands}
              labelId="label-voice-commands"
              size="small"
              onChange={() => {
                setVoiceCommands((prev) => !prev)
                announce(voiceCommands ? 'تم إيقاف الأوامر الصوتية.' : 'تم تفعيل الأوامر الصوتية.')
              }}
            />
          </div>

          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-lg text-on-surface hc-text">
                دليل التنقل بلوحة المفاتيح
              </h3>
              <p className="font-body text-body-md text-on-surface-muted hc-text">
                تنقل في مكتبتك بالكامل دون الحاجة إلى الفأرة باستخدام هذه المفاتيح:
              </p>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              {KEYBOARD_GUIDE.map((item) => (
                <li
                  key={item.key}
                  className="flex items-center justify-between gap-gutter-sm p-gutter-md bg-surface rounded-md border border-surface-container-high"
                >
                  <span className="font-body text-body-md text-on-surface">{item.action}</span>
                  <kbd
                    dir="ltr"
                    className="px-3 py-1 rounded-sm bg-surface-card border-2 border-outline-strong font-mono text-mono-badge text-on-surface"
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
          className="hc-panel bg-surface-card border-2 border-outline-strong rounded-xl p-gutter-xl flex flex-col gap-gutter-lg"
        >
          <header className="flex items-center gap-gutter-sm pb-gutter-md border-b-2 border-surface-container-high">
            <span className="material-symbols-outlined text-primary" style={{ fontSize: '28px' }} aria-hidden="true">
              folder_managed
            </span>
            <h2 id="heading-storage" className="font-headline text-headline-lg text-on-surface hc-text">
              3. التخزين والمجلدات
            </h2>
          </header>

          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-lg text-on-surface hc-text">
                إدارة المجلدات المراقبة
              </h3>
              <p className="font-body text-body-md text-on-surface-muted hc-text">
                يفحص فوليو هذه المجلدات تلقائيًا لإضافة كتب EPUB و PDF الجديدة.
              </p>
            </div>

            <ul className="flex flex-col gap-gutter-md" aria-label="المجلدات المراقبة">
              {watchedFolders.map((folder) => (
                <li
                  key={folder}
                  className="flex flex-wrap items-center justify-between gap-gutter-md p-gutter-md bg-surface rounded-md border-2 border-surface-container-high"
                >
                  <div className="flex items-center gap-gutter-sm">
                    <span className="material-symbols-outlined text-primary" style={{ fontSize: '24px' }} aria-hidden="true">
                      folder
                    </span>
                    <span dir="ltr" className="font-mono text-mono-badge text-on-surface">
                      {folder}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`إزالة مجلد ${folder} من المجلدات المراقبة`}
                    onClick={() => removeFolder(folder)}
                    className="remove-folder-btn inline-flex items-center justify-center min-h-[48px] px-gutter-md py-2 bg-surface-card hover:bg-primary-container text-on-surface border-2 border-outline-strong rounded-sm font-label text-label-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    إزالة
                  </button>
                </li>
              ))}
            </ul>

            <div className="pt-gutter-xs">
              <button
                type="button"
                onClick={() =>
                  announce('منتقي المجلدات جاهز — اختر مجلدًا محليًا لمراقبة الكتب الإلكترونية.')
                }
                className="hc-primary-btn inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-lg py-3 bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
                  create_new_folder
                </span>
                + إضافة مجلد للمراقبة
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
