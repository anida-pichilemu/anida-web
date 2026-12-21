import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Check,
  Compass,
  Download,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  Save,
  Search,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { AnidaIsotipo, AnidaWordmark } from './AnidaBrand';
import type { WorkshopContactConfig } from '../types/species';

interface AdminContactMapTabProps {
  initialContact: WorkshopContactConfig;
  adminKey: string;
  onSaved: (contact: WorkshopContactConfig) => void;
  onAuthExpired: () => void;
}

type MapLayerType = 'light' | 'satellite';

const PRESET_LOCALITIES = [
  { label: 'Hito Pañul y Cruce Pañul', lat: -34.478018, lng: -71.956629, sector: 'Sector Pañul' },
  { label: 'Pueblo de Pañul · Centro Alfarero', lat: -34.495489, lng: -71.96412, sector: 'Pueblo de Pañul' },
  { label: 'Ciruelos', lat: -34.461778, lng: -71.972047, sector: 'Sector Ciruelos' },
  { label: 'Alto Ramírez', lat: -34.481844, lng: -71.904775, sector: 'Alto Ramírez' },
  { label: 'Salinas de Barrancas', lat: -34.501639, lng: -71.986232, sector: 'Salinas de Barrancas' },
  { label: 'Cáhuil', lat: -34.486898, lng: -72.009676, sector: 'Cáhuil' },
  { label: 'Punta de Lobos', lat: -34.425527, lng: -72.047613, sector: 'Punta de Lobos' },
  { label: 'Pichilemu', lat: -34.381661, lng: -72.015759, sector: 'Pichilemu' },
];

function tryExtractCoordsFromText(text: string): { lat: number; lng: number } | null {
  const clean = text.trim();
  if (!clean) return null;

  // 1. Check for Google Maps URL with @lat,lng or q=lat,lng or ll=lat,lng
  const urlCoordMatch = clean.match(/[@?&](?:q|ll)?=?(-?\d{1,2}\.\d{3,}),(-?\d{1,3}\.\d{3,})/i);
  if (urlCoordMatch) {
    const lat = Number.parseFloat(urlCoordMatch[1]);
    const lng = Number.parseFloat(urlCoordMatch[2]);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) return { lat, lng };
  }

  // 2. Direct format "-34.448, -71.933" or "-34.448 -71.933"
  const directMatch = clean.match(/^(-?\d{1,2}\.\d+)[,\s]+(-?\d{1,3}\.\d+)$/);
  if (directMatch) {
    const lat = Number.parseFloat(directMatch[1]);
    const lng = Number.parseFloat(directMatch[2]);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) return { lat, lng };
  }

  return null;
}

export const AdminContactMapTab: React.FC<AdminContactMapTabProps> = ({
  initialContact,
  adminKey,
  onSaved,
  onAuthExpired,
}) => {
  const [form, setForm] = useState<WorkshopContactConfig>(() => ({
    ...initialContact,
    lat: Number.isFinite(initialContact?.lat) && initialContact.lat !== 0 ? initialContact.lat : -34.478018,
    lng: Number.isFinite(initialContact?.lng) && initialContact.lng !== 0 ? initialContact.lng : -71.956629,
  }));
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [activeLayer, setActiveLayer] = useState<MapLayerType>('light');
  const [gpsLoading, setGpsLoading] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<Array<{ label: string; lat: number; lng: number }>>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const lightLayerRef = useRef<L.TileLayer | null>(null);
  const satLayerRef = useRef<L.TileLayer | null>(null);

  useEffect(() => {
    if (initialContact) {
      setForm((prev) => ({
        ...prev,
        ...initialContact,
        lat: Number.isFinite(initialContact.lat) && initialContact.lat !== 0 ? initialContact.lat : prev.lat,
        lng: Number.isFinite(initialContact.lng) && initialContact.lng !== 0 ? initialContact.lng : prev.lng,
      }));
    }
  }, [initialContact]);

  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapRef.current) return;

    const initialLat = Number.isFinite(form.lat) ? form.lat : -34.478018;
    const initialLng = Number.isFinite(form.lng) ? form.lng : -71.956629;

    const map = L.map(el, {
      center: [initialLat, initialLng],
      zoom: 14,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    // Esri World Topo Map - clean cartographic relief & roads without API key watermarks
    const lightLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        maxNativeZoom: 18,
        attribution: 'Map &copy; Esri, HERE, Garmin, OpenStreetMap',
      }
    );

    // Esri World Imagery Satellite layer
    const satLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 18,
        attribution: 'Tiles &copy; Esri',
      }
    );

    lightLayer.addTo(map);
    lightLayerRef.current = lightLayer;
    satLayerRef.current = satLayer;

    const icon = L.divIcon({
      className: 'anida-workshop-pin',
      iconSize: [34, 34],
      iconAnchor: [17, 34],
      html: `<div style="width:34px;height:34px;display:flex;align-items:center;justify-content:center;border-radius:9999px 9999px 9999px 0;transform:rotate(-45deg);background:#1b362d;border:3px solid #c8a642;box-shadow:0 4px 14px rgba(27,54,45,0.5);"><div style="width:10px;height:10px;border-radius:9999px;background:#fffdf9;transform:rotate(45deg);"></div></div>`,
    });

    const marker = L.marker([initialLat, initialLng], {
      draggable: true,
      icon,
    }).addTo(map);

    marker.bindPopup(`<strong>Ubicación de ANIDA</strong><br>${form.sector || 'Taller de Secano'}`);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      const nextLat = Number(pos.lat.toFixed(6));
      const nextLng = Number(pos.lng.toFixed(6));
      setForm((prev) => ({ ...prev, lat: nextLat, lng: nextLng }));
      setStatusMsg(`Marcador fijado en: ${nextLat}, ${nextLng}`);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      const nextLat = Number(e.latlng.lat.toFixed(6));
      const nextLng = Number(e.latlng.lng.toFixed(6));
      setForm((prev) => ({ ...prev, lat: nextLat, lng: nextLng }));
      setStatusMsg(`Marcador fijado en: ${nextLat}, ${nextLng}`);
    });

    mapRef.current = map;
    markerRef.current = marker;

    const timer = window.setTimeout(() => map.invalidateSize(), 200);
    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      lightLayerRef.current = null;
      satLayerRef.current = null;
    };
  }, []);

  // Sync marker position when form.lat or form.lng change
  useEffect(() => {
    if (markerRef.current && Number.isFinite(form.lat) && Number.isFinite(form.lng)) {
      markerRef.current.setLatLng([form.lat, form.lng]);
    }
  }, [form.lat, form.lng]);

  const handleSwitchLayer = (type: MapLayerType) => {
    setActiveLayer(type);
    const map = mapRef.current;
    if (!map || !lightLayerRef.current || !satLayerRef.current) return;

    if (type === 'satellite') {
      map.removeLayer(lightLayerRef.current);
      satLayerRef.current.addTo(map);
    } else {
      map.removeLayer(satLayerRef.current);
      lightLayerRef.current.addTo(map);
    }
  };

  const handleSearchOrExtract = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;

    setSearchError(null);
    setSearchResults([]);

    // 1. First, check if user pasted coordinates or a Google Maps link directly
    const extracted = tryExtractCoordsFromText(query);
    if (extracted) {
      setForm((prev) => ({
        ...prev,
        lat: Number(extracted.lat.toFixed(6)),
        lng: Number(extracted.lng.toFixed(6)),
      }));
      if (mapRef.current) {
        mapRef.current.setView([extracted.lat, extracted.lng], 15);
      }
      setStatusMsg(`Coordenadas extraídas exitosamente: ${extracted.lat}, ${extracted.lng}`);
      return;
    }

    // 2. Otherwise, geocode query with Nominatim
    setSearching(true);
    try {
      const term = query.toLowerCase().includes('chile') ? query : `${query}, Pichilemu, O'Higgins, Chile`;
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(term)}&limit=5`;
      const res = await fetch(url, {
        headers: { 'Accept-Language': 'es' },
      });
      if (!res.ok) {
        throw new Error('No se pudo consultar el servicio de búsqueda.');
      }
      const data = (await res.json()) as Array<{ display_name: string; lat: string; lon: string }>;
      if (!data || data.length === 0) {
        setSearchError('No se encontraron resultados para esa búsqueda. Intenta con "Pañul", "Cruce Pañul", "Pichilemu" o pega las coordenadas.');
        return;
      }

      if (data.length === 1) {
        const item = data[0];
        const lat = Number.parseFloat(item.lat);
        const lng = Number.parseFloat(item.lon);
        setForm((prev) => ({
          ...prev,
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          sector: prev.sector || item.display_name.split(',')[0],
        }));
        if (mapRef.current) {
          mapRef.current.setView([lat, lng], 15);
        }
        setStatusMsg(`Ubicación encontrada: ${item.display_name.split(',').slice(0, 2).join(',')}`);
      } else {
        setSearchResults(
          data.map((d) => ({
            label: d.display_name,
            lat: Number.parseFloat(d.lat),
            lng: Number.parseFloat(d.lon),
          }))
        );
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Error al buscar ubicación.');
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSearchResult = (result: { label: string; lat: number; lng: number }) => {
    const lat = Number(result.lat.toFixed(6));
    const lng = Number(result.lng.toFixed(6));
    setForm((prev) => ({
      ...prev,
      lat,
      lng,
      sector: prev.sector || result.label.split(',')[0],
    }));
    setSearchResults([]);
    setSearchQuery('');
    if (mapRef.current) {
      mapRef.current.setView([lat, lng], 15);
    }
    setStatusMsg(`Ubicación seleccionada: ${result.label.split(',').slice(0, 2).join(',')}`);
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setStatusMsg('La geolocalización no está soportada en este navegador.');
      return;
    }
    setGpsLoading(true);
    setStatusMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setForm((prev) => ({ ...prev, lat, lng }));
        if (mapRef.current) {
          mapRef.current.setView([lat, lng], 16);
        }
        setStatusMsg(`Ubicación fijada con tu GPS actual: ${lat}, ${lng}`);
      },
      (err) => {
        setGpsLoading(false);
        setStatusMsg(`No se pudo obtener el GPS: ${err.message}. Puedes ingresar o pegar las coordenadas manualmente.`);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleApplyPreset = (p: typeof PRESET_LOCALITIES[number]) => {
    setForm((prev) => ({
      ...prev,
      lat: p.lat,
      lng: p.lng,
      sector: p.sector,
    }));
    if (mapRef.current) {
      mapRef.current.setView([p.lat, p.lng], 15);
    }
    setStatusMsg(`Punto fijado en ${p.label}`);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api?action=admin-save-contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify(form),
      });
      if (res.status === 403) {
        onAuthExpired();
        return;
      }
      const data = (await res.json()) as { ok?: boolean; contact?: WorkshopContactConfig };
      if (!res.ok || !data.ok || !data.contact) {
        setStatusMsg('No se pudieron guardar los datos de contacto.');
        return;
      }
      onSaved(data.contact);
      setStatusMsg('¡Ubicación del taller y datos de contacto guardados correctamente!');
    } catch {
      setStatusMsg('Error de red al guardar la ubicación.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSave} className="space-y-4 rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-5">
      <div>
        <h3 className="flex items-center gap-2 font-serif-editorial text-2xl font-semibold text-[#1b362d]">
          <MapPin className="h-5 w-5 text-[#8c5a3c]" aria-hidden="true" />
          <span>Datos Públicos de Contacto y Ubicación en Mapa</span>
        </h3>
        <p className="mt-1 text-xs text-[#1b362d]/75">
          Configura tus canales de contacto y <strong>haz clic en el mapa, arrastra el pin, búscalo por nombre o pega las coordenadas</strong> para fijar la ubicación exacta del taller.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="block text-[11px] font-bold text-[#1b362d]">WhatsApp</label>
          <input
            type="text"
            value={form.whatsapp}
            onChange={(e) => setForm((p) => ({ ...p, whatsapp: e.target.value }))}
            placeholder="WhatsApp (ej. +56984579886)"
            aria-label="WhatsApp del taller"
            className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs font-medium text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-[#1b362d]">Correo Electrónico</label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
            placeholder="Correo electrónico"
            aria-label="Correo del taller"
            className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs font-medium text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-[#1b362d]">Instagram</label>
          <input
            type="text"
            value={form.instagram}
            onChange={(e) => setForm((p) => ({ ...p, instagram: e.target.value }))}
            placeholder="Instagram URL (ej. https://instagram.com/...)"
            aria-label="Instagram URL"
            className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-[#1b362d]">Sector / Referencia</label>
          <input
            type="text"
            value={form.sector}
            onChange={(e) => setForm((p) => ({ ...p, sector: e.target.value }))}
            placeholder="Sector / Referencia"
            aria-label="Sector del taller"
            className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs font-medium text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
          />
        </div>
      </div>

      {/* SEARCH / PASTE COORDS OR GOOGLE MAPS LINK */}
      <div className="rounded-xl border border-[#c8a642]/45 bg-[#f8efd4]/35 p-3.5 space-y-2">
        <label className="block text-xs font-bold text-[#1b362d]">
          Buscador de dirección, lugar o pega enlace / coordenadas:
        </label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#1b362d]/50" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearchOrExtract();
                }
              }}
              placeholder="Escribe un lugar (ej. Pañul, Pichilemu, Ciruelos) o pega coordenadas / enlace de Google Maps..."
              className="h-10 w-full rounded-xl border border-[#e2dac8] bg-[#fffdf9] pr-3 pl-9 text-xs text-[#1b362d] placeholder-[#1b362d]/45 focus:border-[#c8a642] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleSearchOrExtract()}
            disabled={searching || !searchQuery.trim()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1b362d] px-4 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#24473c] disabled:opacity-50"
          >
            {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c8a642]" /> : <Search className="h-3.5 w-3.5 text-[#c8a642]" />}
            <span>Buscar / Ir</span>
          </button>
        </div>

        {searchError && (
          <p className="text-xs font-medium text-[#9f2d2d]">{searchError}</p>
        )}

        {searchResults.length > 0 && (
          <div className="space-y-1 rounded-lg border border-[#e2dac8] bg-[#fffdf9] p-2">
            <p className="text-[11px] font-bold text-[#1b362d]">Selecciona el resultado más cercano:</p>
            {searchResults.map((r, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleSelectSearchResult(r)}
                className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs text-[#1b362d] hover:bg-[#f7f4eb]"
              >
                <span className="truncate pr-2">{r.label}</span>
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#8c5a3c]">
                  {r.lat.toFixed(4)}, {r.lng.toFixed(4)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Coordinate & Presets Bar */}
      <div className="rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/70 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-bold text-[#1b362d]">Coordenadas del Pin:</span>
            <div className="flex items-center gap-1.5">
              <label htmlFor="coord-lat" className="text-[11px] font-bold text-[#8c5a3c]">Lat:</label>
              <input
                id="coord-lat"
                type="number"
                step="0.000001"
                value={form.lat}
                onChange={(e) => {
                  const val = Number.parseFloat(e.target.value);
                  if (!Number.isNaN(val)) {
                    setForm((p) => ({ ...p, lat: val }));
                    if (mapRef.current) mapRef.current.setView([val, form.lng]);
                  }
                }}
                className="h-8 w-28 rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2 font-mono text-xs font-semibold tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="coord-lng" className="text-[11px] font-bold text-[#8c5a3c]">Lng:</label>
              <input
                id="coord-lng"
                type="number"
                step="0.000001"
                value={form.lng}
                onChange={(e) => {
                  const val = Number.parseFloat(e.target.value);
                  if (!Number.isNaN(val)) {
                    setForm((p) => ({ ...p, lng: val }));
                    if (mapRef.current) mapRef.current.setView([form.lat, val]);
                  }
                }}
                className="h-8 w-28 rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2 font-mono text-xs font-semibold tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleLocateMe}
              disabled={gpsLoading}
              title="Obtener coordenadas desde tu GPS en terreno"
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#1b362d]/25 bg-[#fffdf9] px-3 py-1 text-xs font-semibold text-[#1b362d] transition-colors hover:bg-[#1b362d] hover:text-[#fffdf9]"
            >
              <Navigation className={`h-3.5 w-3.5 ${gpsLoading ? 'animate-spin text-[#c8a642]' : 'text-[#8c5a3c]'}`} />
              <span>{gpsLoading ? 'Obteniendo GPS...' : 'Fijar con mi GPS en terreno'}</span>
            </button>
          </div>

          {/* Layer switcher */}
          <div className="flex items-center gap-1" role="group" aria-label="Capa de mapa">
            <span className="text-[11px] font-semibold text-[#1b362d]/80 mr-1 flex items-center gap-1">
              <Layers className="h-3.5 w-3.5 text-[#8c5a3c]" />
              <span>Capa:</span>
            </span>
            <button
              type="button"
              onClick={() => handleSwitchLayer('light')}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                activeLayer === 'light'
                  ? 'bg-[#1b362d] text-[#fffdf9]'
                  : 'bg-[#fffdf9] text-[#1b362d] border border-[#e2dac8]'
              }`}
            >
              Ilustrado (Positron)
            </button>
            <button
              type="button"
              onClick={() => handleSwitchLayer('satellite')}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                activeLayer === 'satellite'
                  ? 'bg-[#1b362d] text-[#fffdf9]'
                  : 'bg-[#fffdf9] text-[#1b362d] border border-[#e2dac8]'
              }`}
            >
              Satelital (Esri)
            </button>
          </div>
        </div>

        {/* Quick Secano Presets */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#e2dac8]/60">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#8c5a3c] flex items-center gap-1">
            <Compass className="h-3 w-3" />
            <span>Accesos rápidos Secano Costero:</span>
          </span>
          {PRESET_LOCALITIES.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => handleApplyPreset(p)}
              className="rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2.5 py-1 text-[11px] font-semibold text-[#1b362d] transition-colors hover:border-[#c8a642] hover:bg-[#f8efd4]"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Map Container */}
      <div className="relative isolate z-0 h-[380px] w-full overflow-hidden rounded-xl border border-[#e2dac8] bg-[#e9e4d4] shadow-inner">
        <div ref={mapContainerRef} className="h-full w-full" />
      </div>

      {statusMsg && (
        <p className="inline-flex items-center gap-1.5 rounded-lg border border-[#1b362d]/20 bg-[#e7efe9] px-3.5 py-2 text-xs font-semibold text-[#1b362d]">
          <Check className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
          <span>{statusMsg}</span>
        </p>
      )}

        <div className="flex justify-center pt-1">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1b362d] px-6 py-2.5 text-xs font-semibold text-[#fffdf9] shadow-xs transition-colors hover:bg-[#24473c] disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#c8a642]" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
            )}
            <span>Guardar Ubicación del Taller</span>
          </button>
        </div>
      </form>

      {/* Identidad Vectorial Descargable (.SVG) */}
      <div className="rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-5">
        <h3 className="font-serif-editorial text-xl font-semibold text-[#1b362d]">
          Identidad Vectorial de Marca (.SVG)
        </h3>
        <p className="mt-1 text-xs text-[#1b362d]/75">
          Archivos vectoriales puros en verde único (<code>#1b362d</code>) y fondo transparente para
          impresión, timbres de taller o edición gráfica. Se usan por separado según espacio y
          carga.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 p-4">
            <div className="flex items-center gap-3">
              <AnidaIsotipo size={52} variant="earth" />
              <div>
                <p className="text-xs font-bold text-[#5B4430]">Isotipo («A» + Ave)</p>
                <p className="text-[11px] text-[#5B4430]/70">Para carga y espacios compactos</p>
              </div>
            </div>
            <a
              href="/anida-isotipo.svg"
              download="ANIDA-Isotipo-Cafe.svg"
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg bg-[#5B4430] px-3 py-2 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#784b31]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Descargar .SVG</span>
            </a>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 p-4">
            <div className="min-w-0">
              <AnidaWordmark variant="earth" className="h-7 w-auto" />
              <p className="mt-1 text-[11px] text-[#5B4430]/70">Logotipo tipográfico en café</p>
            </div>
            <a
              href="/anida-logotipo.svg"
              download="ANIDA-Logotipo-Cafe.svg"
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg bg-[#5B4430] px-3 py-2 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#784b31]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Descargar .SVG</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
