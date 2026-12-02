import * as React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BookOpen, LogOut, Menu, User, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { Button } from './ui/Button'
import { Badge } from './ui/Badge'

function isOutsideDialog(
  e: React.PointerEvent<HTMLDialogElement>,
  dialog: HTMLDialogElement
): boolean {
  const rect = dialog.getBoundingClientRect()
  return (
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom
  )
}

export default function Navbar() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)

  const drawerRef = React.useRef<HTMLDialogElement>(null)
  const pressedOutsideRef = React.useRef(false)
  const closingFromEffectRef = React.useRef(false)
  const drawerId = React.useId()
  const drawerTitleId = React.useId()

  React.useEffect(() => {
    setMobileMenuOpen(false)
  }, [location.pathname])

  React.useEffect(() => {
    const dialog = drawerRef.current
    if (!dialog) return

    if (mobileMenuOpen) {
      if (!dialog.open) {
        dialog.showModal()
      }
    } else if (dialog.open) {
      closingFromEffectRef.current = true
      dialog.close()
    }
  }, [mobileMenuOpen])

  if (!user) return null

  const isLibrarian = user.role === 'LIBRARIAN'

  const customerLinks = [
    { name: 'Dashboard', path: '/dashboard' },
    { name: 'Catalogue', path: '/catalogue' },
    { name: 'My Issues', path: '/issues' },
    { name: 'Returns', path: '/returns' },
    { name: 'Deliveries', path: '/deliveries' },
    { name: 'Fines', path: '/fines' },
    { name: 'Branches', path: '/branches' },
  ]

  const librarianLinks = [
    { name: 'Console', path: '/librarian' },
    { name: 'Inventory', path: '/catalogue' },
    { name: 'Branches', path: '/branches' },
  ]

  const links = isLibrarian ? librarianLinks : customerLinks
  const homePath = isLibrarian ? '/librarian' : '/dashboard'
  const memberIdentifier = isLibrarian
    ? `Staff #${user.employeeCode || user.userId}`
    : `Customer #${user.customerId || user.userId}`

  function handleDrawerClose() {
    if (closingFromEffectRef.current) {
      closingFromEffectRef.current = false
      return
    }
    setMobileMenuOpen(false)
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDialogElement>) {
    const dialog = drawerRef.current
    if (!dialog) return
    pressedOutsideRef.current = isOutsideDialog(e, dialog)
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDialogElement>) {
    const dialog = drawerRef.current
    if (!dialog || !dialog.open) {
      pressedOutsideRef.current = false
      return
    }
    const releasedOutside = isOutsideDialog(e, dialog)
    if (
      pressedOutsideRef.current &&
      releasedOutside &&
      !('closedBy' in HTMLDialogElement.prototype)
    ) {
      dialog.close()
    }
    pressedOutsideRef.current = false
  }

  const closedByProps = {
    closedby: 'any',
  } as React.HTMLAttributes<HTMLDialogElement>

  return (
    <header className="sticky top-0 z-40 w-full border-b border-neutral-800 bg-[#09090b]">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            to={homePath}
            className="flex items-center gap-2 text-sm font-semibold tracking-tight text-neutral-100 hover:text-white transition-colors"
          >
            <BookOpen className="h-4 w-4 text-neutral-300" aria-hidden="true" />
            <span>LibSys</span>
            <Badge variant="outline" className="text-xs text-neutral-400">
              {isLibrarian ? 'Staff' : 'Customer'}
            </Badge>
          </Link>

          <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-1">
            {links.map((link) => {
              const active = location.pathname === link.path
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  aria-current={active ? 'page' : undefined}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-neutral-800 text-neutral-100'
                      : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900'
                  }`}
                >
                  {link.name}
                </Link>
              )
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {!isLibrarian ? (
            <Link
              to="/profile"
              title="View and edit your profile"
              aria-current={location.pathname === '/profile' ? 'page' : undefined}
              className={`hidden sm:inline-flex items-center gap-2.5 rounded-md border px-2.5 py-1 transition-colors ${
                location.pathname === '/profile'
                  ? 'border-neutral-700 bg-neutral-800/80 text-neutral-100'
                  : 'border-transparent hover:border-neutral-800 hover:bg-neutral-900 text-neutral-300'
              }`}
            >
              <div className="flex flex-col text-right">
                <span className="text-xs font-medium text-neutral-200 leading-tight">
                  {user.fullName || user.email}
                </span>
                <span className="text-xs text-neutral-400 tabular-nums leading-tight">
                  {memberIdentifier}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-sm border border-neutral-800 bg-neutral-900 px-1.5 py-0.5 text-xs text-neutral-300">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Profile</span>
              </span>
            </Link>
          ) : (
            <div className="hidden sm:flex flex-col text-right pr-1">
              <span className="text-xs font-medium text-neutral-200 leading-tight">
                {user.fullName || user.email}
              </span>
              <span className="text-xs text-neutral-400 font-mono leading-tight">
                {memberIdentifier}
              </span>
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={logout}
            className="hidden sm:inline-flex text-xs text-neutral-300 hover:text-neutral-100 border-neutral-800 h-8 gap-1.5"
            title="Sign out of system"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Log out</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden h-9 w-9 border-neutral-800 text-neutral-300 hover:text-neutral-100"
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
            aria-controls={drawerId}
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <dialog
        id={drawerId}
        ref={drawerRef}
        aria-labelledby={drawerTitleId}
        onClose={handleDrawerClose}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        {...closedByProps}
        className="ml-auto mr-0 my-0 h-dvh max-h-dvh w-72 max-w-[85vw] border-l border-neutral-800 bg-[#09090b] p-5 text-neutral-100 backdrop:bg-black/80"
      >
        <div className="flex h-full flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-neutral-300" aria-hidden="true" />
                <h1 id={drawerTitleId} className="text-sm font-semibold text-neutral-100">
                  Navigation
                </h1>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-sm p-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400 cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-md border border-neutral-800 bg-neutral-950 px-3 py-2.5">
              <div className="text-xs font-medium text-neutral-100 truncate">
                {user.fullName || user.email}
              </div>
              <div className="text-xs text-neutral-400 tabular-nums mt-0.5">
                {memberIdentifier}
              </div>
            </div>

            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {links.map((link) => {
                const active = location.pathname === link.path
                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-neutral-800 text-neutral-100'
                        : 'text-neutral-400 hover:bg-neutral-900 hover:text-neutral-100'
                    }`}
                  >
                    {link.name}
                  </Link>
                )
              })}

              {!isLibrarian && (
                <Link
                  to="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={location.pathname === '/profile' ? 'page' : undefined}
                  className={`mt-1 flex items-center gap-2 rounded-md border-t border-neutral-800/80 px-3 py-2.5 text-sm font-medium transition-colors ${
                    location.pathname === '/profile'
                      ? 'bg-neutral-800 text-neutral-100'
                      : 'text-neutral-300 hover:bg-neutral-900 hover:text-neutral-100'
                  }`}
                >
                  <User className="h-4 w-4" aria-hidden="true" />
                  <span>Profile</span>
                </Link>
              )}
            </nav>
          </div>

          <div className="border-t border-neutral-800 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setMobileMenuOpen(false)
                logout()
              }}
              className="w-full justify-center gap-2 text-xs text-neutral-300 hover:text-neutral-100 border-neutral-800"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log out</span>
            </Button>
          </div>
        </div>
      </dialog>
    </header>
  )
}
