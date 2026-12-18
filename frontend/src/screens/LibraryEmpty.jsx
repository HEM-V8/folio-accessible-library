import Navbar from '../components/Navbar'
import { useLibrary } from '../context/LibraryContext'

export default function LibraryEmpty() {
  const { openScanModal, announce } = useLibrary()

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body antialiased flex flex-col">
      <a
        href="#empty-library-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:right-4 focus:z-50 focus:px-gutter-lg focus:py-3 focus:bg-primary focus:text-on-primary focus:rounded-md focus:font-label focus:text-label-lg focus:outline focus:outline-4 focus:outline-offset-2 focus:outline-outline-strong"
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
            <img
              src="https://lh3.googleusercontent.com/aida/ALJJyrCZOzIROWyFVzhQWMVCETioSMMZ5LN7acpKS5BoePhhQ442ihz_1m0srz1SmskS0KwVKBloH1iEuVuYjmDr2o3W7mekUiNrS05PI6SovysYpRCB6CFLi0K_UOUUeecXdEWFRVG-4E08dk1zKDV11n5ksU6sFLovT3dtpK9Mm29iRffUzRefH_ISdLzXh1IY2IAjeiOwzElt3Crg3Qhvj0sjRM-xhEMMm5jH3FyZKgq9vsXi4sv8xZPzMmC4kFyn_WHChw"
              alt="رسم توضيحي دافئ لرف كتب ومصباح قراءة ومجلد مفتوح"
              className="w-full h-full object-cover"
              loading="lazy"
            />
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
            <span className="material-symbols-outlined" style={{ fontSize: '28px' }} aria-hidden="true">
              create_new_folder
            </span>
            + افحص جهازك الآن
          </button>
        </section>
      </main>
    </div>
  )
}
