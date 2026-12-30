/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  createShelf,
  fetchBooks,
  fetchShelves,
  moveBookToShelf as apiMoveBookToShelf,
  moveBooksToShelf as apiMoveBooksToShelf,
  removeBook as apiRemoveBook,
  removeBooks as apiRemoveBooks,
  updateBookFavorite as apiUpdateBookFavorite,
  updateBooksFavorite as apiUpdateBooksFavorite,
  updateBookMetadata as apiUpdateBookMetadata,
  updateProgress as apiUpdateProgress,
} from '../services/api'
import {
  composeAnyPredicates,
  composePredicates,
  createSubstringPredicate,
  normalizeSearchText,
  pipe,
} from '../utils/hof/collectionPipelines'
import { formatBookTitle } from '../utils/bookTitle'

const LibraryContext = createContext(null)

const TITLE_COLLATOR = new Intl.Collator(['ar', 'fr', 'en'], {
  numeric: true,
  sensitivity: 'base',
})

function parseBookTimestamp(value) {
  const timestamp = Date.parse(value)
  return Number.isNaN(timestamp) ? 0 : timestamp
}

function favoriteAnnouncement(isFavorite, count = 1) {
  if (count > 1) {
    return isFavorite
      ? `تمت إضافة ${count} كتب إلى المفضلة.`
      : `تمت إزالة ${count} كتب من المفضلة.`
  }
  return isFavorite
    ? 'تمت الإضافة إلى المفضلة.'
    : 'تمت الإزالة من المفضلة.'
}

const BOOK_SORT_COMPARATORS = {
  recent: (first, second) =>
    parseBookTimestamp(second.addedAt) - parseBookTimestamp(first.addedAt),
  title: (first, second) =>
    TITLE_COLLATOR.compare(
      formatBookTitle(first.title) || '',
      formatBookTitle(second.title) || '',
    ),
  progress: (first, second) =>
    (Number(second.progress) || 0) - (Number(first.progress) || 0),
}

function matchesFormatFilter(book, formatFilter) {
  const targetFormat = String(formatFilter).trim().toUpperCase()
  return String(book.format || '').trim().toUpperCase() === targetFormat
}

const SEARCHABLE_BOOK_FIELDS = [
  (book) => book.title,
  (book) => book.author,
  (book) => (Array.isArray(book.authors) ? book.authors.join(' ') : ''),
  (book) => book.language,
  (book) => book.format,
]

function createSearchPredicate(query) {
  const tokens = normalizeSearchText(query).split(' ').filter(Boolean)
  if (tokens.length === 0) return null
  const createTokenPredicate = (token) =>
    composeAnyPredicates(
      SEARCHABLE_BOOK_FIELDS.map((readField) =>
        createSubstringPredicate(readField, token),
      ),
    )
  return composePredicates(tokens.map(createTokenPredicate))
}

function collectTargetIds(targets) {
  const list = Array.isArray(targets) ? targets : [targets]
  const ids = []
  const seen = new Set()
  for (const target of list) {
    const id = target && typeof target === 'object' ? target.id : target
    if (id === undefined || id === null || id === '') continue
    const key = String(id)
    if (seen.has(key)) continue
    seen.add(key)
    ids.push(id)
  }
  return ids
}

export function LibraryProvider({ children }) {
  const [books, setBooks] = useState([])
  const [shelves, setShelves] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState('recent')
  const [formatFilter, setFormatFilter] = useState('all')
  const [isScanModalOpen, setScanModalOpen] = useState(false)
  const [moveModalBookIds, setMoveModalBookIds] = useState([])
  const [detailsBook, setDetailsBook] = useState(null)
  const [removeConfirmIds, setRemoveConfirmIds] = useState([])
  const [selectedBookIds, setSelectedBookIds] = useState([])
  const [isSelectionMode, setIsSelectionMode] = useState(false)
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      const [loadedBooks, loadedShelves] = await Promise.all([fetchBooks(), fetchShelves()])
      if (cancelled) return
      setBooks(loadedBooks)
      setShelves(loadedShelves)
      setIsLoading(false)
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const refreshLibrary = useCallback(async () => {
    fetchBooks.clearCache?.()
    fetchShelves.clearCache?.()
    const [loadedBooks, loadedShelves] = await Promise.all([
      fetchBooks(),
      fetchShelves(),
    ])
    const loadedKeys = new Set(loadedBooks.map((book) => String(book.id)))
    setBooks(loadedBooks)
    setShelves(loadedShelves)
    setSelectedBookIds((prev) =>
      prev.filter((id) => loadedKeys.has(String(id))),
    )
    setIsLoading(false)
  }, [])

  const announce = useCallback((message) => {
    setAnnouncement(message)
  }, [])

  const updateSearchQuery = useCallback((nextQuery) => {
    fetchBooks.clearCache?.()
    setSearchQuery((previous) =>
      typeof nextQuery === 'function' ? nextQuery(previous) : nextQuery,
    )
  }, [])

  const dismissAnnouncement = useCallback(() => {
    setAnnouncement('')
  }, [])

  const openScanModal = useCallback(() => setScanModalOpen(true), [])
  const closeScanModal = useCallback(() => setScanModalOpen(false), [])

  const openMoveModal = useCallback((targets) => {
    const ids = collectTargetIds(targets)
    if (ids.length > 0) setMoveModalBookIds(ids)
  }, [])
  const closeMoveModal = useCallback(() => setMoveModalBookIds([]), [])

  const openRemoveConfirm = useCallback((targets) => {
    const ids = collectTargetIds(targets)
    if (ids.length > 0) setRemoveConfirmIds(ids)
  }, [])
  const closeRemoveConfirm = useCallback(() => setRemoveConfirmIds([]), [])

  const openDetailsDrawer = useCallback((book) => setDetailsBook(book), [])
  const closeDetailsDrawer = useCallback(() => setDetailsBook(null), [])

  const moveModalBooks = useMemo(() => {
    if (moveModalBookIds.length === 0) return []
    const booksById = new Map(books.map((book) => [String(book.id), book]))
    return moveModalBookIds
      .map((id) => booksById.get(String(id)))
      .filter(Boolean)
  }, [books, moveModalBookIds])
  const moveModalBook = moveModalBooks[0] ?? null

  const removeConfirmBooks = useMemo(() => {
    if (removeConfirmIds.length === 0) return []
    const booksById = new Map(books.map((book) => [String(book.id), book]))
    return removeConfirmIds
      .map((id) => booksById.get(String(id)))
      .filter(Boolean)
  }, [books, removeConfirmIds])

  const filteredBooks = useMemo(() => {
    const predicate = createSearchPredicate(searchQuery)
    const comparator =
      BOOK_SORT_COMPARATORS[sortBy] || BOOK_SORT_COMPARATORS.recent
    return pipe(
      (items) => (predicate ? items.filter(predicate) : items),
      (items) =>
        formatFilter === 'all'
          ? items
          : items.filter((book) => matchesFormatFilter(book, formatFilter)),
      (items) => [...items].sort(comparator),
    )(books)
  }, [books, searchQuery, sortBy, formatFilter])

  const selectedKeySet = useMemo(
    () => new Set(selectedBookIds.map((id) => String(id))),
    [selectedBookIds],
  )
  const selectedBooks = useMemo(
    () => books.filter((book) => selectedKeySet.has(String(book.id))),
    [books, selectedKeySet],
  )
  const allFilteredSelected = useMemo(
    () =>
      filteredBooks.length > 0 &&
      filteredBooks.every((book) => selectedKeySet.has(String(book.id))),
    [filteredBooks, selectedKeySet],
  )

  const isBookSelected = useCallback(
    (bookId) => selectedKeySet.has(String(bookId)),
    [selectedKeySet],
  )

  const toggleBookSelection = useCallback((bookId) => {
    if (bookId === undefined || bookId === null) return
    const key = String(bookId)
    setSelectedBookIds((prev) =>
      prev.some((id) => String(id) === key)
        ? prev.filter((id) => String(id) !== key)
        : [...prev, bookId],
    )
    setIsSelectionMode(true)
  }, [])

  const selectBooks = useCallback((bookIds) => {
    const ids = collectTargetIds(bookIds)
    if (ids.length === 0) return
    setSelectedBookIds(ids)
    setIsSelectionMode(true)
  }, [])

  const selectAllFiltered = useCallback(() => {
    if (filteredBooks.length === 0) return
    setSelectedBookIds(filteredBooks.map((book) => book.id))
    setIsSelectionMode(true)
  }, [filteredBooks])

  const toggleSelectAllFiltered = useCallback(() => {
    if (allFilteredSelected) {
      setSelectedBookIds([])
      return
    }
    if (filteredBooks.length === 0) return
    setSelectedBookIds(filteredBooks.map((book) => book.id))
    setIsSelectionMode(true)
  }, [allFilteredSelected, filteredBooks])

  const clearSelection = useCallback(() => {
    setSelectedBookIds([])
  }, [])

  const exitSelectionMode = useCallback(() => {
    setSelectedBookIds([])
    setIsSelectionMode(false)
  }, [])

  const toggleSelectionMode = useCallback(() => {
    if (isSelectionMode) {
      setIsSelectionMode(false)
      setSelectedBookIds([])
      return
    }
    setIsSelectionMode(true)
  }, [isSelectionMode])

  const booksByShelf = useCallback(
    (shelfId) =>
      filteredBooks.filter((book) => String(book.shelfId) === String(shelfId)),
    [filteredBooks],
  )

  const updateBookProgress = useCallback(
    async (bookId, { progress, currentPage, lastLocation } = {}) => {
      const clamped = Math.min(100, Math.max(0, Number(progress) || 0))
      setBooks((prev) =>
        prev.map((book) =>
          String(book.id) === String(bookId)
            ? {
                ...book,
                progress: clamped,
                currentPage: Number(currentPage) > 0 ? currentPage : book.currentPage,
                lastLocation: lastLocation ?? book.lastLocation ?? null,
              }
            : book,
        ),
      )
      await apiUpdateProgress(bookId, clamped, lastLocation ?? null)
    },
    [],
  )

  const batchSetFavorite = useCallback(
    async (bookIds, isFavorite) => {
      const ids = collectTargetIds(bookIds)
      if (ids.length === 0) {
        return {
          success: false,
          isFavorite: Boolean(isFavorite),
          bookIds: [],
          updatedCount: 0,
          missingIds: [],
          error: 'No books selected',
        }
      }
      const nextFavorite = Boolean(isFavorite)
      const targetKeys = new Set(ids.map((id) => String(id)))
      const previousFavorites = new Map(
        books
          .filter((book) => targetKeys.has(String(book.id)))
          .map((book) => [String(book.id), Boolean(book.isFavorite)]),
      )

      setBooks((prev) =>
        prev.map((book) =>
          targetKeys.has(String(book.id))
            ? { ...book, isFavorite: nextFavorite }
            : book,
        ),
      )

      const result =
        ids.length === 1
          ? await apiUpdateBookFavorite(ids[0], nextFavorite)
          : await apiUpdateBooksFavorite(ids, nextFavorite)

      if (!result?.success) {
        setBooks((prev) =>
          prev.map((book) => {
            const key = String(book.id)
            if (!targetKeys.has(key) || !previousFavorites.has(key)) {
              return book
            }
            return { ...book, isFavorite: previousFavorites.get(key) }
          }),
        )
        announce(
          ids.length > 1
            ? 'تعذّر تحديث الكتب المفضلة. تحقّق من الاتصال بالخادم المحلي.'
            : 'تعذّر تحديث المفضلة. تحقّق من الاتصال بالخادم المحلي.',
        )
        return result
      }

      const confirmedFavorite =
        typeof result.isFavorite === 'boolean'
          ? result.isFavorite
          : nextFavorite
      if (confirmedFavorite !== nextFavorite) {
        setBooks((prev) =>
          prev.map((book) =>
            targetKeys.has(String(book.id))
              ? { ...book, isFavorite: confirmedFavorite }
              : book,
          ),
        )
      }
      announce(favoriteAnnouncement(confirmedFavorite, ids.length))
      return result
    },
    [announce, books],
  )

  const toggleFavorite = useCallback(
    async (bookId) => {
      const target = books.find((book) => String(book.id) === String(bookId))
      if (!target) return null
      return batchSetFavorite([bookId], !target.isFavorite)
    },
    [batchSetFavorite, books],
  )

  const updateBookMetadata = useCallback(
    async (bookId, updates) => {
      const updated = await apiUpdateBookMetadata(bookId, updates)
      if (!updated) {
        announce('تعذّر حفظ بيانات الكتاب. تحقّق من الاتصال بالخادم المحلي.')
        return null
      }
      setBooks((prev) =>
        prev.map((book) => (String(book.id) === String(bookId) ? { ...book, ...updated } : book)),
      )
      setDetailsBook((prev) =>
        prev && String(prev.id) === String(bookId) ? { ...prev, ...updated } : prev,
      )
      announce(`تم حفظ بيانات كتاب «${updated.title}».`)
      return updated
    },
    [announce],
  )

  const moveBooksToShelf = useCallback(
    async (bookIds, shelfId) => {
      const ids = collectTargetIds(bookIds)
      if (ids.length === 0) {
        return {
          success: false,
          shelfId,
          bookIds: [],
          movedCount: 0,
          moves: [],
          error: 'No books selected',
        }
      }
      const shelf = shelves.find((item) => String(item.id) === String(shelfId))
      const movedKeys = new Set(ids.map((id) => String(id)))
      const previousShelves = new Map(
        books
          .filter((book) => movedKeys.has(String(book.id)))
          .map((book) => [String(book.id), book.shelfId]),
      )

      setBooks((prev) =>
        prev.map((book) =>
          movedKeys.has(String(book.id)) ? { ...book, shelfId } : book,
        ),
      )
      setMoveModalBookIds([])
      const remainingSelected = selectedBookIds.filter(
        (id) => !movedKeys.has(String(id)),
      )
      setSelectedBookIds(remainingSelected)
      if (selectedBookIds.length > 0 && remainingSelected.length === 0) {
        setIsSelectionMode(false)
      }

      const result =
        ids.length === 1
          ? await apiMoveBookToShelf(ids[0], shelfId)
          : await apiMoveBooksToShelf(ids, shelfId)

      if (!result?.success) {
        setBooks((prev) =>
          prev.map((book) => {
            const key = String(book.id)
            if (!movedKeys.has(key) || !previousShelves.has(key)) return book
            return { ...book, shelfId: previousShelves.get(key) }
          }),
        )
        announce(
          ids.length > 1
            ? 'تعذّر نقل الكتب إلى الرف. تحقّق من الاتصال بالخادم المحلي.'
            : 'تعذّر نقل الكتاب إلى الرف. تحقّق من الاتصال بالخادم المحلي.',
        )
        return result
      }

      if (shelf) {
        announce(
          ids.length > 1
            ? `تم نقل ${ids.length} كتب إلى رف «${shelf.name}».`
            : `تم نقل الكتاب إلى رف «${shelf.name}».`,
        )
      }
      return result
    },
    [books, selectedBookIds, shelves, announce],
  )

  const moveBookToShelf = useCallback(
    (bookId, shelfId) => moveBooksToShelf([bookId], shelfId),
    [moveBooksToShelf],
  )

  const removeBooks = useCallback(
    async (bookIds) => {
      const ids = collectTargetIds(bookIds)
      if (ids.length === 0) {
        return {
          success: false,
          removedIds: [],
          removedCount: 0,
          missingIds: [],
          filesDeleted: false,
          error: 'No books selected',
        }
      }
      const removedKeys = new Set(ids.map((id) => String(id)))
      const removedBooks = books.filter((book) =>
        removedKeys.has(String(book.id)),
      )

      const result =
        ids.length === 1
          ? await apiRemoveBook(ids[0])
          : await apiRemoveBooks(ids)

      if (!result?.success) {
        announce(
          ids.length > 1
            ? 'تعذّرت إزالة الكتب من المكتبة. تحقّق من الاتصال بالخادم المحلي.'
            : 'تعذّرت إزالة الكتاب من المكتبة. تحقّق من الاتصال بالخادم المحلي.',
        )
        return result
      }

      setBooks((prev) =>
        prev.filter((book) => !removedKeys.has(String(book.id))),
      )
      const remainingSelected = selectedBookIds.filter(
        (id) => !removedKeys.has(String(id)),
      )
      setSelectedBookIds(remainingSelected)
      if (selectedBookIds.length > 0 && remainingSelected.length === 0) {
        setIsSelectionMode(false)
      }
      setMoveModalBookIds((prev) =>
        prev.filter((id) => !removedKeys.has(String(id))),
      )
      setDetailsBook((prev) =>
        prev && removedKeys.has(String(prev.id)) ? null : prev,
      )
      setRemoveConfirmIds([])

      if (ids.length > 1) {
        announce(
          `تمت إزالة ${ids.length} كتب من المكتبة. الملفات الأصلية على القرص لم تُحذف.`,
        )
      } else {
        const title = removedBooks[0]?.title || 'كتاب بلا عنوان'
        announce(
          `تمت إزالة كتاب «${title}» من المكتبة. الملف الأصلي على القرص لم يُحذف.`,
        )
      }
      return result
    },
    [books, selectedBookIds, announce],
  )

  const confirmRemove = useCallback(async () => {
    if (removeConfirmIds.length === 0) return null
    return removeBooks(removeConfirmIds)
  }, [removeBooks, removeConfirmIds])

  const addShelf = useCallback(async (name) => {
    const trimmed = String(name || '').trim()
    if (!trimmed) return null
    const shelf = await createShelf(trimmed)
    if (!shelf) {
      announce(`تعذّر إنشاء الرف «${trimmed}». قد يكون الاسم مستخدمًا.`)
      return null
    }
    setShelves((prev) => [...prev, shelf])
    announce(`تم إنشاء رف جديد: «${trimmed}».`)
    return shelf
  }, [announce])

  const value = useMemo(
    () => ({
      books,
      shelves,
      isLoading,
      refreshLibrary,
      searchQuery,
      setSearchQuery: updateSearchQuery,
      sortBy,
      setSortBy,
      formatFilter,
      setFormatFilter,
      filteredBooks,
      booksByShelf,
      isScanModalOpen,
      openScanModal,
      closeScanModal,
      moveModalBooks,
      moveModalBook,
      openMoveModal,
      closeMoveModal,
      detailsBook,
      openDetailsDrawer,
      closeDetailsDrawer,
      moveBookToShelf,
      moveBooksToShelf,
      selectedBookIds,
      selectedBooks,
      selectedCount: selectedBooks.length,
      isSelectionMode,
      allFilteredSelected,
      isBookSelected,
      toggleBookSelection,
      selectBooks,
      selectAllFiltered,
      toggleSelectAllFiltered,
      clearSelection,
      exitSelectionMode,
      toggleSelectionMode,
      removeConfirmIds,
      removeConfirmBooks,
      openRemoveConfirm,
      closeRemoveConfirm,
      removeBooks,
      confirmRemove,
      updateBookMetadata,
      updateBookProgress,
      toggleFavorite,
      batchSetFavorite,
      addShelf,
      announcement,
      announce,
      dismissAnnouncement,
    }),
    [
      books,
      shelves,
      isLoading,
      refreshLibrary,
      searchQuery,
      updateSearchQuery,
      sortBy,
      setSortBy,
      formatFilter,
      setFormatFilter,
      filteredBooks,
      booksByShelf,
      isScanModalOpen,
      openScanModal,
      closeScanModal,
      moveModalBooks,
      moveModalBook,
      openMoveModal,
      closeMoveModal,
      detailsBook,
      openDetailsDrawer,
      closeDetailsDrawer,
      moveBookToShelf,
      moveBooksToShelf,
      selectedBookIds,
      selectedBooks,
      isSelectionMode,
      allFilteredSelected,
      isBookSelected,
      toggleBookSelection,
      selectBooks,
      selectAllFiltered,
      toggleSelectAllFiltered,
      clearSelection,
      exitSelectionMode,
      toggleSelectionMode,
      removeConfirmIds,
      removeConfirmBooks,
      openRemoveConfirm,
      closeRemoveConfirm,
      removeBooks,
      confirmRemove,
      updateBookMetadata,
      updateBookProgress,
      toggleFavorite,
      batchSetFavorite,
      addShelf,
      announcement,
      announce,
      dismissAnnouncement,
    ],
  )

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
}

export function useLibrary() {
  const context = useContext(LibraryContext)
  if (!context) {
    throw new Error('useLibrary must be used within LibraryProvider')
  }
  return context
}
