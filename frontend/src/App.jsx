import { lazy, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import BookDetailsDrawer from './components/BookDetailsDrawer'
import FloatingActionBar from './components/FloatingActionBar'
import Navbar from './components/Navbar'
import MoveToShelfModal from './screens/MoveToShelfModal'
import RemoveBooksDialog from './screens/RemoveBooksDialog'
import ScanFoldersModal from './screens/scan-folders-modal/ScanFoldersModal'
import LibraryDashboard from './screens/LibraryDashboard'

const BookshelfView = lazy(() => import('./screens/BookshelfView'))
const EbookReader = lazy(() => import('./screens/EbookReader'))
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
  return (
    <>
      <Navbar />
      <Outlet />
      <FloatingActionBar />
    </>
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
