import { useState, useEffect, useCallback, useMemo } from 'react'
import { Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import BranchMap from '../components/BranchMap'
import { fetchBranches, LibraryBranch } from '../api/branches'
import { fetchDropboxes, Dropbox } from '../api/dropboxes'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Badge } from '../components/ui/Badge'
import {
  MapPin,
  Phone,
  Mail,
  BookOpen,
  Navigation,
  Search,
  Inbox,
  AlertCircle,
  RefreshCw,
  RotateCcw,
  ArrowRight,
  X,
} from 'lucide-react'

const FALLBACK_CITIES = ['Mumbai', 'Delhi', 'Bengaluru', 'Kolkata', 'Chennai']

export default function BranchesPage() {
  const [branches, setBranches] = useState<LibraryBranch[]>([])
  const [dropboxes, setDropboxes] = useState<Dropbox[]>([])
  const [knownCities, setKnownCities] = useState<string[]>([])

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCity, setSelectedCity] = useState('')

  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [geoLoading, setGeoLoading] = useState(false)
  const [geoStatus, setGeoStatus] = useState<string>(
    'GPS location is optional. Browse all branches or filter by city and address below.'
  )
  const [geoUnavailable, setGeoUnavailable] = useState(false)
  const [radiusKm, setRadiusKm] = useState<number | undefined>(undefined)

  const loadData = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const [branchRes, dropRes] = await Promise.all([
        fetchBranches({
          lat: userCoords?.lat,
          lng: userCoords?.lng,
          radiusKm: userCoords ? radiusKm : undefined,
          search: searchQuery.trim() || undefined,
          city: selectedCity || undefined,
          isActive: true,
          limit: 50,
        }),
        fetchDropboxes({
          lat: userCoords?.lat,
          lng: userCoords?.lng,
          radiusKm: userCoords ? radiusKm : undefined,
          isActive: true,
          limit: 50,
        }),
      ])
      const loadedBranches = branchRes.items || []
      setBranches(loadedBranches)
      setDropboxes(dropRes.items || [])

      setKnownCities((prev) => {
        const merged = new Set(prev)
        loadedBranches.forEach((b) => {
          if (b.address?.city) merged.add(b.address.city)
        })
        return Array.from(merged).sort((a, b) => a.localeCompare(b))
      })
    } catch (err: any) {
      setLoadError(
        err.response?.data?.error || 'Unable to load branch and dropbox directory. Please retry.'
      )
    } finally {
      setLoading(false)
    }
  }, [userCoords, radiusKm, searchQuery, selectedCity])

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData()
    }, 200)
    return () => clearTimeout(timer)
  }, [loadData])

  function handleRequestLocation() {
    if (!navigator.geolocation) {
      setGeoUnavailable(true)
      setGeoStatus(
        'Browser geolocation is unavailable on this device. Use the city selector or search box below to find branches.'
      )
      return
    }

    setGeoLoading(true)
    setGeoUnavailable(false)
    setGeoStatus('Requesting location permission…')

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }
        setUserCoords(coords)
        setRadiusKm((prev) => prev ?? 50)
        setGeoLoading(false)
        setGeoUnavailable(false)
        setGeoStatus(`GPS active (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`)
      },
      (err) => {
        setGeoLoading(false)
        setGeoUnavailable(true)
        if (err.code === err.PERMISSION_DENIED) {
          setGeoStatus(
            'Location permission was denied. Showing directory with manual city and search filters.'
          )
        } else {
          setGeoStatus(
            'Unable to detect current GPS coordinates. Use manual city and search filters below.'
          )
        }
      },
      { timeout: 8000, maximumAge: 60000 }
    )
  }

  function handleClearLocation() {
    setUserCoords(null)
    setRadiusKm(undefined)
    setGeoUnavailable(false)
    setGeoStatus('GPS filter cleared. Showing full branch directory.')
  }

  function handleResetAll() {
    setSearchQuery('')
    setSelectedCity('')
    setRadiusKm(undefined)
  }

  const cityOptions = useMemo(() => {
    if (knownCities.length > 0) return knownCities
    return FALLBACK_CITIES
  }, [knownCities])

  const hasFilters = Boolean(searchQuery.trim() || selectedCity || (userCoords && radiusKm))

  const visibleDropboxes = useMemo(() => {
    if (!searchQuery.trim() && !selectedCity) return dropboxes
    const matchingBranchIds = new Set(branches.map((b) => b.id))
    return dropboxes.filter((d) => matchingBranchIds.has(d.branch_id))
  }, [dropboxes, branches, searchQuery, selectedCity])

  return (
    <div className="flex min-h-screen flex-col bg-[#09090b] text-neutral-100">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-800">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-neutral-100">
              Branches &amp; Smart Dropboxes
            </h1>
            <p className="text-xs text-neutral-400 mt-1">
              Physical library facilities and 24/7 autonomous return dropboxes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {userCoords && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClearLocation}
                className="text-xs text-neutral-300"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear GPS</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRequestLocation}
              disabled={geoLoading}
              className="text-xs border-neutral-800 gap-1.5"
            >
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{geoLoading ? 'Detecting…' : 'Find Nearby (GPS)'}</span>
            </Button>
          </div>
        </div>

        <div
          role="status"
          className={`mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-md border px-4 py-3 text-xs ${
            geoUnavailable
              ? 'border-neutral-700 bg-neutral-900/60 text-neutral-200'
              : 'border-neutral-800 bg-[#09090b] text-neutral-300'
          }`}
        >
          <div className="flex items-start sm:items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-neutral-400 mt-0.5 sm:mt-0" aria-hidden="true" />
            <span>{geoStatus}</span>
          </div>

          {userCoords && (
            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="branch-radius-select" className="text-neutral-400">
                Radius:
              </label>
              <select
                id="branch-radius-select"
                className="h-8 rounded-md border border-neutral-800 bg-[#09090b] px-2.5 text-xs text-neutral-200 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                value={radiusKm || ''}
                onChange={(e) => setRadiusKm(e.target.value ? Number(e.target.value) : undefined)}
              >
                <option value="">All distances</option>
                <option value="5">Within 5 km</option>
                <option value="15">Within 15 km</option>
                <option value="50">Within 50 km</option>
              </select>
            </div>
          )}
        </div>

        <search
          aria-label="Branch and city filters"
          className="mt-4 block rounded-md border border-neutral-800 bg-[#09090b] p-3 space-y-3"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 items-center">
            <div className="relative sm:col-span-2">
              <label htmlFor="branch-search-input" className="visually-hidden">
                Search branches by name, street, or city
              </label>
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-neutral-500" aria-hidden="true" />
              <Input
                id="branch-search-input"
                type="search"
                placeholder="Search branch name, street, or city..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 text-xs h-9"
              />
            </div>

            <div>
              <label htmlFor="branch-city-select" className="visually-hidden">
                Filter by city
              </label>
              <select
                id="branch-city-select"
                className="flex h-9 w-full rounded-md border border-neutral-800 bg-[#09090b] px-3 py-1.5 text-xs text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
              >
                <option value="">All Cities</option>
                {cityOptions.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-800/80">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-neutral-500 mr-1">Cities:</span>
              <button
                type="button"
                onClick={() => setSelectedCity('')}
                className={`rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                  selectedCity === ''
                    ? 'border-neutral-600 bg-neutral-800 text-neutral-100 font-medium'
                    : 'border-neutral-800 bg-transparent text-neutral-400 hover:text-neutral-200'
                }`}
              >
                All
              </button>
              {cityOptions.map((city) => {
                const active = selectedCity.toLowerCase() === city.toLowerCase()
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => setSelectedCity(active ? '' : city)}
                    className={`rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                      active
                        ? 'border-neutral-600 bg-neutral-800 text-neutral-100 font-medium'
                        : 'border-neutral-800 bg-transparent text-neutral-400 hover:text-neutral-200'
                    }`}
                  >
                    {city}
                  </button>
                )
              })}
            </div>

            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetAll}
                className="h-7 text-xs text-neutral-300"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Show all branches</span>
              </Button>
            )}
          </div>
        </search>

        <section className="mt-6 rounded-md border border-neutral-800 overflow-hidden mb-6" aria-label="Branch and dropbox map">
          <BranchMap
            branches={branches}
            dropboxes={visibleDropboxes}
            userCoords={userCoords}
            radiusKm={radiusKm}
          />
        </section>

        {loadError ? (
          <div
            role="alert"
            className="mt-6 rounded-md border border-neutral-800 bg-[#09090b] p-8 text-center space-y-3"
          >
            <AlertCircle className="h-6 w-6 text-rose-400 mx-auto" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-neutral-100">Unable to load locations</h2>
              <p className="text-xs text-neutral-400">{loadError}</p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={loadData}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </Button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="space-y-4" aria-label="Library branches">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
                <h2 className="text-sm font-semibold text-neutral-100 tabular-nums">
                  Branches ({branches.length})
                </h2>
                <span className="text-xs text-neutral-400">Physical facilities</span>
              </div>

              {loading ? (
                <div className="space-y-3" aria-busy="true" aria-label="Loading branches">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border border-neutral-800 bg-[#09090b] p-4 space-y-2.5 animate-pulse"
                    >
                      <div className="h-4 w-1/2 rounded bg-neutral-900" />
                      <div className="h-3 w-3/4 rounded bg-neutral-900" />
                      <div className="h-3 w-2/3 rounded bg-neutral-900" />
                    </div>
                  ))}
                </div>
              ) : branches.length === 0 ? (
                <div className="rounded-md border border-neutral-800 bg-[#09090b] p-8 text-center space-y-3">
                  <MapPin className="h-5 w-5 text-neutral-500 mx-auto" aria-hidden="true" />
                  <p className="text-xs text-neutral-400">
                    No active branches matched your current filter criteria.
                  </p>
                  {hasFilters && (
                    <Button type="button" variant="outline" size="sm" onClick={handleResetAll}>
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Show all branches</span>
                    </Button>
                  )}
                </div>
              ) : (
                branches.map((b) => (
                  <article
                    key={b.id}
                    className="rounded-md border border-neutral-800 bg-[#09090b] p-4 text-left space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-neutral-100">{b.name}</h3>
                        <p className="text-xs text-neutral-400 flex items-start gap-1.5 mt-1">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-neutral-500 mt-0.5" aria-hidden="true" />
                          <span>
                            {b.address.street}, {b.address.city}, {b.address.state}{' '}
                            {b.address.postalCode}
                          </span>
                        </p>
                      </div>

                      {b.distance_km !== null && b.distance_km !== undefined ? (
                        <Badge variant="outline" className="text-xs tabular-nums shrink-0">
                          {Number(b.distance_km).toFixed(1)} km
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs shrink-0">
                          Open
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t border-neutral-800/80 text-xs text-neutral-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-neutral-500" aria-hidden="true" />
                        <span className="tabular-nums">{b.phone || 'Not listed'}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5 text-neutral-500" aria-hidden="true" />
                        <span>{b.email || 'branch@libsys.dev'}</span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-800/80">
                      <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-300 tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <BookOpen className="h-3.5 w-3.5 text-neutral-400" aria-hidden="true" />
                          <span>{b.available_copies ?? 0} available copies</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-neutral-400">
                          <Inbox className="h-3.5 w-3.5 text-neutral-500" aria-hidden="true" />
                          <span>
                            {b.active_dropboxes ?? 0}{' '}
                            {(b.active_dropboxes ?? 0) === 1 ? 'dropbox' : 'dropboxes'}
                          </span>
                        </span>
                      </div>

                      <Link
                        to={`/catalogue?branchId=${b.id}`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-neutral-800 bg-neutral-900 px-3 text-xs font-medium text-neutral-100 hover:bg-neutral-800 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400"
                      >
                        <span>Browse Books</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                ))
              )}
            </section>

            <section className="space-y-4" aria-label="Smart dropboxes">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
                <h2 className="text-sm font-semibold text-neutral-100 tabular-nums">
                  Smart Dropboxes ({visibleDropboxes.length})
                </h2>
                <span className="text-xs text-neutral-400">24/7 deposit terminals</span>
              </div>

              {loading ? (
                <div className="space-y-3" aria-busy="true" aria-label="Loading dropboxes">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border border-neutral-800 bg-[#09090b] p-4 space-y-2.5 animate-pulse"
                    >
                      <div className="h-4 w-1/2 rounded bg-neutral-900" />
                      <div className="h-3 w-2/3 rounded bg-neutral-900" />
                    </div>
                  ))}
                </div>
              ) : visibleDropboxes.length === 0 ? (
                <div className="rounded-md border border-neutral-800 bg-[#09090b] p-8 text-center space-y-3">
                  <Inbox className="h-5 w-5 text-neutral-500 mx-auto" aria-hidden="true" />
                  <p className="text-xs text-neutral-400">
                    No active dropbox terminals found for this selection.
                  </p>
                  {hasFilters && (
                    <Button type="button" variant="outline" size="sm" onClick={handleResetAll}>
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Show all dropboxes</span>
                    </Button>
                  )}
                </div>
              ) : (
                visibleDropboxes.map((box) => (
                  <article
                    key={box.id}
                    className="rounded-md border border-neutral-800 bg-[#09090b] p-4 text-left space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <h3 className="text-sm font-semibold text-neutral-100 truncate">
                          {box.label}
                        </h3>
                        <span className="font-mono text-xs text-neutral-500 shrink-0">
                          #{box.id}
                        </span>
                      </div>
                      {box.distance_km !== null && box.distance_km !== undefined ? (
                        <Badge variant="outline" className="text-xs tabular-nums shrink-0">
                          {Number(box.distance_km).toFixed(1)} km
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs shrink-0">
                          Online
                        </Badge>
                      )}
                    </div>

                    <p className="text-xs text-neutral-400">
                      Supervising branch:{' '}
                      <span className="text-neutral-200">{box.branch_name || 'Main Library'}</span>
                    </p>

                    <div className="pt-2 border-t border-neutral-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-400">
                      <span className="font-mono text-neutral-400">
                        {box.lat != null && box.lng != null
                          ? `GPS ${Number(box.lat).toFixed(4)}, ${Number(box.lng).toFixed(4)}`
                          : 'On-site branch terminal'}
                      </span>
                      <Link
                        to={`/catalogue?branchId=${box.branch_id}`}
                        className="text-xs font-medium text-neutral-300 hover:text-neutral-100 hover:underline underline-offset-2"
                      >
                        Browse branch catalogue
                      </Link>
                    </div>
                  </article>
                ))
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  )
}
