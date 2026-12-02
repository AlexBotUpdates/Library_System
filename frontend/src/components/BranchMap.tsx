import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { LibraryBranch } from '../api/branches'
import type { Dropbox } from '../api/dropboxes'

interface Props {
  branches: LibraryBranch[]
  dropboxes: Dropbox[]
  userCoords: { lat: number; lng: number } | null
  radiusKm?: number
}

interface RouteInfo {
  distanceKm: number
  durationMin: number
}

interface SelectedTarget {
  lat: number
  lng: number
  name: string
}

delete (L.Icon.Default.prototype as { _getIconUrl?: unknown })._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
})

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function createCircleDivIcon(color: string, size = 16): L.DivIcon {
  const half = size / 2
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${half}" cy="${half}" r="${half - 2}" fill="${color}" stroke="#09090b" stroke-width="2" /></svg>`
  return L.divIcon({
    html: svg,
    className: '',
    iconSize: [size, size],
    iconAnchor: [half, half],
    popupAnchor: [0, -half],
  })
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

export default function BranchMap({ branches, dropboxes, userCoords, radiusKm }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markersLayerRef = useRef<L.LayerGroup | null>(null)
  const routeLayerRef = useRef<L.GeoJSON | null>(null)
  const activeRequestRef = useRef<AbortController | null>(null)

  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null)
  const [selectedTarget, setSelectedTarget] = useState<SelectedTarget | null>(null)
  const [routeLoading, setRouteLoading] = useState(false)

  useEffect(() => {
    if (!containerRef.current) return

    const map = L.map(containerRef.current, {
      center: [20.5937, 78.9629],
      zoom: 5,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom: 18,
    }).addTo(map)

    const markersLayer = L.layerGroup().addTo(map)
    mapRef.current = map
    markersLayerRef.current = markersLayer

    return () => {
      activeRequestRef.current?.abort()
      map.remove()
      mapRef.current = null
      markersLayerRef.current = null
      routeLayerRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const markersLayer = markersLayerRef.current
    if (!map || !markersLayer) return

    markersLayer.clearLayers()

    if (!userCoords) {
      if (routeLayerRef.current) {
        routeLayerRef.current.remove()
        routeLayerRef.current = null
      }
      setRouteInfo(null)
      setSelectedTarget(null)
    }

    async function handleTargetClick(target: SelectedTarget) {
      if (!userCoords || !mapRef.current) return

      activeRequestRef.current?.abort()
      const controller = new AbortController()
      activeRequestRef.current = controller
      const timeoutId = window.setTimeout(() => controller.abort(), 8000)

      if (routeLayerRef.current) {
        routeLayerRef.current.remove()
        routeLayerRef.current = null
      }

      setSelectedTarget(target)
      setRouteLoading(true)

      const baseUrl = import.meta.env.VITE_FREEROUTE_API_URL
      const apiKey = import.meta.env.VITE_FREEROUTE_API_KEY
      try {
        if (!baseUrl) {
          throw new Error('Missing FreeRoute URL')
        }

        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        }
        if (apiKey) {
          headers.Authorization = apiKey
        }

        const response = await fetch(`${baseUrl}/v1/directions/driving-car`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            coordinates: [
              [target.lng, target.lat],
              [userCoords.lng, userCoords.lat],
            ],
          }),
          signal: controller.signal,
        })

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`)
        }

        const data = await response.json()
        const feature = data?.features?.[0]
        const geometry = feature?.geometry
        const summary = feature?.properties?.summary

        if (!geometry || typeof summary?.distance !== 'number' || typeof summary?.duration !== 'number') {
          throw new Error('Invalid route response')
        }

        const layer = L.geoJSON(geometry, {
          style: { color: '#3b82f6', weight: 4, opacity: 0.9 },
        }).addTo(mapRef.current)

        routeLayerRef.current = layer
        mapRef.current.fitBounds(layer.getBounds(), { padding: [32, 32] })

        setRouteInfo({
          distanceKm: summary.distance / 1000,
          durationMin: summary.duration / 60,
        })
      } catch (err) {
        if (controller.signal.aborted && activeRequestRef.current !== controller) {
          return
        }
        const dist = haversineKm(userCoords.lat, userCoords.lng, target.lat, target.lng)
        setRouteInfo({ distanceKm: dist, durationMin: -1 })
      } finally {
        window.clearTimeout(timeoutId)
        if (activeRequestRef.current === controller) {
          setRouteLoading(false)
        }
      }
    }

    const branchIcon = createCircleDivIcon('#3b82f6', 16)
    const dropboxIcon = createCircleDivIcon('#f59e0b', 14)
    const userIcon = createCircleDivIcon('#ef4444', 18)

    const boundsPoints: L.LatLngExpression[] = []
    const isWithinRadius = (lat: number, lng: number) => {
      if (!userCoords || !radiusKm) return true
      return haversineKm(userCoords.lat, userCoords.lng, lat, lng) <= radiusKm
    }

    branches.forEach((branch) => {
      if (branch.lat == null || branch.lng == null) return
      const lat = Number(branch.lat)
      const lng = Number(branch.lng)
      if (Number.isNaN(lat) || Number.isNaN(lng) || !isWithinRadius(lat, lng)) return

      const marker = L.marker([lat, lng], { icon: branchIcon })
      const street = escapeHtml(branch.address?.street || '')
      const city = escapeHtml(branch.address?.city || '')
      const phone = escapeHtml(branch.phone || '')
      marker.bindPopup(`<b>${escapeHtml(branch.name)}</b><br>${street}, ${city}<br>${phone}`)
      marker.on('click', () => {
        if (userCoords) {
          void handleTargetClick({ lat, lng, name: branch.name })
        }
      })
      marker.addTo(markersLayer)
      boundsPoints.push([lat, lng])
    })

    dropboxes.forEach((dropbox) => {
      if (dropbox.lat == null || dropbox.lng == null) return
      const lat = Number(dropbox.lat)
      const lng = Number(dropbox.lng)
      if (Number.isNaN(lat) || Number.isNaN(lng) || !isWithinRadius(lat, lng)) return

      const marker = L.marker([lat, lng], { icon: dropboxIcon })
      const branchLabel = escapeHtml(dropbox.branch_name || 'Main')
      marker.bindPopup(`<b>${escapeHtml(dropbox.label)}</b><br>Branch: ${branchLabel}`)
      marker.on('click', () => {
        if (userCoords) {
          void handleTargetClick({ lat, lng, name: dropbox.label })
        }
      })
      marker.addTo(markersLayer)
      boundsPoints.push([lat, lng])
    })

    if (userCoords) {
      const userMarker = L.marker([userCoords.lat, userCoords.lng], { icon: userIcon })
      userMarker.bindPopup('<b>Your Location</b>')
      userMarker.addTo(markersLayer)
      boundsPoints.push([userCoords.lat, userCoords.lng])

      if (radiusKm) {
        L.circle([userCoords.lat, userCoords.lng], {
          radius: radiusKm * 1000,
          color: '#52525b',
          weight: 1,
          fillColor: '#27272a',
          fillOpacity: 0.12,
        }).addTo(markersLayer)
      }

      if (boundsPoints.length > 1) {
        map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 13 })
      } else {
        map.setView([userCoords.lat, userCoords.lng], 11)
      }
    }
  }, [branches, dropboxes, userCoords, radiusKm])

  function handleClearRoute() {
    activeRequestRef.current?.abort()
    if (routeLayerRef.current) {
      routeLayerRef.current.remove()
      routeLayerRef.current = null
    }
    setRouteInfo(null)
    setSelectedTarget(null)
    setRouteLoading(false)
  }

  return (
    <div className="relative bg-[#09090b]">
      <style>{`.leaflet-tile-pane { filter: brightness(0.35) invert(1) contrast(1.2) hue-rotate(200deg); }`}</style>
      <div ref={containerRef} className="h-96 w-full z-0" />

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-800 bg-[#09090b] px-4 py-2.5 text-xs text-neutral-300">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
            <span>Branches</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            <span>Dropboxes</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
            <span>Your GPS</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {routeLoading && selectedTarget && (
            <span className="text-neutral-400">Calculating route to {selectedTarget.name}…</span>
          )}
          {!routeLoading && routeInfo && selectedTarget && (
            <div className="flex items-center gap-3">
              <span className="font-medium text-neutral-100">{selectedTarget.name}:</span>
              <span className="font-mono tabular-nums text-neutral-200">
                {routeInfo.distanceKm.toFixed(1)} km
              </span>
              <span className="text-neutral-400">
                {routeInfo.durationMin === -1
                  ? '(straight-line estimated)'
                  : `${Math.round(routeInfo.durationMin)} min drive`}
              </span>
              <button
                type="button"
                onClick={handleClearRoute}
                className="text-neutral-400 hover:text-neutral-100 underline underline-offset-2 cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}
          {!routeLoading && !routeInfo && (
            <span className="text-neutral-500">
              {userCoords
                ? 'Click any branch or dropbox pin to calculate a route.'
                : 'Enable GPS above to calculate driving routes.'}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
