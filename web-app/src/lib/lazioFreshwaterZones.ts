import type { IdeaEnvironment } from "./ideaEnvironments";
import { townCentre } from "./lazioTownCentres";

// Shared by the trip form, forecasts and recommendations. No private meeting points.
// For stretches without a public reference point use the rounded municipal centre.
function zone(environment: Exclude<IdeaEnvironment, "sea">, provinceCode: string, name: string,
  municipality: string, value = name + " · " + municipality, coordinates?: [number, number]) {
  const point = coordinates
    ? { name: value, lat: coordinates[0], lon: coordinates[1] }
    : townCentre(provinceCode, municipality);
  return { environment, provinceCode, name, municipality, value, point };
}

export const LAZIO_FRESHWATER_ZONES = [
  zone("lake", "RM", "Lago di Bracciano", "Bracciano", undefined, [42.10, 12.17]),
  zone("lake", "RM", "Lago di Bracciano", "Anguillara Sabazia", undefined, [42.08, 12.28]),
  zone("lake", "RM", "Lago di Bracciano", "Trevignano Romano", undefined, [42.16, 12.24]),
  zone("lake", "RM", "Lago Albano", "Castel Gandolfo", "Lago Albano", [41.75, 12.67]),
  zone("lake", "VT", "Lago di Vico", "Ronciglione", "Lago di Vico", [42.32, 12.17]),
  zone("lake", "VT", "Lago di Bolsena", "Bolsena", undefined, [42.64, 11.99]),
  zone("lake", "VT", "Lago di Bolsena", "Capodimonte", undefined, [42.55, 11.91]),
  zone("lake", "VT", "Lago di Bolsena", "Marta", undefined, [42.53, 11.92]),
  zone("lake", "VT", "Lago di Bolsena", "Montefiascone", undefined, [42.54, 12.03]),
  zone("lake", "VT", "Lago di Bolsena", "Gradoli", undefined, [42.65, 11.86]),
  zone("lake", "VT", "Lago di Bolsena", "San Lorenzo Nuovo", undefined, [42.69, 11.91]),
  zone("lake", "RI", "Lago del Turano", "Castel di Tora", "Lago del Turano", [42.22, 12.95]),
  zone("lake", "RI", "Lago del Salto", "Petrella Salto", undefined, [42.29, 13.07]),
  zone("lake", "FR", "Lago di Canterno", "Ferentino", "Lago di Canterno", [41.75, 13.25]),
  zone("river", "RM", "Fiume Tevere", "Roma"),
  zone("river", "RM", "Fiume Aniene", "Roma"),
  zone("river", "RM", "Fiume Aniene", "Tivoli"),
  zone("river", "RM", "Fiume Aniene", "Subiaco"),
  zone("river", "RM", "Fiume Aniene", "Vicovaro"),
  zone("river", "RM", "Fiume Tevere", "Fiano Romano"),
  zone("river", "RM", "Fiume Tevere", "Nazzano"),
  zone("river", "RM", "Fiume Tevere", "Torrita Tiberina"),
  zone("lake", "RM", "Lago di Nemi", "Nemi", "Lago di Nemi"),
  zone("lake", "RM", "Lago di Martignano", "Anguillara Sabazia", "Lago di Martignano"),
  zone("river", "VT", "Fiume Tevere", "Orte"),
  zone("river", "VT", "Fiume Tevere", "Civita Castellana"),
  zone("river", "VT", "Fiume Marta", "Marta"),
  zone("river", "VT", "Fiume Marta", "Tarquinia"),
  zone("lake", "VT", "Lago di Monterosi", "Monterosi", "Lago di Monterosi"),
  zone("river", "RI", "Fiume Velino", "Rieti"),
  zone("river", "RI", "Fiume Velino", "Cittaducale"),
  zone("river", "RI", "Fiume Velino", "Antrodoco"),
  zone("river", "RI", "Fiume Tevere", "Stimigliano"),
  zone("river", "RI", "Fiume Tevere", "Poggio Mirteto"),
  zone("lake", "RI", "Lago del Turano", "Colle di Tora"),
  zone("lake", "RI", "Lago del Turano", "Paganico Sabino"),
  zone("lake", "RI", "Lago del Salto", "Fiamignano"),
  zone("lake", "RI", "Lago del Salto", "Marcetelli"),
  zone("river", "RI", "Fiume Farfa", "Castelnuovo di Farfa"),
  zone("lake", "FR", "Lago di Isoletta", "San Giovanni Incarico"),
  zone("lake", "FR", "Lago di Posta Fibreno", "Posta Fibreno", "Lago di Posta Fibreno"),
  zone("river", "FR", "Fiume Liri", "Sora"),
  zone("river", "FR", "Fiume Liri", "Isola del Liri"),
  zone("river", "FR", "Fiume Liri", "Pontecorvo"),
  zone("river", "FR", "Fiume Liri", "Ceprano"),
  zone("river", "FR", "Fiume Fibreno", "Isola del Liri"),
  zone("river", "FR", "Fiume Melfa", "Atina"),
  zone("river", "FR", "Fiume Mollarino", "Atina"),
  zone("river", "FR", "Fiume Rapido", "Sant'Elia Fiumerapido"),
  zone("river", "LT", "Fiume Amaseno", "Priverno"),
  zone("river", "LT", "Fiume Amaseno", "Roccasecca dei Volsci"),
  zone("river", "LT", "Fiume Amaseno", "Prossedi"),
  zone("river", "LT", "Fiume Garigliano", "Castelforte"),
  zone("river", "LT", "Fiume Garigliano", "Santi Cosma e Damiano"),
  zone("river", "LT", "Fiume Garigliano", "Minturno"),
  zone("river", "LT", "Canale Linea Pio", "Pontinia"),
  zone("river", "LT", "Diversivo Linea Pio", "Terracina"),
  zone("river", "LT", "Fiume Portatore", "Terracina"),
  zone("stream", "RM", "Torrente Licenza", "Licenza"),
  zone("stream", "RM", "Torrente Licenza", "Percile"),
  zone("stream", "RM", "Torrente Licenza", "Roccagiovine"),
  zone("stream", "RM", "Torrente Licenza", "Vicovaro"),
  zone("stream", "VT", "Torrente Biedano", "Blera"),
  zone("stream", "VT", "Torrente Traponzo", "Montefiascone"),
  zone("stream", "VT", "Torrente Traponzo", "Viterbo"),
  zone("stream", "VT", "Torrente Olpeta", "Valentano"),
  zone("stream", "VT", "Torrente Olpeta", "Latera"),
  zone("stream", "VT", "Torrente Olpeta", "Ischia di Castro"),
  zone("stream", "VT", "Torrente Tafone", "Montalto di Castro"),
  zone("stream", "RI", "Torrente l’Aia", "Vacone"),
  zone("stream", "RI", "Torrente l’Aia", "Montasola"),
  zone("stream", "RI", "Torrente l’Aia", "Torri in Sabina"),
  zone("stream", "RI", "Torrente l’Aia", "Tarano"),
  zone("stream", "RI", "Torrente l’Aia", "Collevecchio"),
  zone("stream", "RI", "Torrente Canera", "Rieti"),
  zone("stream", "RI", "Torrente Canera", "Monte San Giovanni in Sabina"),
  zone("stream", "FR", "Torrente Alabro", "Ferentino"),
  zone("stream", "FR", "Torrente Ausente", "Ausonia"),
  zone("stream", "LT", "Torrente Ausente", "Minturno"),
];

function normalized(value: string) {
  return value.normalize("NFD").toLowerCase().replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

const exact = new Map(LAZIO_FRESHWATER_ZONES.map(z => [normalized(z.value), z]));
export function findFreshwaterZone(value: string) {
  return exact.get(normalized(value));
}

export function searchFreshwaterZones(query: string, provinceCode: string) {
  const needle = normalized(query);
  if (!needle) return LAZIO_FRESHWATER_ZONES.filter(z => !provinceCode || z.provinceCode === provinceCode);
  const tokens = needle.split(" ");
  const rank = (z: typeof LAZIO_FRESHWATER_ZONES[number]) =>
    (normalized(z.value) === needle ? 4 : 0) + (z.provinceCode === provinceCode ? 2 : 0) +
    Number(normalized(z.municipality) === needle);
  return LAZIO_FRESHWATER_ZONES.filter(z => {
    const text = normalized([z.name, z.municipality, z.provinceCode].join(" "));
    return tokens.every(token => text.includes(token));
  }).sort((a, b) => rank(b) - rank(a));
}
