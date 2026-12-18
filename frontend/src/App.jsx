import { Navigate, Route, Routes } from 'react-router-dom'
import MoveToShelfModal from './screens/MoveToShelfModal'
import ScanFoldersModal from './screens/scan-folders-modal/ScanFoldersModal'
import BookDetails from './screens/BookDetails'
import BookshelfView from './screens/BookshelfView'
import EbookReader from './screens/EbookReader'
import LibraryDashboard from './screens/LibraryDashboard'
import LibraryEmpty from './screens/LibraryEmpty'
import Settings from './screens/Settings'

function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<LibraryDashboard />} />
        <Route path="/empty" element={<LibraryEmpty />} />
        <Route path="/book/:id" element={<BookDetails />} />
        <Route path="/reader/:id" element={<EbookReader />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/shelves" element={<BookshelfView />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ScanFoldersModal />
      <MoveToShelfModal />
    </>
  )
}

export default App
