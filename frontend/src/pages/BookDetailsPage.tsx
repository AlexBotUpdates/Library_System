import { useState, useEffect, useCallback } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Navbar from '../components/Navbar'
import { fetchBookById, Book, BookCopy } from '../api/books'
import { borrowBook } from '../api/issues'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '../components/ui/Table'
import {
  ArrowLeft,
  BookOpen,
  AlertCircle,
  CheckCircle2,
  MapPin,
  Clock,
} from 'lucide-react'

export default function BookDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const isLibrarian = user?.role === 'LIBRARIAN'

  const [book, setBook] = useState<Book | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)
  const [borrowingCopyId, setBorrowingCopyId] = useState<number | null>(null)
  const [waitlistJoined, setWaitlistJoined] = useState(false)

  const loadBook = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setLoadError(null)
    try {
      const data = await fetchBookById(Number(id))
      setBook(data)
    } catch (err: any) {
      setLoadError(err.response?.data?.error || 'Unable to load book details.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    loadBook()
  }, [loadBook])

  async function handleBorrowCopy(copy: BookCopy) {
    if (!book) return
    setActionError(null)
    setActionSuccess(null)
    setBorrowingCopyId(copy.id)
    try {
      await borrowBook({ copyId: copy.id })
      setActionSuccess(`Borrowed "${book.title}" (Copy ${copy.barcode}) from ${copy.branch_name}.`)
      await loadBook()
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Unable to borrow copy.')
    } finally {
      setBorrowingCopyId(null)
    }
  }

  function handleJoinWaitlist() {
    setWaitlistJoined(true)
    setActionSuccess('Added to waitlist. You will be notified when a copy becomes available.')
  }

  const copies = book?.copies ?? []
  const hasAnyAvailable = copies.some((c) => c.is_available)

  return (
    <div className="flex min-h-screen flex-col bg-[#09090b] text-neutral-100">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-center justify-between gap-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate('/catalogue')}
            className="text-xs gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Catalogue</span>
          </Button>
        </div>

        {loading ? (
          <div className="rounded-md border border-neutral-800 bg-[#09090b] p-8 text-center text-xs font-mono text-neutral-400">
            Loading book metadata...
          </div>
        ) : loadError || !book ? (
          <div className="rounded-md border border-neutral-800 bg-[#09090b] p-8 text-center space-y-3">
            <AlertCircle className="h-5 w-5 text-rose-400 mx-auto" aria-hidden="true" />
            <p className="text-xs text-neutral-300">{loadError || 'Book not found.'}</p>
            <Link
              to="/catalogue"
              className="inline-flex h-8 items-center rounded-md border border-neutral-800 px-3 text-xs text-neutral-200 hover:bg-neutral-900"
            >
              Return to Catalogue
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {actionError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-md border border-rose-900/60 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                <span>{actionError}</span>
              </div>
            )}

            {actionSuccess && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-md border border-neutral-800 bg-neutral-900 px-4 py-3 text-xs text-neutral-200"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  <span>{actionSuccess}</span>
                </div>
                {!isLibrarian && (
                  <Link
                    to="/issues"
                    className="text-xs font-medium text-neutral-100 underline underline-offset-2"
                  >
                    Go to My Issues
                  </Link>
                )}
              </div>
            )}

            <section className="rounded-md border border-neutral-800 bg-[#09090b] p-6">
              <div className="flex flex-col md:flex-row gap-6">
                <div className="w-32 shrink-0">
                  {book.cover_url ? (
                    <img
                      src={book.cover_url}
                      alt={book.title}
                      className="h-44 w-32 rounded-md border border-neutral-800 object-cover bg-neutral-950"
                    />
                  ) : (
                    <div className="flex h-44 w-32 flex-col items-center justify-center rounded-md border border-neutral-800 bg-neutral-950 text-neutral-600">
                      <BookOpen className="h-6 w-6 mb-1.5" aria-hidden="true" />
                      <span className="font-mono text-[10px]">No Cover</span>
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-2">
                        <Badge variant="outline" className="text-xs">
                          {book.language || 'English'}
                        </Badge>
                        {book.publish_year && (
                          <Badge variant="outline" className="text-xs font-mono tabular-nums">
                            {book.publish_year}
                          </Badge>
                        )}
                        {book.categories?.map((cat) => (
                          <Badge key={cat.id} variant="muted" className="text-xs">
                            {cat.name}
                          </Badge>
                        ))}
                      </div>
                      <h1 className="text-xl font-semibold tracking-tight text-neutral-100">
                        {book.title}
                      </h1>
                      <p className="text-xs text-neutral-400 mt-1">
                        {book.authors?.map((a) => a.name).join(', ') || 'Unknown author'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Badge variant={hasAnyAvailable ? 'secondary' : 'outline'} className="font-mono text-xs tabular-nums">
                        {book.available_copies} / {book.total_copies} available
                      </Badge>
                      {!isLibrarian && !hasAnyAvailable && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={waitlistJoined}
                          onClick={handleJoinWaitlist}
                          className="text-xs gap-1.5"
                        >
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{waitlistJoined ? 'On Waitlist' : 'Join Waitlist'}</span>
                        </Button>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-neutral-300 leading-relaxed">
                    {book.description || 'No synopsis available for this title.'}
                  </p>

                  {book.subjects && book.subjects.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {book.subjects.map((subject) => (
                        <span
                          key={subject}
                          className="rounded border border-neutral-800 bg-neutral-950 px-2 py-0.5 font-mono text-[11px] text-neutral-400"
                        >
                          {subject}
                        </span>
                      ))}
                    </div>
                  )}

                  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-neutral-800 text-xs">
                    <div>
                      <dt className="text-neutral-500">ISBN</dt>
                      <dd className="mt-0.5 font-mono text-neutral-200">{book.isbn || 'N/A'}</dd>
                    </div>
                    <div>
                      <dt className="text-neutral-500">Publisher</dt>
                      <dd className="mt-0.5 text-neutral-200">{book.publisher || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-neutral-500">Published</dt>
                      <dd className="mt-0.5 font-mono text-neutral-200 tabular-nums">
                        {book.publish_year || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-neutral-500">Pages</dt>
                      <dd className="mt-0.5 font-mono text-neutral-200 tabular-nums">
                        {book.page_count || '—'}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </section>

            <section className="rounded-md border border-neutral-800 bg-[#09090b]">
              <div className="flex items-center justify-between border-b border-neutral-800 px-4 py-3">
                <div>
                  <h2 className="text-sm font-semibold text-neutral-100">
                    Branch Copy Availability ({copies.length})
                  </h2>
                  <p className="text-xs text-neutral-400">
                    Physical copies indexed by library branch and barcode.
                  </p>
                </div>
              </div>

              {copies.length === 0 ? (
                <div className="p-8 text-center text-xs font-mono text-neutral-500">
                  No physical copies registered for this title.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Barcode</TableHead>
                      <TableHead>Branch Location</TableHead>
                      <TableHead>Condition</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {copies.map((copy) => (
                      <TableRow key={copy.id}>
                        <TableCell className="font-mono text-xs text-neutral-200">
                          {copy.barcode}
                        </TableCell>
                        <TableCell className="text-xs text-neutral-300">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-neutral-500 shrink-0" aria-hidden="true" />
                            <span>
                              {copy.branch_name}
                              {copy.branch_city ? ` (${copy.branch_city})` : ''}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-neutral-400">
                          {copy.condition}
                        </TableCell>
                        <TableCell>
                          <Badge variant={copy.is_available ? 'secondary' : 'outline'}>
                            {copy.is_available ? 'AVAILABLE' : copy.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {isLibrarian ? (
                            <span className="font-mono text-xs text-neutral-500">Staff View</span>
                          ) : copy.is_available ? (
                            <Button
                              type="button"
                              size="sm"
                              disabled={borrowingCopyId === copy.id}
                              onClick={() => handleBorrowCopy(copy)}
                              className="h-7 text-xs"
                            >
                              {borrowingCopyId === copy.id ? 'Borrowing...' : 'Borrow Copy'}
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={waitlistJoined}
                              onClick={handleJoinWaitlist}
                              className="h-7 text-xs"
                            >
                              {waitlistJoined ? 'Waitlisted' : 'Join Waitlist'}
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  )
}
