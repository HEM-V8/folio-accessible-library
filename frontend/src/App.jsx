import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import BookDetailsDrawer from './components/BookDetailsDrawer'
import Navbar from './components/Navbar'
import MoveToShelfModal from './screens/MoveToShelfModal'
import ScanFoldersModal from './screens/scan-folders-modal/ScanFoldersModal'
import BookshelfView from './screens/BookshelfView'
import EbookReader from './screens/EbookReader'
import LibraryDashboard from './screens/LibraryDashboard'
import LibraryEmpty from './screens/LibraryEmpty'
import Settings from './screens/Settings'

function LibraryLayout() {
  return (
    <>
      <Navbar />
      <Outlet />
    </>
  )
}

function App() {
  return (
    <>
      <Routes>
        <Route element={<LibraryLayout />}>
          <Route path="/" element={<LibraryDashboard />} />
          <Route path="/shelves" element={<BookshelfView />} />
        </Route>
        <Route path="/empty" element={<LibraryEmpty />} />
        <Route path="/reader/:id" element={<EbookReader />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <BookDetailsDrawer />
      <ScanFoldersModal />
      <MoveToShelfModal />
    </>
  )
}

export default App
