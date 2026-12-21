export interface CorridorLocalityPoint {
  name: string;
  lat: number;
  lng: number;
}

export const CORRIDOR_LOCALITIES_COORDS: CorridorLocalityPoint[] = [
  { name: 'Ciruelos', lat: -34.461778, lng: -71.972047 },
  { name: 'Pueblo de Pañul', lat: -34.495489, lng: -71.96412 },
  { name: 'Pañul', lat: -34.478018, lng: -71.956629 },
  { name: 'Alto Ramírez', lat: -34.481844, lng: -71.904775 },
  { name: 'Barrancas', lat: -34.501639, lng: -71.986232 },
  { name: 'Cáhuil', lat: -34.486898, lng: -72.009676 },
  { name: 'Punta de Lobos', lat: -34.425527, lng: -72.047613 },
  { name: 'Pichilemu', lat: -34.381661, lng: -72.015759 },
];

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function findNearestCorridorLocality(lat: number, lng: number): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return 'Corredor Secano Costero';
  }
  let bestName = CORRIDOR_LOCALITIES_COORDS[0].name;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const point of CORRIDOR_LOCALITIES_COORDS) {
    const dist = haversineKm(lat, lng, point.lat, point.lng);
    if (dist < bestDist) {
      bestDist = dist;
      bestName = point.name;
    }
  }
  return bestName;
}

export interface CapturedCorridorGps {
  lat: number;
  lng: number;
  locality: string;
}

export function captureSilentGps(timeoutMs = 4500): Promise<CapturedCorridorGps | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: CapturedCorridorGps | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    const guardTimer = window.setTimeout(() => finish(null), timeoutMs + 300);

    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          window.clearTimeout(guardTimer);
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          finish({
            lat,
            lng,
            locality: findNearestCorridorLocality(lat, lng),
          });
        },
        () => {
          window.clearTimeout(guardTimer);
          finish(null);
        },
        {
          enableHighAccuracy: true,
          timeout: timeoutMs,
          maximumAge: 60000,
        }
      );
    } catch {
      window.clearTimeout(guardTimer);
      finish(null);
    }
  });
}

export function formatWhatsappDigits(rawPhone?: string): string {
  const digits = String(rawPhone ?? '').replace(/\D/g, '');
  return digits.length >= 8 ? digits : '56984579886';
}
