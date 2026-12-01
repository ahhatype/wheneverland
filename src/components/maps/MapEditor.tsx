"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./garmin.css";
import type { ChapterMap, Waypoint } from "@/lib/maps";
import { toDDM, toGpx } from "./format";

// Starting view only: the middle of MIT's campus. No waypoint uses this.
const START_VIEW: L.LatLngExpression = [42.3595, -71.0925];
const START_ZOOM = 16;

const BASEMAPS = {
  topo: {
    name: "World Topo",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
  },
  street: {
    name: "World Street",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
  },
  imagery: {
    name: "Imagery",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  },
} as const;
type BasemapKey = keyof typeof BASEMAPS;

const TRACK_COLOR = "#ff00ff";

function storageKey(slug: string) {
  return `wheneverland-map:${slug}`;
}

function loadSaved(map: ChapterMap): Waypoint[] {
  try {
    const raw = localStorage.getItem(storageKey(map.slug));
    if (!raw) return map.waypoints;
    const saved = JSON.parse(raw) as Record<string, [number, number]>;
    return map.waypoints.map((w) =>
      w.lat == null && saved[w.id]
        ? { ...w, lat: saved[w.id][0], lng: saved[w.id][1] }
        : w,
    );
  } catch {
    return map.waypoints;
  }
}

function saveLocal(slug: string, wps: Waypoint[]) {
  try {
    const out: Record<string, [number, number]> = {};
    for (const w of wps) if (w.lat != null && w.lng != null) out[w.id] = [w.lat, w.lng];
    localStorage.setItem(storageKey(slug), JSON.stringify(out));
  } catch {
    /* storage unavailable: edits live only in this tab */
  }
}

function markerIcon(w: Waypoint, index: number, selected: boolean) {
  const cls = ["wpt", w.mark ? "wpt-mark" : "", selected ? "wpt-selected" : ""].join(" ");
  return L.divIcon({
    className: "",
    html: `<div class="${cls}"><span class="wpt-dot"></span><span class="wpt-label">${String(index + 1).padStart(3, "0")} ${w.label}</span></div>`,
    iconSize: [12, 12],
    iconAnchor: [6, 6],
  });
}

export default function MapEditor({ map }: { map: ChapterMap }) {
  const mapEl = useRef<HTMLDivElement>(null);
  const leaflet = useRef<L.Map | null>(null);
  const tileLayer = useRef<L.TileLayer | null>(null);
  const markerLayer = useRef<L.LayerGroup | null>(null);
  const trackLayer = useRef<L.Polyline | null>(null);

  // Client-only component (ssr: false), so localStorage is safe to read here.
  const [waypoints, setWaypoints] = useState<Waypoint[]>(() => loadSaved(map));
  const [selectedId, setSelectedId] = useState<string | null>(
    () => waypoints.find((w) => w.lat == null)?.id ?? null,
  );
  const [basemap, setBasemap] = useState<BasemapKey>("topo");
  const [cursor, setCursor] = useState<L.LatLng | null>(null);
  const [status, setStatus] = useState("");

  // Refs so Leaflet handlers always see current state.
  const selectedRef = useRef(selectedId);
  const waypointsRef = useRef(waypoints);
  useEffect(() => {
    selectedRef.current = selectedId;
    waypointsRef.current = waypoints;
  }, [selectedId, waypoints]);

  const place = useCallback(
    (id: string, latlng: L.LatLng) => {
      setWaypoints((prev) => {
        const next = prev.map((w) =>
          w.id === id
            ? { ...w, lat: +latlng.lat.toFixed(6), lng: +latlng.lng.toFixed(6) }
            : w,
        );
        saveLocal(map.slug, next);
        return next;
      });
    },
    [map.slug],
  );

  // Create the map once.
  useEffect(() => {
    if (!mapEl.current || leaflet.current) return;
    const m = L.map(mapEl.current, { zoomControl: true }).setView(START_VIEW, START_ZOOM);
    L.control.scale({ metric: true, imperial: true, position: "bottomleft" }).addTo(m);
    markerLayer.current = L.layerGroup().addTo(m);
    trackLayer.current = L.polyline([], {
      color: TRACK_COLOR,
      weight: 3,
      opacity: 0.9,
      lineJoin: "round",
    }).addTo(m);
    m.on("mousemove", (e: L.LeafletMouseEvent) => setCursor(e.latlng));
    m.on("click", (e: L.LeafletMouseEvent) => {
      const id = selectedRef.current;
      if (!id) return;
      place(id, e.latlng);
      // Advance to the next unplaced stop.
      const prev = waypointsRef.current;
      const i = prev.findIndex((w) => w.id === id);
      const nextUnplaced =
        prev.slice(i + 1).find((w) => w.lat == null) ??
        prev.find((w) => w.lat == null && w.id !== id);
      setSelectedId(nextUnplaced?.id ?? null);
    });
    leaflet.current = m;
    return () => {
      m.remove();
      leaflet.current = null;
    };
  }, [place]);

  // Basemap.
  useEffect(() => {
    const m = leaflet.current;
    if (!m) return;
    tileLayer.current?.remove();
    tileLayer.current = L.tileLayer(BASEMAPS[basemap].url, {
      maxZoom: 19,
      attribution: "Tiles &copy; Esri",
    }).addTo(m);
    tileLayer.current.bringToBack();
  }, [basemap]);

  // Markers and track.
  useEffect(() => {
    const layer = markerLayer.current;
    if (!layer || !trackLayer.current) return;
    layer.clearLayers();
    const pts: L.LatLngExpression[] = [];
    waypoints.forEach((w, i) => {
      if (w.lat == null || w.lng == null) return;
      pts.push([w.lat, w.lng]);
      const marker = L.marker([w.lat, w.lng], {
        icon: markerIcon(w, i, w.id === selectedId),
        draggable: true,
        title: w.name,
      });
      marker.on("click", () => setSelectedId(w.id));
      marker.on("dragend", () => place(w.id, marker.getLatLng()));
      layer.addLayer(marker);
    });
    trackLayer.current.setLatLngs(pts);
  }, [waypoints, selectedId, place]);

  const selected = waypoints.find((w) => w.id === selectedId) ?? null;
  const placedCount = waypoints.filter((w) => w.lat != null).length;

  const distanceMi = useMemo(() => {
    const pts = waypoints.filter((w) => w.lat != null && w.lng != null);
    let meters = 0;
    for (let i = 1; i < pts.length; i++) {
      meters += L.latLng(pts[i - 1].lat!, pts[i - 1].lng!).distanceTo(
        L.latLng(pts[i].lat!, pts[i].lng!),
      );
    }
    return meters / 1609.344;
  }, [waypoints]);

  function flash(msg: string) {
    setStatus(msg);
    setTimeout(() => setStatus(""), 2500);
  }

  async function copyJson() {
    const json = JSON.stringify({ ...map, waypoints }, null, 2) + "\n";
    try {
      await navigator.clipboard.writeText(json);
      flash(`COPIED. PASTE INTO content/maps/${map.slug}.json`);
    } catch {
      flash("CLIPBOARD BLOCKED");
    }
  }

  function downloadGpx() {
    const blob = new Blob([toGpx(map, waypoints)], { type: "application/gpx+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${map.slug}.gpx`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function clearPoint(id: string) {
    setWaypoints((prev) => {
      const next = prev.map((w) => (w.id === id ? { ...w, lat: null, lng: null } : w));
      saveLocal(map.slug, next);
      return next;
    });
    setSelectedId(id);
  }

  return (
    <div className="garmin">
      <aside className="garmin-panel">
        <header className="garmin-head">
          <div className="garmin-device">{map.device}</div>
          <h1>{map.title}</h1>
          <div className="garmin-meta">
            {map.date} · {placedCount}/{waypoints.length} WPTS · {distanceMi.toFixed(2)} MI
          </div>
        </header>

        <ol className="garmin-list">
          {waypoints.map((w, i) => (
            <li key={w.id}>
              <button
                type="button"
                className={`garmin-row ${w.id === selectedId ? "is-selected" : ""}`}
                onClick={() => {
                  setSelectedId(w.id);
                  if (w.lat != null && w.lng != null) leaflet.current?.panTo([w.lat, w.lng]);
                }}
              >
                <span className="garmin-num">{String(i + 1).padStart(3, "0")}</span>
                <span className="garmin-label">{w.label}</span>
                {w.mark && <span className="garmin-flag" title="Irene presses MARK here">MARK</span>}
                <span className="garmin-state">{w.lat != null ? "●" : "○"}</span>
              </button>
            </li>
          ))}
        </ol>

        {selected && (
          <section className="garmin-detail">
            <div className="garmin-detail-name">{selected.name}</div>
            {selected.time && <div className="garmin-meta">{selected.time}</div>}
            <blockquote>{selected.quote}</blockquote>
            <div className="garmin-coord">
              {selected.lat != null && selected.lng != null
                ? toDDM(selected.lat, selected.lng)
                : "CLICK MAP TO PLACE"}
            </div>
            {selected.lat != null && (
              <button type="button" className="garmin-btn ghost" onClick={() => clearPoint(selected.id)}>
                Clear point
              </button>
            )}
          </section>
        )}

        <footer className="garmin-actions">
          <div className="garmin-basemaps" role="group" aria-label="Basemap">
            {(Object.keys(BASEMAPS) as BasemapKey[]).map((k) => (
              <button
                key={k}
                type="button"
                className={`garmin-btn ${basemap === k ? "" : "ghost"}`}
                onClick={() => setBasemap(k)}
              >
                {BASEMAPS[k].name}
              </button>
            ))}
          </div>
          <div className="garmin-basemaps">
            <button type="button" className="garmin-btn" onClick={copyJson}>Copy JSON</button>
            <button type="button" className="garmin-btn" onClick={downloadGpx}>Download GPX</button>
          </div>
          <div className="garmin-status" aria-live="polite">{status}</div>
        </footer>
      </aside>

      <div className="garmin-map-wrap">
        <div ref={mapEl} className="garmin-map" />
        <div className="garmin-north" aria-hidden>
          <span>N</span>▲
        </div>
        <div className="garmin-cursor">{cursor ? toDDM(cursor.lat, cursor.lng) : "—"}</div>
      </div>
    </div>
  );
}
