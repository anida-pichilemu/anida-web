-- ============================================================================
-- ANIDA 2.0 — Esquema de Base de Datos Cloudflare D1 (SQLite)
-- Pega y ejecuta este contenido en Cloudflare > D1 > anida-db > Console
-- ============================================================================

CREATE TABLE IF NOT EXISTS app_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lots (
  id TEXT PRIMARY KEY,
  prefix TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  is_custom INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS field_codes (
  code TEXT PRIMARY KEY,
  pin TEXT NOT NULL,
  label TEXT NOT NULL,
  plates_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Disponible',
  lot_prefix TEXT NOT NULL,
  lot_category TEXT NOT NULL,
  lot_name TEXT NOT NULL,
  uses INTEGER NOT NULL DEFAULT 0,
  scans INTEGER NOT NULL DEFAULT 0,
  commercial_return_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  validated_at TEXT,
  album_code TEXT,
  collector_name TEXT,
  collector_email TEXT,
  collector_whatsapp TEXT,
  nfc_tag_uid TEXT,
  nfc_written_at TEXT,
  nfc_protected INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS collectors (
  album_code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '',
  pieces_validated INTEGER NOT NULL DEFAULT 0,
  species_names_json TEXT NOT NULL DEFAULT '[]',
  first_origin_category TEXT NOT NULL DEFAULT 'comercial',
  subsequent_commercial_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS species_extra_scans (
  species_id TEXT PRIMARY KEY,
  scans INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS species_overrides (
  species_id TEXT PRIMARY KEY,
  data_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS custom_species (
  species_id TEXT PRIMARY KEY,
  data_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS deleted_species (
  species_id TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS sightings (
  id TEXT PRIMARY KEY,
  species_id TEXT NOT NULL,
  common_name TEXT NOT NULL,
  scientific_name TEXT NOT NULL DEFAULT '',
  plate_number TEXT NOT NULL DEFAULT '00',
  locality TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  observed_at TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'manual',
  photo_data_url TEXT,
  sound_session_id TEXT,
  synced_at TEXT NOT NULL,
  explorer_label TEXT NOT NULL DEFAULT 'Explorador de Campo'
);

CREATE TABLE IF NOT EXISTS sound_sessions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  locality TEXT NOT NULL,
  lat REAL,
  lng REAL,
  week INTEGER NOT NULL DEFAULT 1,
  duration_sec REAL NOT NULL DEFAULT 3.0,
  recorded_at TEXT NOT NULL,
  author_label TEXT NOT NULL DEFAULT 'Naturalista de campo',
  audio_url TEXT NOT NULL,
  species_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS asistente_memoria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pregunta TEXT NOT NULL,
  respuesta_bot TEXT NOT NULL,
  respuesta_curada TEXT,
  valoracion INTEGER NOT NULL DEFAULT 0,
  aprobada INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS anida_huincha (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mensaje TEXT NOT NULL,
  url_accion TEXT,
  activo INTEGER DEFAULT 0,
  actualizado_en DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS anida_talleres (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo TEXT NOT NULL,
  fecha TEXT NOT NULL,
  hora TEXT,
  lugar TEXT NOT NULL,
  descripcion TEXT,
  cupos_texto TEXT,
  url_inscripcion TEXT,
  activo INTEGER DEFAULT 1,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS anida_inscripciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  taller_id INTEGER NOT NULL,
  nombre TEXT NOT NULL,
  contacto TEXT NOT NULL,
  comuna TEXT,
  asistio INTEGER DEFAULT 0,
  fecha_asistencia DATETIME,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_field_codes_album ON field_codes(album_code);
CREATE INDEX IF NOT EXISTS idx_sightings_observed ON sightings(observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_sound_sessions_recorded ON sound_sessions(recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_asistente_memoria_aprobada ON asistente_memoria(aprobada, valoracion, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_anida_talleres_activo ON anida_talleres(activo, fecha ASC, id DESC);
CREATE INDEX IF NOT EXISTS idx_anida_inscripciones_taller ON anida_inscripciones(taller_id, creado_en DESC);
