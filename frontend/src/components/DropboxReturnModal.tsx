import { useState, useEffect, useMemo, FormEvent } from 'react'
import { initiateReturn } from '../api/returns'
import { fetchDropboxes, Dropbox } from '../api/dropboxes'
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from './ui/Dialog'
import { Button } from './ui/Button'
import { Badge } from './ui/Badge'
import { MapPin, AlertCircle, Clock } from 'lucide-react'

interface Props {
  issueId: number
  bookTitle: string
  onClose: () => void
  onSuccess: () => void
}

interface Coords {
  lat: number
  lng: number
}

interface CityOption {
  name: string
  lat: number
  lng: number
}

const SUPPORTED_CITIES: CityOption[] = [
  { name: 'MUMBAI', lat: 19.076, lng: 72.8777 },
  { name: 'DELHI', lat: 28.6304, lng: 77.2177 },
  { name: 'BENGALURU', lat: 12.9716, lng: 77.5946 },
  { name: 'KOLKATA', lat: 22.5726, lng: 88.3639 },
  { name: 'CHENNAI', lat: 13.0827, lng: 80.2707 },
]

const EARTH_RADIUS_KM = 6371.0
const PROXIMITY_RADIUS_KM = 50.0

function calculateHaversineDistance(
  lat1: number | null | undefined,
  lon1: number | null | undefined,
  lat2: number | null | undefined,
  lon2: number | null | undefined
): number | null {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null
  const pLat1 = Number(lat1)
  const pLon1 = Number(lon1)
  const pLat2 = Number(lat2)
  const pLon2 = Number(lon2)
  if (isNaN(pLat1) || isNaN(pLon1) || isNaN(pLat2) || isNaN(pLon2)) return null
  if (pLat1 === pLat2 && pLon1 === pLon2) return 0.0

  const radLat1 = (pLat1 * Math.PI) / 180.0
  const radLat2 = (pLat2 * Math.PI) / 180.0
  const dLat = ((pLat2 - pLat1) * Math.PI) / 180.0
  const dLon = ((pLon2 - pLon1) * Math.PI) / 180.0

  const a =
    Math.sin(dLat / 2.0) * Math.sin(dLat / 2.0) +
    Math.cos(radLat1) * Math.cos(radLat2) * Math.sin(dLon / 2.0) * Math.sin(dLon / 2.0)

  const c = 2.0 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0.0, 1.0 - a)))
  const distance = EARTH_RADIUS_KM * c
  return Math.round(distance * 100.0) / 100.0
}

export default function DropboxReturnModal({ issueId, bookTitle, onClose, onSuccess }: Props) {
  const [allDropboxes, setAllDropboxes] = useState<Dropbox[]>([])
  const [selectedDropbox, setSelectedDropbox] = useState<number | undefined>(undefined)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [geoCoords, setGeoCoords] = useState<Coords | null>(null)
  const [geoStatus, setGeoStatus] = useState<'prompting' | 'acquired' | 'failed'>('prompting')
  const [selectedCity, setSelectedCity] = useState<string>(SUPPORTED_CITIES[0].name)

  const [generatedCode, setGeneratedCode] = useState<string | null>(null)
  const [expiresAt, setExpiresAt] = useState<string | null>(null)

  useEffect(() => {
    fetchDropboxes({ isActive: true, limit: 100 })
      .then((res) => {
        setAllDropboxes(res.items || [])
      })
      .catch((err) => {
        console.error('Failed to load dropboxes:', err)
        setError('Failed to load active dropbox terminals.')
      })
  }, [])

  useEffect(() => {
    if (!navigator.geolocation) {
      setGeoStatus('failed')
      return
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        })
        setGeoStatus('acquired')
      },
      (err) => {
        console.warn('Geolocation sensor unavailable, using city fallback:', err.message)
        setGeoStatus('failed')
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 60000,
      }
    )
  }, [])

  const activeAnchorCoords: Coords = useMemo(() => {
    if (geoStatus === 'acquired' && geoCoords) {
      return geoCoords
    }
    const matchedCity = SUPPORTED_CITIES.find((c) => c.name === selectedCity) || SUPPORTED_CITIES[0]
    return { lat: matchedCity.lat, lng: matchedCity.lng }
  }, [geoStatus, geoCoords, selectedCity])

  const eligibleDropboxes = useMemo(() => {
    if (!activeAnchorCoords) return []

    return allDropboxes
      .map((box) => {
        const computedDist = calculateHaversineDistance(
          activeAnchorCoords.lat,
          activeAnchorCoords.lng,
          box.lat,
          box.lng
        )
        return {
          ...box,
          computedDistanceKm: computedDist,
        }
      })
      .filter((box): box is typeof box & { computedDistanceKm: number } => {
        return box.computedDistanceKm !== null && box.computedDistanceKm <= PROXIMITY_RADIUS_KM
      })
      .sort((a, b) => a.computedDistanceKm - b.computedDistanceKm)
  }, [allDropboxes, activeAnchorCoords])

  useEffect(() => {
    if (eligibleDropboxes.length > 0) {
      if (!selectedDropbox || !eligibleDropboxes.some((b) => b.id === selectedDropbox)) {
        setSelectedDropbox(eligibleDropboxes[0].id)
      }
    } else {
      setSelectedDropbox(undefined)
    }
  }, [eligibleDropboxes, selectedDropbox])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!selectedDropbox) {
      setError('Please select an authorized dropbox terminal within 50km.')
      return
    }

    setError(null)
    setLoading(true)

    try {
      const res = await initiateReturn(issueId, selectedDropbox)
      setGeneratedCode(res.returnCode)
      setExpiresAt(new Date(res.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))
      onSuccess()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Unable to generate return voucher.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={true} onClose={onClose} className="max-w-md">
      {!generatedCode ? (
        <>
          <DialogHeader>
            <div className="flex items-center gap-2 mb-1">
              <Badge variant="outline" className="text-[10px]">Loan #{issueId}</Badge>
            </div>
            <DialogTitle>Smart Dropbox Return</DialogTitle>
            <DialogDescription>
              Select a deposit terminal within 50km to generate your one-time voucher.
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-md border border-neutral-800 bg-neutral-900/60 p-3 mb-4">
            <span className="text-[10px] uppercase tracking-wider text-neutral-500 font-medium block">
              Asset to Return
            </span>
            <span className="text-xs font-semibold text-neutral-200 mt-0.5 block">
              {bookTitle}
            </span>
          </div>

          <div className="rounded-md border border-neutral-800 bg-[#09090b] p-3 text-xs text-neutral-400 mb-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-neutral-300">
                <MapPin className="h-3.5 w-3.5 text-neutral-400" />
                <span>
                  {geoStatus === 'acquired' && geoCoords
                    ? `GPS: ${geoCoords.lat.toFixed(4)}°N, ${geoCoords.lng.toFixed(4)}°E`
                    : 'Location Anchor'}
                </span>
              </span>
              <Badge variant="outline" className="text-[10px]">Radius &le; 50km</Badge>
            </div>

            {geoStatus === 'failed' && (
              <div className="pt-2 border-t border-neutral-800">
                <label className="text-[11px] text-neutral-400 block mb-1">Select Regional Anchor:</label>
                <select
                  className="flex h-8 w-full rounded border border-neutral-800 bg-[#09090b] px-2 text-xs text-neutral-200"
                  value={selectedCity}
                  onChange={(e) => setSelectedCity(e.target.value)}
                >
                  {SUPPORTED_CITIES.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.lat}°N, {c.lng}°E)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-md border border-neutral-800 bg-neutral-900/80 p-2.5 text-xs text-neutral-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-neutral-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-neutral-300">
                Eligible Dropboxes ({eligibleDropboxes.length} available)
              </label>

              {eligibleDropboxes.length > 0 ? (
                <select
                  className="flex h-9 w-full rounded-md border border-neutral-800 bg-[#09090b] px-3 py-1.5 text-xs text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                  value={selectedDropbox}
                  onChange={(e) => setSelectedDropbox(Number(e.target.value))}
                >
                  {eligibleDropboxes.map((box) => (
                    <option key={box.id} value={box.id}>
                      {box.label} ({box.branch_name || 'Main'}) — {box.computedDistanceKm.toFixed(1)} km
                    </option>
                  ))}
                </select>
              ) : (
                <div className="rounded-md border border-dashed border-neutral-800 p-4 text-center text-xs text-neutral-500">
                  No dropbox terminals detected within 50km of anchor.
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={loading || eligibleDropboxes.length === 0 || !selectedDropbox}
              >
                {loading ? 'Generating...' : 'Generate Return Token'}
              </Button>
            </DialogFooter>
          </form>
        </>
      ) : (
        <div className="space-y-4 text-center">
          <DialogHeader className="text-center">
            <DialogTitle>Return Token Issued</DialogTitle>
            <DialogDescription>
              Enter this code at any eligible dropbox terminal before expiry to halt overdue fines.
            </DialogDescription>
          </DialogHeader>

          <div className="my-6 rounded-md border border-neutral-800 bg-neutral-950 p-6 text-center">
            <span className="text-xs text-neutral-500 uppercase tracking-widest block mb-1">Authorization Code</span>
            <div className="font-mono text-3xl font-semibold tracking-widest text-neutral-100 select-all">
              {generatedCode}
            </div>
            <div className="mt-2 flex items-center justify-center gap-1.5 text-xs text-neutral-400">
              <Clock className="h-3 w-3" />
              <span>Valid until {expiresAt}</span>
            </div>
          </div>

          <DialogFooter className="justify-center sm:justify-center">
            <Button onClick={onClose} className="w-full">
              Done
            </Button>
          </DialogFooter>
        </div>
      )}
    </Dialog>
  )
}
