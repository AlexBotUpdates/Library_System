import { Link } from 'react-router-dom'
import { Book } from '../api/books'
import { Button } from './ui/Button'
import { Badge } from './ui/Badge'
import { Plus, Check, ArrowUpRight } from 'lucide-react'

interface CatalogueCardProps {
  book: Book
  isLibrarian: boolean
  onBorrow: (bookId: number, bookTitle: string) => void
  onAddCopy: (bookId: number) => void
}

export default function CatalogueCard({
  book,
  isLibrarian,
  onBorrow,
  onAddCopy,
}: CatalogueCardProps) {
  const availableCopies = book.available_copies ?? 0
  const totalCopies = book.total_copies ?? 0
  const hasCopies = availableCopies > 0
  const authorDisplay = book.authors?.map((a) => a.name).join(', ') || 'Unknown author'
  const categories = book.categories ?? []
  const visibleCategories = categories.slice(0, 3)
  const extraCategories = categories.length - visibleCategories.length

  return (
    <article className="flex flex-col justify-between rounded-md border border-neutral-800 bg-[#09090b] p-4 text-left transition-colors hover:border-neutral-700">
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant="outline" className="text-xs text-neutral-300">
              {book.language || 'English'}
            </Badge>
            {book.publish_year && (
              <Badge variant="outline" className="text-xs text-neutral-400 tabular-nums">
                {book.publish_year}
              </Badge>
            )}
          </div>

          <Badge
            variant={hasCopies ? 'secondary' : 'outline'}
            className="text-xs tabular-nums shrink-0"
          >
            {hasCopies ? `${availableCopies} of ${totalCopies} available` : 'Unavailable'}
          </Badge>
        </div>

        <h2 className="text-sm font-semibold text-neutral-100 leading-snug line-clamp-2">
          <Link
            to={`/books/${book.id}`}
            className="hover:text-white hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400 rounded-sm"
          >
            {book.title}
          </Link>
        </h2>

        <p className="text-xs text-neutral-400 mt-1 line-clamp-1">
          {authorDisplay}
        </p>

        {visibleCategories.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {visibleCategories.map((cat) => (
              <Badge key={cat.id} variant="muted" className="text-xs text-neutral-300">
                {cat.name}
              </Badge>
            ))}
            {extraCategories > 0 && (
              <span className="text-xs text-neutral-500 tabular-nums">
                +{extraCategories} more
              </span>
            )}
          </div>
        )}

        {book.description && (
          <p className="text-xs text-neutral-400 mt-2.5 line-clamp-2 leading-relaxed">
            {book.description}
          </p>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-neutral-800/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col min-w-0">
          <span className="font-mono text-xs text-neutral-400 truncate">
            ISBN {book.isbn || 'N/A'}
          </span>
          {book.publisher && (
            <span className="text-xs text-neutral-500 truncate max-w-[160px]">
              {book.publisher}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            to={`/books/${book.id}`}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-neutral-800 bg-transparent px-2.5 text-xs font-medium text-neutral-300 hover:bg-neutral-900 hover:text-neutral-100 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400"
          >
            <span>Details</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>

          {isLibrarian ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onAddCopy(book.id)}
              className="h-8 text-xs border border-neutral-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant={hasCopies ? 'default' : 'secondary'}
              size="sm"
              disabled={!hasCopies}
              onClick={() => onBorrow(book.id, book.title)}
              className="h-8 text-xs"
            >
              {hasCopies ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Borrow</span>
                </>
              ) : (
                <span>Unavailable</span>
              )}
            </Button>
          )}
        </div>
      </div>
    </article>
  )
}
