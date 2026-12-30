import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import BookDetailsDrawer from './components/BookDetailsDrawer'
import FloatingActionBar from './components/FloatingActionBar'
import Navbar from './components/Navbar'
import Sidebar from './components/Sidebar'
import { useLibrary } from './context/LibraryContext'
import MoveToShelfModal from './screens/MoveToShelfModal'
import RemoveBooksDialog from './screens/RemoveBooksDialog'
import ScanFoldersModal from './screens/scan-folders-modal/ScanFoldersModal'
import LibraryDashboard from './screens/LibraryDashboard'

const BookshelfView = lazy(() => import('./screens/BookshelfView'))
const EbookReader = lazy(() => import('./screens/EbookReader'))
const FavoritesView = lazy(() => import('./screens/FavoritesView'))
const LibraryEmpty = lazy(() => import('./screens/LibraryEmpty'))
const Settings = lazy(() => import('./screens/Settings'))

function RouteFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-[60vh] flex items-center justify-center bg-surface px-page-margin py-gutter-xl font-body text-body-lg text-on-surface-muted"
    >
      جارٍ تحميل الصفحة...
    </div>
  )
}

function LazyRoute({ children }) {
  return <Suspense fallback={<RouteFallback />}>{children}</Suspense>
}

function LibraryLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true)
  const { isSelectionMode, announce } = useLibrary()

  useEffect(() => {
    if (!isSidebarOpen) {
      document.getElementById('tz-sidebar-toggle')?.focus()
    }
  }, [isSidebarOpen])

  function handleCollapseSidebar() {
    setIsSidebarOpen(false)
    announce('تم إخفاء القائمة الجانبية.')
  }

  function handleToggleSidebar() {
    const nextOpen = !isSidebarOpen
    setIsSidebarOpen(nextOpen)
    announce(
      nextOpen ? 'تم إظهار القائمة الجانبية.' : 'تم إخفاء القائمة الجانبية.',
    )
  }

  return (
    <div
      dir="rtl"
      className="tz-shell flex h-screen w-full overflow-hidden font-body antialiased selection:bg-primary selection:text-on-primary"
    >
      <Sidebar isOpen={isSidebarOpen} onCollapse={handleCollapseSidebar} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
        <Navbar
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={handleToggleSidebar}
        />
        <Outlet />
      </div>
      {!isSelectionMode ? <FloatingActionBar /> : null}
    </div>
  )
}

function App() {
  return (
    <>
      <Routes>
        <Route element={<LibraryLayout />}>
          <Route path="/" element={<LibraryDashboard />} />
          <Route
            path="/shelves"
            element={
              <LazyRoute>
                <BookshelfView />
              </LazyRoute>
            }
          />
          <Route
            path="/favorites"
            element={
              <LazyRoute>
                <FavoritesView />
              </LazyRoute>
            }
          />
        </Route>
        <Route
          path="/empty"
          element={
            <LazyRoute>
              <LibraryEmpty />
            </LazyRoute>
          }
        />
        <Route
          path="/reader/:id"
          element={
            <LazyRoute>
              <EbookReader />
            </LazyRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <LazyRoute>
              <Settings />
            </LazyRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <BookDetailsDrawer />
      <ScanFoldersModal />
      <MoveToShelfModal />
      <RemoveBooksDialog />
    </>
  )
}

export default App
