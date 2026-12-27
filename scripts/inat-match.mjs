// Finds a species on iNaturalist, and never settles for a different one.

/**
 * The few species iNaturalist files under another name for the same thing (a newer or older name, or a wider one).
 * Add a line only after reading both names: iNaturalist's own "matches" also point at different species.
 */
export const OTHER_NAMES = {
  'Chinchilla lanigera': 'Chinchilla laniger',
  'Mustela putorius furo': 'Mustela furo',
  'Bison bison': 'Bos bison',
  'Vicugna pacos': 'Lama pacos',
  'Strigops habroptila': 'Strigops habroptilus',
  'Aquarana catesbeiana': 'Lithobates catesbeianus',
  'Citrus sinensis': 'Citrus × aurantium',
  'Nymphaea colorata': 'Nymphaea nouchali zanzibariensis',
  'Physarum polycephalum': 'Badhamia polycephala',
  'Giardia duodenalis': 'Giardia lamblia',
  'Borreliella burgdorferi': 'Borrelia burgdorferi',
};

/** Below genus only: a plain search for "Mola mola" is full of moths and trees with "mola" in a common name. */
export const inatUrl = (sci) => `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(sci)}&rank=species,subspecies,variety,hybrid&per_page=30`;

const same = (a, b) => a.toLowerCase() === b.toLowerCase();
export const isMatch = (sci, inatName) => same(inatName, sci) || (!!OTHER_NAMES[sci] && same(inatName, OTHER_NAMES[sci]));

/** The entry for this species, or null. A species with no photo is better than a photo of something else. */
export const matchTaxon = (sci, results) => results.find((r) => same(r.name, sci)) ?? results.find((r) => isMatch(sci, r.name)) ?? null;

/** What the app keeps of an entry. */
export function inatFields(t) {
  const p = t.default_photo;
  return {
    inatId: t.id,
    commonName: t.preferred_common_name || null,
    wiki: t.wikipedia_url || null,
    photo: p ? { url: p.medium_url, square: p.square_url, credit: p.attribution } : null,
    extinct: !!t.extinct,
  };
}
