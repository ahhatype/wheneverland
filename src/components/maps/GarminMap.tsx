"use client";

import dynamic from "next/dynamic";
import type { ChapterMap } from "@/lib/maps";

// Leaflet touches `window` on import, so the map only renders in the browser.
const MapEditor = dynamic(() => import("./MapEditor"), {
  ssr: false,
  loading: () => (
    <div className="garmin-loading">ACQUIRING SATELLITES…</div>
  ),
});

export default function GarminMap({ map }: { map: ChapterMap }) {
  return <MapEditor map={map} />;
}
