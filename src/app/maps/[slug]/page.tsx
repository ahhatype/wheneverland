import { notFound } from "next/navigation";
import type { Metadata } from "next";
import GarminMap from "@/components/maps/GarminMap";
import { getAllMapSlugs, getChapterMap } from "@/lib/maps";

export function generateStaticParams() {
  return getAllMapSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const map = getChapterMap(slug);
  return { title: map ? `${map.title} · Map` : "Map" };
}

export default async function MapPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const map = getChapterMap(slug);
  if (!map) notFound();
  return <GarminMap map={map} />;
}
