import AppIcon from '../components/AppIcon'
import Navbar from '../components/Navbar'
import { useLibrary } from '../context/LibraryContext'

export default function LibraryEmpty() {
  const { openScanModal, announce } = useLibrary()

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body antialiased flex flex-col">
      <a
        href="#empty-library-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:start-4 focus:z-50 focus:inline-flex focus:items-center focus:justify-center focus:min-h-[48px] focus:min-w-[48px] focus:px-gutter-lg focus:py-3 focus:bg-primary focus:text-on-primary focus:rounded-md focus:font-label focus:text-label-lg focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-outline-strong"
      >
        انتقل إلى المحتوى الرئيسي
      </a>

      <Navbar />

      <main
        id="empty-library-main"
        className="max-w-[1360px] mx-auto px-page-margin py-gutter-xl flex items-center justify-center flex-1"
      >
        <section
          aria-labelledby="empty-state-heading"
          className="w-full max-w-2xl bg-surface-card border-2 border-outline-strong rounded-md p-gutter-xl flex flex-col items-center text-center gap-gutter-lg"
        >
          <div className="w-full max-w-xs aspect-[4/3] rounded-md overflow-hidden border-2 border-surface-container-high bg-surface">
            <svg
              viewBox="0 0 400 300"
              role="img"
              aria-labelledby="empty-library-illustration-title"
              className="w-full h-full block"
            >
              <title id="empty-library-illustration-title">
                رسم توضيحي دافئ لرف كتب ومصباح قراءة ومجلد مفتوح
              </title>
              <rect width="400" height="300" style={{ fill: 'var(--color-surface-container)' }} />
              <circle
                cx="310"
                cy="76"
                r="54"
                opacity="0.28"
                style={{ fill: 'var(--set-amber)' }}
              />
              <path
                d="M0 244 C76 220 124 238 200 228 C274 218 330 232 400 220 L400 300 L0 300 Z"
                style={{ fill: 'var(--color-surface-container-high)' }}
              />
              <path d="M304 100 L328 74 L352 100 Z" style={{ fill: 'var(--color-primary)' }} />
              <rect
                x="320"
                y="100"
                width="16"
                height="68"
                rx="5"
                style={{ fill: 'var(--color-on-surface)' }}
              />
              <rect
                x="290"
                y="168"
                width="76"
                height="10"
                rx="5"
                style={{ fill: 'var(--color-on-surface)' }}
              />
              <path
                d="M302 112 C286 132 286 150 300 164 L340 164 C354 150 354 132 338 112 Z"
                opacity="0.25"
                style={{ fill: 'var(--set-amber)' }}
              />
              <rect x="36" y="202" width="252" height="12" rx="4" style={{ fill: 'var(--set-amber)' }} />
              <rect
                x="36"
                y="208"
                width="252"
                height="6"
                rx="3"
                style={{ fill: 'var(--color-on-surface-muted)' }}
              />
              <rect
                x="62"
                y="144"
                width="28"
                height="58"
                rx="4"
                style={{ fill: 'var(--color-primary)' }}
              />
              <rect
                x="68"
                y="154"
                width="16"
                height="4"
                rx="2"
                opacity="0.8"
                style={{ fill: 'var(--color-on-primary)' }}
              />
              <rect
                x="96"
                y="132"
                width="32"
                height="70"
                rx="4"
                style={{ fill: 'var(--set-amber)' }}
              />
              <rect
                x="102"
                y="143"
                width="20"
                height="4"
                rx="2"
                opacity="0.8"
                style={{ fill: 'var(--color-on-primary)' }}
              />
              <rect
                x="134"
                y="150"
                width="24"
                height="52"
                rx="4"
                style={{ fill: 'var(--color-success)' }}
              />
              <path
                d="M166 152 L192 144 L198 198 L172 206 Z"
                style={{ fill: 'var(--color-badge-latin-border)' }}
              />
              <rect
                x="208"
                y="140"
                width="30"
                height="62"
                rx="4"
                style={{ fill: 'var(--color-badge-pdf-text)' }}
              />
              <rect
                x="214"
                y="151"
                width="18"
                height="4"
                rx="2"
                opacity="0.8"
                style={{ fill: 'var(--color-on-primary)' }}
              />
              <rect
                x="242"
                y="156"
                width="24"
                height="46"
                rx="4"
                style={{ fill: 'var(--color-badge-ar-border)' }}
              />
              <ellipse
                cx="164"
                cy="264"
                rx="82"
                ry="12"
                opacity="0.3"
                style={{ fill: 'var(--color-outline)' }}
              />
              <path
                d="M164 264 C138 246 100 242 72 250 L86 224 C110 218 142 224 164 242 Z"
                style={{ fill: 'var(--color-surface-card)', stroke: 'var(--color-outline)' }}
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M164 264 C190 246 228 242 256 250 L242 224 C218 218 186 224 164 242 Z"
                style={{ fill: 'var(--color-badge-pdf-bg)', stroke: 'var(--color-outline)' }}
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M164 242 L164 264"
                style={{ stroke: 'var(--color-outline)' }}
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M104 236 C120 233 136 236 148 242 M96 246 C112 243 128 246 140 252 M184 242 C196 236 212 233 228 236 M188 252 C200 246 216 243 232 246"
                style={{ stroke: 'var(--color-outline)' }}
                strokeWidth="2"
                strokeLinecap="round"
                fill="none"
              />
            </svg>
          </div>

          <div className="flex flex-col items-center gap-gutter-sm">
            <h2
              id="empty-state-heading"
              className="font-display text-display-lg-mobile text-on-surface text-balance"
            >
              لم يتم العثور على كتب في مكتبتك بعد
            </h2>
            <p className="font-body text-body-lg text-on-surface-muted max-w-prose text-pretty">
              ابدأ بفحص مجلدات الحاسوب لإضافة كتبك الإلكترونية بصيغتي EPUB و PDF. ستبقى ملفاتك
              الأصلية بأمان في مكانها دون أي تغيير.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              openScanModal()
              announce('جارٍ فتح نافذة فحص مجلدات الحاسوب بحثًا عن الكتب الإلكترونية.')
            }}
            className="inline-flex items-center justify-center gap-gutter-sm min-h-[60px] px-gutter-xl py-4 bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
          >
            <AppIcon name="create_new_folder" size={28} />
            + افحص جهازك الآن
          </button>
        </section>
      </main>
    </div>
  )
}
