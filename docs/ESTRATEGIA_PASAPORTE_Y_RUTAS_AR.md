# ANIDA 2.0 — Estrategia de Crecimiento: Pasaporte de Rutas y Experiencia AR

Este documento consolida y estructura la conversación estratégica sostenida para el crecimiento orgánico, la vinculación con el comercio local y la evolución tecnológica del ecosistema ANIDA.

---

## 1. Contexto de Partida
1. **Base Técnica Estable:**
   - Motor bioacústico BirdNET V2.4 funcionando en Web Worker mediante CDN oficial, con caché PWA offline y buffer WebAssembly directo en memoria.
   - Código fuente limpio en paquete ZIP (~8.6 MB) listo para sincronizar en GitHub y desplegar automáticamente en Cloudflare Pages / Workers (D1 + R2).
2. **El Reto:**
   - ¿Cómo pasar de una guía naturalista digital a un ecosistema vivo que genere tracción comunitaria, fomente el comercio local del secano y se vuelva viral de forma natural?

---

## 2. Eje 1: Difusión Orgánica ("La Postal Naturalista Viral")
* **Objetivo:** Convertir cada avistamiento o identificación de audio en una herramienta de marketing boca a boca sin costo publicitario.
* **Mecánica:**
  - Cuando el explorador graba un canto o vincula una fotografía, el sistema genera automáticamente una **Postal de Campo en alta resolución (formato Historia de Instagram / Tarjeta cuadrada WhatsApp)**.
  - **Contenido de la postal:**
    - Fotografía o lámina ilustrada de la especie identificada (ej. Loica, Chucao, Cisne).
    - Nombre común, nombre científico y sector detectado por GPS autónomo (ej. *Cáhuil*, *Punta de Lobos*, *Ciruelos*, *Santiago*).
    - Espectrograma sonoro y fecha.
    - Firma o código del explorador.
    - **Código QR estético + Enlace directo:** Cualquier persona que vea la postal en redes puede escanear el QR y abrir ANIDA para probar la escucha bioacústica con su propio teléfono.

---

## 3. Eje 2: Apoyo al Comercio Local ("El Pasaporte del Secano")
* **Problema Identificado:** Comercios, talleres y productores locales (ej. **Cervecería Garleca**, alfareros de Pañul, salineros de Cáhuil y Barrancas, escuelas de surf de Punta de Lobos) necesitan tracción, flujo de visitantes y visibilidad.
* **Solución: El Pasaporte de Rutas Aliadas:**
  - Convertir a los comercios en **"Estaciones Oficiales del Corredor ANIDA"**.
  - **El punto físico de contacto:** En la barra o mostrador del local se ubica un soporte identitario (azulejo de greda de Pañul o taco de madera nativa) con chip NFC y código QR.

### Mecánica del "Check-in" y Acumulación de Timbres:
1. **Acercamiento sin fricción:**
   - El cliente acerca su teléfono (NFC) o escanea el QR. Se abre la página de inmediato en el navegador sin descargas pesadas de tienda de apps.
2. **Estampado animado:**
   - Suena una interacción sutil y se estampa un timbre rústico con tinta digital en su libreta de viajero:  
     *`CERVECERÍA GARLECA · CIRUELOS · Visita #1 · 7 Dic 2026`*.
3. **Frecuencia y Hábito:**
   - Regla de **1 timbre por día/visita** para evitar duplicados y premiar a los clientes frecuentes.
   - **Progresión sugerida:**
     - *Visita 1:* Sello de "Visitante Curioso" + dato cultural o ambiental del sector.
     - *Visita 3:* Sello de "Amigo de la Casa" + atención o degustación acordada con el local.
     - *Visita 5:* Sello de "Guardián de la Ruta" + pieza física o lámina conmemorativa de ANIDA.
4. **Sello de Compra de Productos Físicos:**
   - Si el cliente adquiere un producto físico de ANIDA en el local (cerámica de Pañul, sal de Cáhuil, lámina de colección), la etiqueta incluye un código único que estampa el **"Sello Dorado de Mecenas del Secano"**.
5. **Efecto Red y Circuitos Turísticos:**
   - Al estampar en Garleca, la app sugiere la siguiente parada cercana: *"Estampa tu siguiente hito en el Taller de Alfarería de Pañul para desbloquear la Ruta de la Arcilla y la Cebada"*. Los locales se envían clientes entre sí.

---

## 4. Eje 3: Decisión Arquitectónica (Separación en Dos Plataformas Conectadas)

### La Gran Decisión: ¿Dentro de ANIDA o en una Plataforma Dedicada?
**Conclusión consensuada:** **Separar el Pasaporte y las Rutas en una experiencia hermana independiente, conectada mediante un puente digital directo.**

### Razones Técnicas y Estratégicas:
1. **Rendimiento y Memoria (Crítico para móviles):**
   - ANIDA contiene el motor neural BirdNET (44 MB) y análisis de audio en tiempo real.
   - La nueva plataforma alojará la segunda fase: **Vuelos en Realidad Aumentada (AR)** con modelos 3D y renderizado WebXR/Three.js mediante la cámara.
   - Si ambas tecnologías corren en la misma app, los teléfonos colapsarían por consumo de GPU y RAM. Separadas, ambas funcionan a 60 FPS fluidos.
2. **Claridad de Propósito (Dos momentos de uso distintos):**
   - **Plataforma A (ANIDA Guía de Campo):** Enfocada en la naturaleza, bioacústica, expedición en cerros, quebradas y humedales, y rigor biológico.
   - **Plataforma B (Pasaporte de Rutas & Vuelos AR):** Enfocada en la experiencia turística, gastronómica y lúdica en los comercios y miradores (apuntar con la cámara en la mesa de Garleca para ver volar al Chincol o a la Loica en Realidad Aumentada).
3. **Identidad B2B para los Comercios:**
   - Para los aliados comerciales es mucho más atractivo y claro vincularse a una plataforma de *Rutas, Pasaportes y Experiencias AR* sin mezclarlo con la consola técnica de frecuencias de audio.

### El Puente de Conexión entre Ambas:
* En ANIDA: Un botón destacado en cabecera o pie: *"Rutas del Secano & Vuelos AR ↗"*.
* La identidad viaja en la URL con el código de explorador: `https://rutas.anida.cl?explorador=ANIDA-XXXX`.
* Los sellos acumulados en la ruta validan y reconocen tu estatus en ambas plataformas.

---

## 5. Hoja de Ruta de Implementación Sugerida

1. **Fase 1 (En ANIDA):**
   - Implementar la **Postal Viral con QR** vinculada a las escuchas y fotografías.
   - Dejar el botón de enlace hacia la futura experiencia de Rutas y Pasaportes.
2. **Fase 2 (Plataforma Hermana - Pasaporte & Rutas):**
   - Arquitectura de la web de Pasaporte (diseño de bitácora de viaje con sellos).
   - Módulo de check-in NFC/QR para comercios asociados (partiendo con Garleca, Pañul y Cáhuil).
3. **Fase 3 (Vuelos en Realidad Aumentada):**
   - Modelado y animación 3D de aves insignia del secano.
   - Activador AR sobre mesa o marcador en el comercio aliado.
