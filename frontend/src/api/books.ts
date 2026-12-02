import api from './axios'

export interface Author {
  id: number
  name: string
}

export interface Category {
  id: number
  name: string
}

export interface BranchAvailability {
  branchId: number
  branchName: string
  totalCopies: number
  availableCopies: number
}

export interface BookCopy {
  id: number
  book_id: number
  book_title?: string
  book_isbn?: string
  branch_id: number
  branch_name: string
  branch_city?: string
  barcode: string
  condition: 'NEW' | 'GOOD' | 'FAIR' | 'POOR' | 'DAMAGED'
  status: 'AVAILABLE' | 'ISSUED' | 'RESERVED' | 'MAINTENANCE' | 'DECOMMISSIONED'
  is_active: boolean
  is_available: boolean
  created_at: string
  updated_at: string
  active_issue?: {
    id: number
    customerId: number
    issuedAt: string
    dueAt: string
    status: string
  } | null
}

export interface Book {
  id: number
  isbn?: string | null
  title: string
  language: string
  publisher?: string | null
  publish_year?: number | null
  description?: string | null
  cover_url?: string | null
  page_count?: number | null
  subjects?: string[]
  is_active: boolean
  created_at: string
  updated_at: string
  authors: Author[]
  categories: Category[]
  total_copies: number
  available_copies: number
  copies?: BookCopy[]
  branches?: BranchAvailability[]
}

export interface BookFilterParams {
  q?: string
  title?: string
  author?: string
  language?: string
  category?: string
  branchId?: number | string
  availableOnly?: boolean | string
  isActive?: boolean | string
  limit?: number
  offset?: number
}

export interface BookFilterOptions {
  languages: string[]
  categories: Category[]
  authors: Author[]
}

export interface BookListResponse {
  items: Book[]
  pagination: {
    total: number
    limit: number
    offset: number
    page: number
    totalPages: number
  }
}

export interface CreateBookPayload {
  title: string
  isbn?: string | null
  language?: string
  publisher?: string | null
  publishYear?: number | null
  description?: string | null
  coverUrl?: string | null
  authorIds?: number[]
  authorNames?: string[]
  categoryIds?: number[]
  categoryNames?: string[]
}

export interface CreateCopyPayload {
  bookId: number
  branchId: number
  barcode: string
  condition?: 'NEW' | 'GOOD' | 'FAIR' | 'POOR' | 'DAMAGED'
  status?: 'AVAILABLE' | 'ISSUED' | 'RESERVED' | 'MAINTENANCE' | 'DECOMMISSIONED'
}

export async function fetchBooks(params: BookFilterParams = {}): Promise<BookListResponse> {
  const res = await api.get('/books', { params })
  return res.data.data
}

export async function fetchBookById(id: number): Promise<Book> {
  const res = await api.get(`/books/${id}`)
  return res.data.data
}

export async function fetchBookFilterOptions(): Promise<BookFilterOptions> {
  const res = await api.get('/books/filters')
  return res.data.data
}

export async function createBook(payload: CreateBookPayload): Promise<Book> {
  const res = await api.post('/books', payload)
  return res.data.data
}

export async function updateBook(id: number, payload: Partial<CreateBookPayload>): Promise<Book> {
  const res = await api.patch(`/books/${id}`, payload)
  return res.data.data
}

export async function deactivateBook(id: number): Promise<{ id: number; is_active: boolean }> {
  const res = await api.delete(`/books/${id}`)
  return res.data.data
}

export async function fetchCopies(params: {
  bookId?: number
  branchId?: number
  status?: string
  barcode?: string
  limit?: number
  offset?: number
} = {}): Promise<{ items: BookCopy[]; pagination: any }> {
  const res = await api.get('/book-copies', { params })
  return res.data.data
}

export async function fetchCopyById(id: number): Promise<BookCopy> {
  const res = await api.get(`/book-copies/${id}`)
  return res.data.data
}

export async function createCopy(payload: CreateCopyPayload): Promise<BookCopy> {
  const res = await api.post('/book-copies', payload)
  return res.data.data
}

export async function updateCopy(
  id: number,
  payload: Partial<Omit<CreateCopyPayload, 'bookId'>> & { isActive?: boolean }
): Promise<BookCopy> {
  const res = await api.patch(`/book-copies/${id}`, payload)
  return res.data.data
}

export async function deactivateCopy(id: number): Promise<any> {
  const res = await api.delete(`/book-copies/${id}`)
  return res.data.data
}
