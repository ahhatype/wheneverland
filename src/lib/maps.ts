import fs from "fs";
import path from "path";

export interface Waypoint {
  id: string;
  /** Short all-caps label, Garmin style. */
  label: string;
  name: string;
  time?: string;
  /** True where the character presses MARK in the text. */
  mark: boolean;
  quote: string;
  lat: number | null;
  lng: number | null;
}

export interface ChapterMap {
  slug: string;
  title: string;
  device: string;
  date: string;
  note?: string;
  waypoints: Waypoint[];
}

const MAPS_DIR = path.join(process.cwd(), "content/maps");

export function getChapterMap(slug: string): ChapterMap | undefined {
  if (!/^[a-z0-9-]+$/.test(slug)) return undefined;
  const filePath = path.join(MAPS_DIR, `${slug}.json`);
  if (!fs.existsSync(filePath)) return undefined;
  return JSON.parse(fs.readFileSync(filePath, "utf-8")) as ChapterMap;
}

export function getAllMapSlugs(): string[] {
  return fs
    .readdirSync(MAPS_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.replace(/\.json$/, ""));
}
