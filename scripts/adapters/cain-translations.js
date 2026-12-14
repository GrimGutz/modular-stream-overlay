/**
 * Russian CAIN catalog names on the stream page. The "CAIN | Русский перевод" module (cain-ru)
 * translates world Items in memory once the game view is ready, but Foundry's stream view never
 * fires "ready", so OBS would show the stored English names. This reads only the translation
 * files cain-ru publishes, and those other modules layer over it, and changes no Documents,
 * settings or other modules.
 */
export const CAIN_TRANSLATION_MODULE = "cain-ru";
// The Item catalogs cain-ru 0.2 applies to world Items, the Harpocrates Dossier's homebrew included.
const PACK_FILES = ["afflictions", "agendas", "blasphemies", "domains", "homebrew", "items", "recreation", "sin-marks", "virtues"];
// Other modules (cain-ru-1-4) list files in CONFIG.CAIN_RU.extraSources whose entries replace
// fields of cain-ru's entries with the same original name. Only module catalog files are read.
const EXTRA_FILE = /^cain\.([a-z0-9-]+)\.json$/;
const extraPath = path => typeof path === "string" && /^modules\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(path)
  && !path.split("/").some(part => part === "." || part === "..");
const LOOKUP_FIELDS = ["name", "system.agendaName", "system.task", "system.abilityName", "system.blasphemyName",
  "system.powerName", "system.virtueName", "system.afflictionName", "system.bodyPartName"];
const NAME_KEYS = new Set(LOOKUP_FIELDS.map(path => path.split(".").at(-1)));
const PROVENANCE = /^Compendium\.cain\.([^.]+)\.(?:Item\.)?([^.]+)$/;

let catalog = null;

const lookupKey = value => typeof value === "string" ? value.trim().toLowerCase() : "";
const read = (source, path) => path.split(".").reduce((value, key) => value?.[key], source);

/** Same conditions as cain-ru: a CAIN world, Russian client language and catalog translation on. */
export function cainTranslationsWanted(game = globalThis.game) {
  if (game?.system?.id !== "cain" || game.i18n?.lang !== "ru" || !game.modules?.get(CAIN_TRANSLATION_MODULE)?.active) return false;
  try { return game.settings.get(CAIN_TRANSLATION_MODULE, "translateCompendia") !== false; }
  catch { return true; }
}

/**
 * Index cain-ru's [pack, file] entries by original and translated names and by catalog ID, with
 * `extras` ([pack, file] from other modules) replacing fields of entries of the same original name.
 */
export function buildCainCatalog(files, originals = {}, extras = []) {
  const byName = new Map(), byId = new Map(), packs = new Map();
  const add = (key, record) => {
    if (!key) return;
    const list = byName.get(key) ?? [];
    if (!list.includes(record)) list.push(record);
    byName.set(key, list);
  };
  // Names an entry is shown under, its per-document variants' and earlier wordings' included.
  const names = (record, fields) => {
    for (const source of [fields, ...Object.values(fields?.variants ?? {})]) {
      for (const [key, value] of Object.entries(source ?? {})) if (NAME_KEYS.has(key)) add(lookupKey(value), record);
    }
  };
  let size = 0;
  for (const [pack, data] of files) {
    const mapping = data?.mapping && typeof data.mapping === "object" ? data.mapping : {};
    const records = packs.get(pack) ?? new Map();
    packs.set(pack, records);
    for (const [originalName, entry] of Object.entries(data?.entries ?? {})) {
      if (!entry || typeof entry !== "object") continue;
      const original = originals?.packs?.[pack]?.[originalName];
      const record = { originalName, mapping, entry, original };
      size++;
      records.set(lookupKey(originalName), record);
      add(lookupKey(originalName), record);
      names(record, entry);
      for (const previous of [original?.previous, ...(original?.previousVersions ?? [])]) names(record, previous);
      for (const id of [original?.id, ...(original?.variants ?? []).map(variant => variant?.id)]) if (typeof id === "string") byId.set(`${pack}.${id}`, record);
    }
  }
  for (const [pack, data] of extras) {
    for (const [originalName, entry] of Object.entries(data?.entries ?? {})) {
      const record = packs.get(pack)?.get(lookupKey(originalName));
      if (!record || !entry || typeof entry !== "object") continue;
      record.baseEntry ??= record.entry;
      record.entry = { ...record.entry, ...entry };
      names(record, entry);
    }
  }
  return { byName, byId, size };
}

/** Replace the active catalog; null turns translation off. */
export function useCainTranslations(value) { catalog = value?.size ? value : null; }

/** Load cain-ru's files when they apply. Resolves false when nothing is translated. */
export async function loadCainTranslations({ game = globalThis.game, fetch = globalThis.fetch,
  route = path => globalThis.foundry?.utils?.getRoute?.(path) ?? path, timeout = 5000,
  extraSources = globalThis.CONFIG?.CAIN_RU?.extraSources } = {}) {
  if (!cainTranslationsWanted(game)) return false;
  const get = async path => {
    const response = await fetch(route(path), { signal: AbortSignal.timeout?.(timeout) });
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response.json();
  };
  const own = `modules/${CAIN_TRANSLATION_MODULE}`;
  // Layers in their modules' order, as cain-ru applies them; a source of another shape is skipped.
  const layers = (Array.isArray(extraSources) ? extraSources : []).filter(source => extraPath(source?.path) && Array.isArray(source.files))
    .flatMap(source => source.files.map(file => [EXTRA_FILE.exec(file)?.[1], `${source.path}/${file}`]).filter(([pack]) => pack));
  const [originals, files, extras] = await Promise.all([get(`${own}/data/originals.json`).catch(() => ({})),
    Promise.all(PACK_FILES.map(pack => get(`${own}/compendium/cain/cain.${pack}.json`).then(data => [pack, data], () => null))),
    Promise.all(layers.map(([pack, path]) => get(path).then(data => [pack, data], () => null)))]);
  useCainTranslations(buildCainCatalog(files.filter(Boolean), originals, extras.filter(Boolean)));
  return catalog !== null;
}

function findRecord(item) {
  // Items another module wrote in Russian may share a translated name; cain-ru leaves them alone.
  if (item.flags?.[CAIN_TRANSLATION_MODULE]?.skipTranslation) return null;
  // cain-ru's order: a recorded original name, the catalog ID it came from, then its names.
  const flagged = item.flags?.[CAIN_TRANSLATION_MODULE]?.search?.originalName ?? item.flags?.babele?.originalName;
  let candidates = flagged ? catalog.byName.get(lookupKey(flagged)) ?? [] : [];
  const provenance = PROVENANCE.exec(item._stats?.compendiumSource ?? item.flags?.core?.sourceId ?? "");
  if (!candidates.length && provenance && catalog.byId.has(`${provenance[1]}.${provenance[2]}`)) return catalog.byId.get(`${provenance[1]}.${provenance[2]}`);
  for (const path of LOOKUP_FIELDS) {
    if (candidates.length) break;
    candidates = catalog.byName.get(lookupKey(read(item, path))) ?? [];
  }
  return candidates.find(record => record.original?.type === item.type) ?? candidates.find(record => !record.original?.type) ?? null;
}

/**
 * The Russian text for an Item field such as "name" or "system.blasphemyName". Like cain-ru,
 * only untouched catalog text is replaced; a player's own wording is shown as written.
 */
export function cainTranslated(item, path, value) {
  // Lists of text (a virtue's strictures) are compared and replaced whole.
  const current = comparable(value);
  if (!catalog || !item || !current) return value;
  const record = findRecord(item);
  const key = record && Object.keys(record.mapping).find(entryKey => record.mapping[entryKey] === path);
  const translated = key ? entryFor(record, item)[key] : undefined;
  if (!comparable(translated) || Array.isArray(translated) !== Array.isArray(value)) return value;
  // Every wording cain-ru has shown or shipped for this entry, and what it last applied to this Item.
  const wordings = [record.entry[key], record.baseEntry?.[key], ...Object.values(record.entry.variants ?? {}).map(variant => variant?.[key]),
    item.flags?.[CAIN_TRANSLATION_MODULE]?.applied?.[key]];
  const original = record.original;
  const known = original
    ? [original.fields?.[path], original.previous?.[key], ...(original.previousVersions ?? []).map(version => version?.[key]), translated, ...wordings,
      ...(original.variants ?? []).map(variant => variant?.fields?.[path])]
    : NAME_KEYS.has(key) ? [record.originalName, translated, ...wordings] : [translated, ...wordings];
  return known.some(entry => comparable(entry) === current) ? translated : value;
}

/** Several catalog documents share one name; `variants` holds their own wording by document ID. */
function entryFor(record, item) {
  const { variants, ...base } = record.entry;
  if (!variants || typeof variants !== "object") return base;
  const ids = [PROVENANCE.exec(item._stats?.compendiumSource ?? item.flags?.core?.sourceId ?? "")?.[2], item._id ?? item.id];
  const override = ids.map(id => typeof id === "string" ? variants[id] : undefined).find(entry => entry && typeof entry === "object");
  return override ? { ...base, ...override } : base;
}

function comparable(value) {
  if (typeof value === "string") return value.trim();
  return Array.isArray(value) && value.length && value.every(entry => typeof entry === "string") ? value.map(entry => entry.trim()).join("\n") : "";
}
