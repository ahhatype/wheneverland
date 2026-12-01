import type { ChapterMap, Waypoint } from "@/lib/maps";

/** Degrees and decimal minutes, the Garmin default: N 42° 21.476' W 071° 05.520' */
export function toDDM(lat: number, lng: number): string {
  const part = (v: number, pos: string, neg: string, degPad: number) => {
    const abs = Math.abs(v);
    const deg = Math.floor(abs);
    const min = (abs - deg) * 60;
    return `${v >= 0 ? pos : neg} ${String(deg).padStart(degPad, "0")}° ${min.toFixed(3).padStart(6, "0")}'`;
  };
  return `${part(lat, "N", "S", 2)}  ${part(lng, "E", "W", 3)}`;
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** GPX 1.1 with waypoints plus a track through them in story order. */
export function toGpx(map: ChapterMap, waypoints: Waypoint[]): string {
  const placed = waypoints.filter((w) => w.lat != null && w.lng != null);
  const wpts = placed
    .map(
      (w) =>
        `  <wpt lat="${w.lat}" lon="${w.lng}">\n    <name>${esc(w.label)}</name>\n    <desc>${esc(w.name)}</desc>\n    <sym>${w.mark ? "Flag, Red" : "Waypoint"}</sym>\n  </wpt>`,
    )
    .join("\n");
  const trkpts = placed.map((w) => `      <trkpt lat="${w.lat}" lon="${w.lng}"/>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="${esc(map.device)}" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${esc(map.title)}</name></metadata>
${wpts}
  <trk>
    <name>${esc(map.title)}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>
`;
}
