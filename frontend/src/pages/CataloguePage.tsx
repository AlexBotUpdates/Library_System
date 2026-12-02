import { useState, useEffect, useCallback, FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Navbar from '../components/Navbar'
import {
  fetchBooks,
  fetchBookFilterOptions,
  createBook,
  createCopy,
  Book,
  BookFilterOptions,
} from '../api/books'
import { fetchCategories, createCategory, Category } from '../api/categories'
import { fetchBranches, LibraryBranch } from '../api/branches'
import { borrowBook } from '../api/issues'
import CatalogueCard from '../components/CatalogueCard'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Badge } from '../components/ui/Badge'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../components/ui/Dialog'
import {
  Search,
  Plus,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  RefreshCw,
} from 'lucide-react'

const PAGE_LIMIT = 12

export default function CataloguePage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const isLibrarian = user?.role === 'LIBRARIAN'

  const initialBranchParam = searchParams.get('branchId') || ''

  const [books, setBooks] = useState<Book[]>([])
  const [branches, setBranches] = useState<LibraryBranch[]>([])
  const [filterOptions, setFilterOptions] = useState<BookFilterOptions>({
    languages: [],
    categories: [],
    authors: [],
  })
  const [categories, setCategories] = useState<Category[]>([])

  const [searchTerm, setSearchTerm] = useState('')
  const [selectedAuthor, setSelectedAuthor] = useState('')
  const [selectedLanguage, setSelectedLanguage] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('')
  const [selectedBranchId, setSelectedBranchId] = useState(initialBranchParam)
  const [availableOnly, setAvailableOnly] = useState(false)

  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({
    total: 0,
    limit: PAGE_LIMIT,
    offset: 0,
    page: 1,
    totalPages: 1,
  })

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [actionSuccess, setActionSuccess] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [isFineBlockedError, setIsFineBlockedError] = useState(false)

  const [pendingBorrow, setPendingBorrow] = useState<{ bookId: number; bookTitle: string } | null>(null)
  const [borrowBranchId, setBorrowBranchId] = useState<string>('')
  const [borrowLoading, setBorrowLoading] = useState(false)

  const [showAddBookModal, setShowAddBookModal] = useState(false)
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false)
  const [addCopyBookId, setAddCopyBookId] = useState<number | null>(null)

  const [newCatName, setNewCatName] = useState('')
  const [newCatDescription, setNewCatDescription] = useState('')
  const [addingCategory, setAddingCategory] = useState(false)

  const [newTitle, setNewTitle] = useState('')
  const [newIsbn, setNewIsbn] = useState('')
  const [newLanguage, setNewLanguage] = useState('English')
  const [newPublisher, setNewPublisher] = useState('')
  const [newYear, setNewYear] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [newAuthors, setNewAuthors] = useState('')
  const [newCategoryId, setNewCategoryId] = useState('')

  const [newBarcode, setNewBarcode] = useState('')
  const [newBranchId, setNewBranchId] = useState<number>(0)

  const hasActiveFilters = Boolean(
    searchTerm.trim() ||
      selectedAuthor ||
      selectedLanguage ||
      selectedCategory ||
      selectedBranchId ||
      availableOnly
  )

  useEffect(() => {
    const paramBranch = searchParams.get('branchId') || ''
    setSelectedBranchId(paramBranch)
    setPage(1)
  }, [searchParams])

  const loadCatalogue = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await fetchBooks({
        q: searchTerm.trim() || undefined,
        author: selectedAuthor || undefined,
        language: selectedLanguage || undefined,
        category: selectedCategory || undefined,
        branchId: selectedBranchId ? Number(selectedBranchId) : undefined,
        availableOnly: availableOnly || undefined,
        limit: PAGE_LIMIT,
        offset: (page - 1) * PAGE_LIMIT,
      })
      setBooks(res.items || [])
      if (res.pagination) {
        setPagination({
          total: res.pagination.total ?? 0,
          limit: res.pagination.limit ?? PAGE_LIMIT,
          offset: res.pagination.offset ?? 0,
          page: res.pagination.page ?? page,
          totalPages: Math.max(1, res.pagination.totalPages ?? 1),
        })
      }
    } catch (err: any) {
      setLoadError(err.response?.data?.error || 'Unable to load the library catalogue. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [searchTerm, selectedAuthor, selectedLanguage, selectedCategory, selectedBranchId, availableOnly, page])

  const loadCategories = useCallback(async () => {
    try {
      const res: unknown = await fetchCategories()
      const list = Array.isArray(res)
        ? res
        : Array.isArray((res as { categories?: Category[] })?.categories)
          ? (res as { categories: Category[] }).categories
          : []
      setCategories(list)
    } catch (err) {
      console.error('Failed to load categories:', err)
    }
  }, [])

  useEffect(() => {
    fetchBookFilterOptions()
      .then(setFilterOptions)
      .catch((err) => console.error('Failed to load filter options:', err))

    loadCategories()

    fetchBranches({ isActive: true, limit: 100 })
      .then((res) => {
        const items = res.items || []
        setBranches(items)
        if (items.length > 0) {
          setNewBranchId((prev) => (prev > 0 ? prev : items[0].id))
        }
      })
      .catch((err) => console.error('Failed to load branches:', err))
  }, [loadCategories])

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCatalogue()
    }, 200)
    return () => clearTimeout(timer)
  }, [loadCatalogue])

  function handleBranchFilterChange(val: string) {
    setSelectedBranchId(val)
    setPage(1)
    if (val) {
      setSearchParams({ branchId: val }, { replace: true })
    } else if (searchParams.has('branchId')) {
      setSearchParams({}, { replace: true })
    }
  }

  function handleResetFilters() {
    setSearchTerm('')
    setSelectedAuthor('')
    setSelectedLanguage('')
    setSelectedCategory('')
    setSelectedBranchId('')
    setAvailableOnly(false)
    setPage(1)
    if (searchParams.has('branchId')) {
      setSearchParams({}, { replace: true })
    }
  }

  function handleOpenBorrowConfirm(bookId: number, bookTitle: string) {
    if (!user) {
      navigate('/login')
      return
    }
    setActionError(null)
    setActionSuccess(null)
    setIsFineBlockedError(false)
    setBorrowBranchId(selectedBranchId)
    setPendingBorrow({ bookId, bookTitle })
  }

  async function handleConfirmBorrow() {
    if (!pendingBorrow) return
    setBorrowLoading(true)
    setActionError(null)
    setActionSuccess(null)
    setIsFineBlockedError(false)

    try {
      const issue = await borrowBook({
        bookId: pendingBorrow.bookId,
        branchId: borrowBranchId ? Number(borrowBranchId) : undefined,
      })
      const dueStr = issue?.due_at ? new Date(issue.due_at).toLocaleDateString() : '14 days'
      setActionSuccess(`Checked out "${pendingBorrow.bookTitle}". Due date: ${dueStr}.`)
      setPendingBorrow(null)
      loadCatalogue()
    } catch (err: any) {
      const status = err.response?.status
      const message =
        err.response?.data?.error ||
        (status === 409
          ? 'All copies of this title are currently checked out.'
          : 'Failed to borrow book. Please verify availability or account standing.')
      setActionError(message)
      setIsFineBlockedError(status === 403 || /fine|block/i.test(message))
      setPendingBorrow(null)
    } finally {
      setBorrowLoading(false)
    }
  }

  async function handleCreateBook(e: FormEvent) {
    e.preventDefault()
    setActionError(null)
    setActionSuccess(null)
    setIsFineBlockedError(false)
    try {
      await createBook({
        title: newTitle.trim(),
        isbn: newIsbn.trim() || undefined,
        language: newLanguage.trim(),
        publisher: newPublisher.trim() || undefined,
        publishYear: newYear ? parseInt(newYear, 10) : undefined,
        description: newDescription.trim() || undefined,
        authorNames: newAuthors.split(',').map((s) => s.trim()).filter(Boolean),
        categoryIds: newCategoryId ? [Number(newCategoryId)] : [],
      })
      setActionSuccess(`Book "${newTitle}" registered to catalogue.`)
      setShowAddBookModal(false)
      setNewTitle('')
      setNewIsbn('')
      setNewPublisher('')
      setNewYear('')
      setNewDescription('')
      setNewAuthors('')
      setNewCategoryId('')
      loadCatalogue()
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Failed to register book.')
    }
  }

  async function handleCreateCategory(e: FormEvent) {
    e.preventDefault()
    if (!newCatName.trim()) return
    setActionError(null)
    setActionSuccess(null)
    setAddingCategory(true)
    try {
      const created = await createCategory({
        name: newCatName.trim(),
        description: newCatDescription.trim() || undefined,
      })
      await loadCategories()
      setNewCategoryId(String(created.id))
      setActionSuccess(`Category "${created.name}" added.`)
      setShowAddCategoryModal(false)
      setNewCatName('')
      setNewCatDescription('')
    } catch (err: any) {
      const apiErr = err.response?.data?.error
      setActionError(typeof apiErr === 'string' ? apiErr : 'Failed to create category.')
    } finally {
      setAddingCategory(false)
    }
  }

  async function handleAddCopy(e: FormEvent) {
    e.preventDefault()
    if (!addCopyBookId || !newBranchId) return
    setActionError(null)
    setActionSuccess(null)
    setIsFineBlockedError(false)
    try {
      await createCopy({
        bookId: addCopyBookId,
        branchId: newBranchId,
        barcode: newBarcode.trim(),
        condition: 'NEW',
        status: 'AVAILABLE',
      })
      setActionSuccess(`Physical copy barcode ${newBarcode.trim()} linked and marked available.`)
      setAddCopyBookId(null)
      setNewBarcode('')
      loadCatalogue()
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Unable to register barcode.')
    }
  }

  const estimatedDueDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toLocaleDateString()

  return (
    <div className="flex min-h-screen flex-col bg-[#09090b] text-neutral-100">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-800">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <Badge variant="outline" className="text-xs tabular-nums">
                {pagination.total} {pagination.total === 1 ? 'Title' : 'Titles'}
              </Badge>
              {selectedBranchId && branches.length > 0 && (
                <Badge variant="secondary" className="text-xs">
                  {branches.find((b) => String(b.id) === selectedBranchId)?.name || `Branch #${selectedBranchId}`}
                </Badge>
              )}
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-neutral-100">
              {isLibrarian ? 'Inventory & Catalogue' : 'Library Catalogue'}
            </h1>
            <p className="text-xs text-neutral-400 mt-1">
              Search titles by author, language, category, or branch availability.
            </p>
          </div>

          {isLibrarian && (
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowAddCategoryModal(true)}
                className="text-xs gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Category</span>
              </Button>
              <Button
                type="button"
                onClick={() => setShowAddBookModal(true)}
                className="text-xs gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Book</span>
              </Button>
            </div>
          )}
        </div>

        {actionError && (
          <div
            role="alert"
            className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-md border border-rose-900/60 bg-rose-950/30 px-4 py-3 text-xs text-rose-100"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>{actionError}</span>
            </div>
            {isFineBlockedError && (
              <Link
                to="/fines"
                className="inline-flex h-7 items-center justify-center rounded-md border border-rose-800 bg-rose-950/60 px-3 text-xs font-medium text-rose-100 hover:bg-rose-900/60 transition-colors shrink-0"
              >
                View &amp; Pay Fines
              </Link>
            )}
          </div>
        )}

        {actionSuccess && (
          <div
            role="status"
            className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-neutral-800 bg-neutral-900/80 px-4 py-3 text-xs text-neutral-200"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-neutral-300" aria-hidden="true" />
              <span>{actionSuccess}</span>
            </div>
            {!isLibrarian && (
              <Link
                to="/issues"
                className="text-xs font-medium text-neutral-200 underline underline-offset-2 hover:text-white shrink-0"
              >
                Go to My Issues
              </Link>
            )}
          </div>
        )}

        <search
          aria-label="Catalogue filters"
          className="mt-6 block rounded-md border border-neutral-800 bg-[#09090b] p-3"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6 items-center">
            <div className="relative lg:col-span-2">
              <label htmlFor="catalogue-search" className="visually-hidden">
                Search by title, author, or ISBN
              </label>
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-neutral-500" aria-hidden="true" />
              <Input
                id="catalogue-search"
                type="search"
                placeholder="Search title, author, ISBN..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value)
                  setPage(1)
                }}
                className="pl-8 text-xs h-9"
              />
            </div>

            <div>
              <label htmlFor="catalogue-author" className="visually-hidden">
                Filter by author
              </label>
              <select
                id="catalogue-author"
                className="flex h-9 w-full rounded-md border border-neutral-800 bg-[#09090b] px-3 py-1.5 text-xs text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                value={selectedAuthor}
                onChange={(e) => {
                  setSelectedAuthor(e.target.value)
                  setPage(1)
                }}
              >
                <option value="">All Authors</option>
                {filterOptions.authors.map((a) => (
                  <option key={a.id} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="catalogue-language" className="visually-hidden">
                Filter by language
              </label>
              <select
                id="catalogue-language"
                className="flex h-9 w-full rounded-md border border-neutral-800 bg-[#09090b] px-3 py-1.5 text-xs text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                value={selectedLanguage}
                onChange={(e) => {
                  setSelectedLanguage(e.target.value)
                  setPage(1)
                }}
              >
                <option value="">All Languages</option>
                {filterOptions.languages.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="catalogue-category" className="visually-hidden">
                Filter by category
              </label>
              <select
                id="catalogue-category"
                className="flex h-9 w-full rounded-md border border-neutral-800 bg-[#09090b] px-3 py-1.5 text-xs text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value)
                  setPage(1)
                }}
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {typeof c.book_count === 'number' ? `${c.name} (${c.book_count})` : c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="catalogue-branch" className="visually-hidden">
                Filter by branch
              </label>
              <select
                id="catalogue-branch"
                className="flex h-9 w-full rounded-md border border-neutral-800 bg-[#09090b] px-3 py-1.5 text-xs text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                value={selectedBranchId}
                onChange={(e) => handleBranchFilterChange(e.target.value)}
              >
                <option value="">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-neutral-800/80 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex h-8 items-center gap-2 rounded-md border border-neutral-800 bg-[#09090b] px-3 text-xs text-neutral-300 cursor-pointer select-none hover:border-neutral-700">
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => {
                  setAvailableOnly(e.target.checked)
                  setPage(1)
                }}
                className="rounded border-neutral-700 text-neutral-100 focus:ring-0"
              />
              <span>Available copies only</span>
            </label>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="h-8 text-xs text-neutral-300 hover:text-neutral-100"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset filters</span>
              </Button>
            )}
          </div>
        </search>

        <div className="mt-6">
          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading catalogue">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-md border border-neutral-800 bg-[#09090b] p-4 space-y-3 animate-pulse"
                >
                  <div className="flex justify-between gap-2">
                    <div className="h-5 w-24 rounded bg-neutral-900" />
                    <div className="h-5 w-28 rounded bg-neutral-900" />
                  </div>
                  <div className="h-4 w-3/4 rounded bg-neutral-900" />
                  <div className="h-3 w-1/2 rounded bg-neutral-900" />
                  <div className="h-8 w-full rounded bg-neutral-900 mt-4" />
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="rounded-md border border-neutral-800 bg-[#09090b] p-8 text-center space-y-3"
            >
              <AlertCircle className="h-6 w-6 text-rose-400 mx-auto" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-neutral-100">Unable to load catalogue</h2>
                <p className="text-xs text-neutral-400">{loadError}</p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={loadCatalogue}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </Button>
            </div>
          ) : books.length === 0 ? (
            <div className="rounded-md border border-neutral-800 bg-[#09090b] p-12 text-center space-y-3">
              <BookOpen className="h-6 w-6 text-neutral-500 mx-auto" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-neutral-100">No matching books found</h2>
                <p className="text-xs text-neutral-400">
                  {hasActiveFilters
                    ? 'No titles matched your current search or filter criteria.'
                    : 'The library catalogue currently has no registered titles.'}
                </p>
              </div>
              {hasActiveFilters && (
                <Button type="button" variant="outline" size="sm" onClick={handleResetFilters}>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset filters</span>
                </Button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {books.map((book) => (
                  <CatalogueCard
                    key={book.id}
                    book={book}
                    isLibrarian={isLibrarian}
                    onBorrow={handleOpenBorrowConfirm}
                    onAddCopy={(bookId) => setAddCopyBookId(bookId)}
                  />
                ))}
              </div>

              <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-neutral-800 pt-4">
                <p className="text-xs text-neutral-400 tabular-nums">
                  Page {pagination.page} of {pagination.totalPages} &middot; {pagination.total}{' '}
                  {pagination.total === 1 ? 'title' : 'titles'}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-8 text-xs"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Previous</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                    className="h-8 text-xs"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </main>

      <ConfirmDialog
        open={!!pendingBorrow}
        onClose={() => {
          if (!borrowLoading) setPendingBorrow(null)
        }}
        onConfirm={handleConfirmBorrow}
        title="Confirm Book Borrowing"
        description="Standard borrowing period is 14 days from checkout. Returning late incurs daily overdue fines."
        confirmLabel="Confirm Borrow"
        loading={borrowLoading}
        details={
          pendingBorrow && (
            <div className="space-y-3">
              <div>
                <div className="text-neutral-400">Selected title</div>
                <div className="font-medium text-neutral-100 mt-0.5">{pendingBorrow.bookTitle}</div>
              </div>

              {branches.length > 0 && (
                <div className="space-y-1">
                  <label htmlFor="borrow-branch-select" className="text-xs font-medium text-neutral-300 block">
                    Pickup branch (optional)
                  </label>
                  <select
                    id="borrow-branch-select"
                    className="flex h-8 w-full rounded-md border border-neutral-800 bg-[#09090b] px-2.5 text-xs text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                    value={borrowBranchId}
                    onChange={(e) => setBorrowBranchId(e.target.value)}
                  >
                    <option value="">Any branch with an available copy</option>
                    {branches.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.name} ({b.address.city})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-neutral-800 text-xs">
                <span className="text-neutral-400">Estimated due date (14-day loan)</span>
                <span className="font-medium text-neutral-200 tabular-nums">{estimatedDueDate}</span>
              </div>
            </div>
          )
        }
      />

      <Dialog open={showAddBookModal} onClose={() => setShowAddBookModal(false)}>
        <DialogHeader>
          <DialogTitle>Register New Book</DialogTitle>
          <DialogDescription>Add a new publication title to the library catalog repository.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleCreateBook} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="new-book-title" className="text-xs font-medium text-neutral-300">
              Book Title *
            </label>
            <Input
              id="new-book-title"
              type="text"
              placeholder="e.g. Designing Data-Intensive Applications"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="new-book-isbn" className="text-xs font-medium text-neutral-300">
                ISBN
              </label>
              <Input
                id="new-book-isbn"
                type="text"
                placeholder="978-1449373320"
                value={newIsbn}
                onChange={(e) => setNewIsbn(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="new-book-language" className="text-xs font-medium text-neutral-300">
                Language
              </label>
              <Input
                id="new-book-language"
                type="text"
                value={newLanguage}
                onChange={(e) => setNewLanguage(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="new-book-publisher" className="text-xs font-medium text-neutral-300">
                Publisher
              </label>
              <Input
                id="new-book-publisher"
                type="text"
                placeholder="O'Reilly Media"
                value={newPublisher}
                onChange={(e) => setNewPublisher(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="new-book-year" className="text-xs font-medium text-neutral-300">
                Year
              </label>
              <Input
                id="new-book-year"
                type="number"
                placeholder="2017"
                value={newYear}
                onChange={(e) => setNewYear(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="new-book-authors" className="text-xs font-medium text-neutral-300">
              Authors (comma-separated)
            </label>
            <Input
              id="new-book-authors"
              type="text"
              placeholder="Martin Kleppmann"
              value={newAuthors}
              onChange={(e) => setNewAuthors(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="new-book-category" className="text-xs font-medium text-neutral-300">
              Category
            </label>
            <select
              id="new-book-category"
              className="flex h-9 w-full rounded-md border border-neutral-800 bg-[#09090b] px-3 py-1.5 text-xs text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
              value={newCategoryId}
              onChange={(e) => setNewCategoryId(e.target.value)}
            >
              <option value="">Select category (optional)</option>
              {categories.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="new-book-description" className="text-xs font-medium text-neutral-300">
              Description
            </label>
            <textarea
              id="new-book-description"
              className="flex w-full rounded-md border border-neutral-800 bg-[#09090b] px-3 py-1.5 text-xs text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
              rows={3}
              placeholder="Short summary of content..."
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShowAddBookModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Register Title</Button>
          </DialogFooter>
        </form>
      </Dialog>

      <Dialog open={!!addCopyBookId} onClose={() => setAddCopyBookId(null)}>
        <DialogHeader>
          <DialogTitle>Register Physical Copy</DialogTitle>
          <DialogDescription>Attach a physical barcode copy to this title.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleAddCopy} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="new-copy-barcode" className="text-xs font-medium text-neutral-300">
              Barcode Identifier *
            </label>
            <Input
              id="new-copy-barcode"
              type="text"
              placeholder="e.g. BARCODE-1092"
              value={newBarcode}
              onChange={(e) => setNewBarcode(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="new-copy-branch" className="text-xs font-medium text-neutral-300">
              Branch Location *
            </label>
            {branches.length > 0 ? (
              <select
                id="new-copy-branch"
                className="flex h-9 w-full rounded-md border border-neutral-800 bg-[#09090b] px-3 py-1.5 text-xs text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                value={newBranchId}
                onChange={(e) => setNewBranchId(Number(e.target.value))}
                required
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.address.city})
                  </option>
                ))}
              </select>
            ) : (
              <div className="rounded-md border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-neutral-400">
                No active branches loaded. Please create or activate a branch first.
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAddCopyBookId(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={branches.length === 0 || !newBranchId}>
              Register Copy
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      <Dialog open={showAddCategoryModal} onClose={() => setShowAddCategoryModal(false)}>
        <DialogHeader>
          <DialogTitle>Add Category</DialogTitle>
          <DialogDescription>Create a new category for classifying books in the catalogue.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleCreateCategory} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="modal-cat-name" className="text-xs font-medium text-neutral-300">
              Category Name *
            </label>
            <Input
              id="modal-cat-name"
              type="text"
              placeholder="e.g. Computer Science"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="modal-cat-description" className="text-xs font-medium text-neutral-300">
              Description
            </label>
            <textarea
              id="modal-cat-description"
              rows={3}
              placeholder="Optional description of books in this category..."
              value={newCatDescription}
              onChange={(e) => setNewCatDescription(e.target.value)}
              className="flex w-full rounded-md border border-neutral-800 bg-[#09090b] px-3 py-1.5 text-xs text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShowAddCategoryModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={addingCategory || !newCatName.trim()}>
              {addingCategory ? 'Adding...' : 'Add Category'}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  )
}
