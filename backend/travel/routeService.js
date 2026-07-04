const { geocodePlace } = require('./geocode')

const GOOGLE_ROUTES_API_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes'

function haversineKm(lat1, lng1, lat2, lng2) {
  const radians = deg => deg * Math.PI / 180
  const earthRadiusKm = 6371
  const dLat = radians(lat2 - lat1)
  const dLng = radians(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLng / 2) ** 2
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

async function getRoute(originName, destinationName) {
  const [origin, destination] = await Promise.all([geocodePlace(originName), geocodePlace(destinationName)])

  const apiKey = process.env.GOOGLE_ROUTES_API_KEY
  if (apiKey) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)
    try {
      const upstream = await fetch(GOOGLE_ROUTES_API_URL, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters',
        },
        body: JSON.stringify({
          origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } },
          destination: { location: { latLng: { latitude: destination.lat, longitude: destination.lng } } },
          travelMode: 'DRIVE',
          routingPreference: 'TRAFFIC_AWARE',
        }),
      })
      if (upstream.ok) {
        const data = await upstream.json()
        const route = data?.routes?.[0]
        const seconds = parseFloat(route?.duration)
        if (Number.isFinite(route?.distanceMeters) && Number.isFinite(seconds)) {
          return {
            origin: origin.name,
            destination: destination.name,
            distance_km: Number((route.distanceMeters / 1000).toFixed(1)),
            duration_minutes: Math.round(seconds / 60),
            source: 'live',
          }
        }
      }
    } catch {
      // fall through to the degraded estimate below
    } finally {
      clearTimeout(timeout)
    }
  }

  // Degraded fallback — clearly labelled as an estimate, never presented as live routing.
  const straightLineKm = haversineKm(origin.lat, origin.lng, destination.lat, destination.lng)
  const roadKm = straightLineKm * 1.3
  return {
    origin: origin.name,
    destination: destination.name,
    distance_km: Number(roadKm.toFixed(1)),
    duration_minutes: Math.round((roadKm / 40) * 60),
    source: 'estimate',
  }
}

module.exports = { getRoute }
