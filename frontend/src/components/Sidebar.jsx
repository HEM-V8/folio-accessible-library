import { Link, useLocation } from 'react-router-dom'
import AppIcon from './AppIcon'
import { useLibrary } from '../context/LibraryContext'

export default function Sidebar({ isOpen = true, onCollapse }) {
  const { books, openScanModal, announce } = useLibrary()
  const { pathname } = useLocation()

  const isAllBooks = pathname === '/'
  const isShelves = pathname === '/shelves'
  const isSettings = pathname === '/settings'

  function handleFavorites() {
    announce('قسم المفضلة غير متاح بعد. سيتم إضافته قريبًا.')
  }

  return (
    <aside
      id="tz-sidebar"
      hidden={!isOpen}
      dir="rtl"
      aria-label="التنقل الرئيسي للمكتبة"
      className="tz-sidebar shrink-0 h-screen flex flex-col justify-between p-4 overflow-y-auto"
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-2 pt-1">
          <Link
            to="/"
            aria-label="مكتبة فوليو — العودة إلى لوحة المكتبة"
            className="flex min-h-[48px] min-w-[48px] items-center gap-2.5 rounded-xl focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span
              aria-hidden="true"
              className="tz-teal-btn w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm"
            >
              <AppIcon name="library_books" size={20} />
            </span>
            <span className="font-title text-title-md font-bold tz-ink leading-tight whitespace-nowrap">
              مكتبة فوليو
            </span>
          </Link>

          <button
            id="tz-sidebar-collapse"
            type="button"
            onClick={onCollapse}
            aria-controls="tz-sidebar"
            aria-expanded={isOpen}
            aria-label="طي القائمة الجانبية"
            className="group inline-flex h-12 w-12 min-w-[48px] min-h-[48px] shrink-0 items-center justify-center rounded-xl tz-muted hover:text-primary transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors group-hover:bg-black/5"
            >
              <AppIcon name="keyboard_double_arrow_right" size={20} />
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={openScanModal}
          aria-label="إضافة كتب"
          className="tz-teal-btn w-full min-h-[48px] px-4 rounded-xl font-label text-label-md inline-flex items-center justify-center gap-2 shadow-sm transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
        >
          <AppIcon name="add" size={20} />
          <span>إضافة كتب</span>
        </button>

        <nav
          id="library-sidebar-nav"
          aria-label="أقسام المكتبة"
          className="flex flex-col gap-1.5"
        >
          <Link
            to="/"
            aria-current={isAllBooks ? 'page' : undefined}
            className="tz-nav-item rounded-xl flex items-center gap-3 pe-4 ps-3 min-h-[48px] font-label text-label-md focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
          >
            <AppIcon name="library_books" size={20} className="shrink-0" />
            <span>كل الكتب</span>
          </Link>

          <Link
            to="/shelves"
            aria-current={isShelves ? 'page' : undefined}
            className="tz-nav-item rounded-xl flex items-center gap-3 pe-4 ps-3 min-h-[48px] font-label text-label-md focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
          >
            <AppIcon name="shelves" size={20} className="shrink-0" />
            <span>الأرفف الافتراضية</span>
          </Link>

          <button
            type="button"
            onClick={handleFavorites}
            aria-disabled="true"
            className="tz-nav-item w-full rounded-xl flex items-center gap-3 pe-4 ps-3 min-h-[48px] font-label text-label-md focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
          >
            <AppIcon name="bookmark" size={20} className="shrink-0" />
            <span>المفضلة</span>
          </button>
        </nav>
      </div>

      <div className="flex flex-col gap-2 pt-4 border-t border-surface-container-high">
        <div className="flex items-center justify-between px-4 py-2 rounded-xl bg-surface-card border border-surface-container-high">
          <span className="font-label text-label-md tz-muted">
            إجمالي المكتبة
          </span>
          <span className="font-mono text-mono-badge tz-teal-text">
            {books.length} كتب
          </span>
        </div>

        <Link
          to="/settings"
          aria-current={isSettings ? 'page' : undefined}
          className="tz-nav-item rounded-xl flex items-center gap-3 pe-4 ps-3 min-h-[48px] font-label text-label-md focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
        >
          <AppIcon name="settings" size={20} className="shrink-0" />
          <span>الإعدادات</span>
        </Link>
      </div>
    </aside>
  )
}
