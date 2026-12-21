import { techniqueGroups } from "../lib/techniqueGroups";
import type { CatalogItem } from "../types/domain";

export function TechniqueOptions({ techniques }: { techniques: CatalogItem[] }) {
  return techniqueGroups(techniques).map(({ label, items }) => {
    const options = items.map(item => <option key={item.id} value={item.id}>{item.label}</option>);
    if (label === "Altro" && items.length === 1) return options;
    return <optgroup key={label} label={label}>{options}</optgroup>;
  });
}
