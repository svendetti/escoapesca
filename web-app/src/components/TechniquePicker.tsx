import { useEffect, useRef, useState } from "react";
import { shortTechniqueLabel } from "../lib/techniqueGroups";
import type { CatalogItem, TripValues } from "../types/domain";

const photos = new Map([
  ["surfcasting", "surfcasting-mare-spiaggia-480"],
  ["spinning", "spinning-acqua-dolce-lago-480"],
  ["fly-fishing", "mosca-acqua-dolce-fiume-480"],
  ["bolognese", "bolognese-360"],
  ["feeder", "feeder-360"],
  ["carpfishing", "carpfishing-360"],
  ["ledgering", "ledgering-360"],
  ["trout-area", "trout-area-360"],
  ["eging", "eging-360"],
  ["bolentino", "bolentino-360"],
  ["trolling", "trolling-360"],
  ["kayak-fishing", "kayak-fishing-360"],
  ["pole-fishing", "pole-fishing-360"],
  ["lake-trout", "lake-trout-360"],
  ["stream-trout", "stream-trout-360"],
  ["black-bass", "black-bass-360"],
  ["boat-fishing", "boat-fishing-360"],
  ["long-casting", "long-casting-360"],
  ["big-game", "big-game-360"],
  ["shore-fishing", "shore-fishing-360"],
  ["english-fishing", "english-fishing-360"],
  ["bottom-fishing", "bottom-fishing-360"],
  ["fixed-pole", "fixed-pole-360"],
  ["beach-ledgering", "beach-ledgering-360"],
  ["rock-fishing", "rock-fishing-360"],
  ["light-rock-fishing", "light-rock-fishing-360"],
  ["shore-jigging", "shore-jigging-360"],
  ["vertical-jigging", "vertical-jigging-360"],
  ["drifting", "drifting-360"],
  ["live-bait", "live-bait-360"],
  ["bombarda", "bombarda-360"],
  ["sabiki", "sabiki-360"],
  ["other", "acqua-generica-480"],
]);

// Editorial order, independent of the catalog IDs and the order chosen for the trip.
const featured = ["surfcasting", "spinning", "bolognese", "bottom-fishing", "carpfishing", "feeder"];

type Props = {
  startAtFirst?: boolean;
  techniques: CatalogItem[];
  favorites?: number[];
  extras?: number[];
  selected: TripValues["techniqueId"];
  onSelect: (id: number) => void;
};

export function TechniquePicker({ startAtFirst = false, techniques, favorites = [], extras = [], selected, onSelect }: Props) {
  const strip = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  function priority(item: CatalogItem) {
    const index = featured.indexOf(item.slug);
    if (index >= 0) return index;
    if (item.slug === "other") return featured.length + 2;
    return favorites.includes(item.id) ? featured.length : featured.length + 1;
  }
  const items = [...techniques].sort((a, b) => priority(a) - priority(b));
  const current = items.findIndex(item => item.id === (extras.at(-1) ?? selected));

  // A suggestion from the profile should not scroll a new trip past the first photos.
  const lastRevealed = useRef(startAtFirst ? current : -1);

  useEffect(() => {
    const row = strip.current;
    if (!row) return;
    const updateEdges = () => {
      const start = row.scrollLeft <= 1;
      const end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
      setEdges(prev => prev.start === start && prev.end === end ? prev : { start, end });
    };
    const observer = new ResizeObserver(updateEdges);
    observer.observe(row);
    row.addEventListener("scroll", updateEdges, { passive: true });
    updateEdges();
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", updateEdges);
    };
  }, [items.length]);

  // Reveal a restored draft or a selection from the native menu without moving the page.
  useEffect(() => {
    const row = strip.current;
    if (lastRevealed.current === current) return;
    lastRevealed.current = current;
    const card = row?.children[current];
    if (!row || !card) return;
    const viewport = row.getBoundingClientRect();
    const rect = card.getBoundingClientRect();
    if (rect.left < viewport.left || rect.right > viewport.right) {
      const left = rect.left - viewport.left - (viewport.width - rect.width) / 2;
      row.scrollBy({ left, behavior: Math.abs(left) > viewport.width ? "instant" : "auto" });
    }
  }, [current]);

  function page(direction: number) {
    const row = strip.current;
    if (!row || row.children.length < 2) return;
    const step = row.children[1].getBoundingClientRect().left - row.children[0].getBoundingClientRect().left;
    if (step > 0) row.scrollBy({ left: direction * Math.max(1, Math.floor(row.clientWidth / step)) * step });
  }

  if (!items.length) return null;
  return (
    <div className="technique-picker" role="group" aria-label="Scegli una o più tecniche di pesca">
      <button type="button" className="technique-arrow prev" aria-label="Tecniche precedenti"
        disabled={edges.start} onClick={() => page(-1)} />
      <div className="picture-choices" ref={strip}>
        {items.map((item, index) => (
          <button type="button" key={item.id} aria-pressed={selected === item.id || extras.includes(item.id)}
            tabIndex={index === Math.max(0, current) ? 0 : -1}
            onKeyDown={event => {
              const next: Record<string, number> = {
                ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: items.length - 1,
              };
              if (!Object.hasOwn(next, event.key)) return;
              event.preventDefault();
              const card = strip.current?.children[next[event.key]];
              if (card instanceof HTMLButtonElement) {
                card.focus({ preventScroll: true });
                card.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
              }
            }}
            onClick={() => onSelect(item.id)}>
            <img src={`/images/notturna/${photos.get(item.slug) ?? "acqua-generica-480"}.webp`}
              alt="" width="360" height="240" loading="lazy" decoding="async" />
            <span>{shortTechniqueLabel(item)}</span>
          </button>
        ))}
      </div>
      <button type="button" className="technique-arrow next" aria-label="Tecniche successive"
        disabled={edges.end} onClick={() => page(1)} />
    </div>
  );
}
