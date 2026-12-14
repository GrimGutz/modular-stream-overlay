import { permittedActor } from "./generic.js";
import { cainTranslated } from "./cain-translations.js";

// Only these explicitly selected, public Character collections enter the scalar provider.
// The renderer never receives Item documents, IDs, HTML, flags, or permission metadata.
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_REFERENCES = 32;
const MAX_TEXT_INPUT = 20000;
const MAX_ENTRY_TEXT = 800;
const MAX_ENTRY_DESCRIPTION = 6000;
const MAX_PREVIEW = 90;
const MAX_SUMMARY = 6000;
const EMPTY = "—";
const BLOCKS = new Set(["P", "DIV", "SECTION", "ARTICLE", "LI", "UL", "OL", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "TR"]);
const PRIVATE_TAGS = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "IFRAME", "OBJECT", "EMBED", "HEAD"]);
const CAT_TOKEN = /\{(?:<CAT([/*+-]\d{1,6})?>|&lt;CAT([/*+-]\d{1,6})?&gt;)\s+([A-Za-z_]+)(?:\s+([+-]?\d{1,6}))?\}/g;

// Display vocabulary from CAIN 1.3.26's formatCatText table. Only this bounded
// token grammar is supported: no formulas, helpers, rolls or user code execute.
const CAT_KEYS = ["people", "size", "area", "range", "speed", "magnitude"];
const CAT_DISPLAY = Object.freeze([
  ["one", "human size", "personal", "touch", "average human", "small"],
  ["a few", "heavy furniture", "a few people", "same room", "fast human", "noticable"],
  ["small group", "large animal", "entire room", "across the street", "fast animal", "large"],
  ["large group", "vehicle", "a few rooms", "down the block", "car", "very large"],
  ["a crowd", "large vehicle", "whole building", "a few blocks away", "train", "massive"],
  ["a huge crowd", "building", "a city block", "across town", "maglev", "destructive"],
  ["thousands of people", "large building", "a whole neighborhood", "visual range", "airliner", "overwhelming"],
  ["many thousands of people", "skyscraper", "a whole town", "over the horizon", "jet fighter", "cataclysmic"]
].map(Object.freeze));

export function cainCatText(value, category) {
  if (typeof value !== "string" || value.length > MAX_TEXT_INPUT) return null;
  return value.replace(CAT_TOKEN,
    (token, rawOperation, encodedOperation, type, rawModifier) => {
      const operation = rawOperation ?? encodedOperation ?? "";
      // Unknown future table keys remain a visible literal CAT expression rather
      // than becoming HTML tags or the misleading string "undefined".
      const literal = token.replace(/&lt;/g, "<").replace(/&gt;/g, ">");
      if (!Number.isInteger(category) || category < 0 || category > 7) return literal;
      const index = CAT_KEYS.indexOf(type);
      if (index < 0 && type !== "CAT") return literal;
      let operated = category;
      if (operation) {
        const operand = Number(operation.slice(1));
        if (operation[0] === "/") { if (operand === 0) return literal; operated = Math.ceil(category / operand); }
        else if (operation[0] === "*") operated *= operand;
        else if (operation[0] === "+") operated += operand;
        else operated -= operand;
      }
      const final = Math.max(0, Math.min(7, operated + Number(rawModifier ?? 0)));
      return type === "CAT" ? String(final) : CAT_DISPLAY[final][index];
    });
}

// Separate entries per collection: a multiclassed exorcist keeps two blasphemies' passives and
// powers, and agenda abilities stay after the agenda changes.
export const CAIN_ENTRY_COUNT = 8;
const collectionDefinitions = [
  ["afflictions.summary", "Current afflictions"],
  ["powers.summary", "Acquired blasphemy powers"],
  ["agendaAbilities.summary", "Acquired agenda abilities"],
  ["powers.grouped", "Blasphemy powers by blasphemy"],
  ["agendaAbilities.grouped", "Agenda abilities by agenda"],
  ["agendaTasks.summary", "Current agenda tasks"],
  ["sinMarks.summary", "Current sin marks"],
  ["agenda.label", "Current agenda name"],
  ["blasphemy.label", "Current blasphemy names"],
  ["blasphemy.color", "Blasphemy color"]
];
for (const [group, label, source] of [["powers", "Power", "blasphemy"], ["agendaAbilities", "Agenda ability", "agenda"]]) {
  for (let index = 1; index <= CAIN_ENTRY_COUNT; index++) {
    collectionDefinitions.push([`${group}.entry${index}.name`, `${label} ${index} name`]);
    collectionDefinitions.push([`${group}.entry${index}.description`, `${label} ${index} description`]);
    collectionDefinitions.push([`${group}.entry${index}.preview`, `${label} ${index} preview`]);
    collectionDefinitions.push([`${group}.entry${index}.source`, `${label} ${index} ${source}`]);
    collectionDefinitions.push([`${group}.entry${index}.title`, `${label} ${index} with ${source}`]);
    // A power's blasphemy color, so a multiclassed exorcist's powers keep their own colors.
    if (group === "powers") collectionDefinitions.push([`${group}.entry${index}.color`, `${label} ${index} ${source} color`]);
  }
}
// Virtue bonds: over a campaign an exorcist may bond with several virtues and keeps what each gave,
// so every bond is listed with its level (0–3) and the abilities it gives at that level.
export const CAIN_BOND_MAX_LEVEL = 3;
collectionDefinitions.push(["virtues.label", "Bonded virtue names"], ["virtues.summary", "Virtues with bond levels and abilities"],
  ["virtues.color", "First virtue color"]);
for (let index = 1; index <= CAIN_ENTRY_COUNT; index++) {
  collectionDefinitions.push([`virtues.entry${index}.name`, `Virtue ${index} name`], [`virtues.entry${index}.epithet`, `Virtue ${index} epithet`],
    [`virtues.entry${index}.level`, `Virtue ${index} bond level`, "number"], [`virtues.entry${index}.pips`, `Virtue ${index} bond level marks`],
    [`virtues.entry${index}.title`, `Virtue ${index} with bond level`], [`virtues.entry${index}.color`, `Virtue ${index} color`],
    [`virtues.entry${index}.abilities`, `Virtue ${index} current abilities`], [`virtues.entry${index}.strictures`, `Virtue ${index} strictures`]);
}
collectionDefinitions.push(["powers.count", "Acquired blasphemy power count", "number"], ["agendaAbilities.count", "Acquired agenda ability count", "number"],
  ["virtues.count", "Bonded virtue count", "number"]);
export const CAIN_COLLECTION_FIELDS = Object.freeze(collectionDefinitions.map(([suffix, label, type = "string"]) => Object.freeze({ id: `character.cain.${suffix}`, label, type, group: "Character details", role: type === "number" ? "count" : "summary",
  actorTypes: Object.freeze(["character"]), testedSystemVersions: Object.freeze(["1.3.26"]) })));
const SUPPORTED = new Set(CAIN_COLLECTION_FIELDS.map(field => field.id));

/** Inert browser parsing removes hidden/secret content before extracting bounded plain text. */
export function cainPlainText(value, limit = MAX_ENTRY_TEXT) {
  if (typeof value !== "string" || value.length > MAX_TEXT_INPUT) return null;
  let text = value;
  // A future CAT table key is display notation, never an HTML element. Mask only
  // the strict system token grammar before inert parsing and restore afterwards.
  let prefix = "__MSO_CAT_LITERAL_";
  while (text.includes(prefix)) prefix = `_${prefix}`;
  const catLiterals = [];
  text = text.replace(CAT_TOKEN, token => {
    catLiterals.push(token.replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
    return `${prefix}${catLiterals.length - 1}__`;
  });
  if (/<|&(?:#x?[0-9a-f]+|[a-z][a-z0-9]+);/i.test(text)) {
    // A detached template parses an inert fragment: scripts never run and image/iframe
    // resources never load. Refuse rich input without a browser parser rather than
    // approximating secret removal with regular expressions.
    if (typeof globalThis.document?.createElement !== "function") return null;
    let root;
    try {
      const template = globalThis.document.createElement("template");
      if (!template.content || template.content.nodeType !== 11) return null;
      template.innerHTML = text;
      root = template.content;
    }
    catch { return null; }
    if (!root) return null;
    const pieces = [];
    let visited = 0, total = 0;
    const walk = node => {
      if (++visited > 5000 || total > MAX_TEXT_INPUT) throw new Error("Text is too complex");
      if (node.nodeType === 3) {
        const part = node.textContent ?? ""; total += part.length; pieces.push(part); return;
      }
      if (node.nodeType === 11) { for (const child of node.childNodes ?? []) walk(child); return; }
      if (node.nodeType !== 1) return;
      const tag = String(node.tagName).toUpperCase();
      if (PRIVATE_TAGS.has(tag) || node.hasAttribute?.("hidden") || node.hasAttribute?.("data-secret")
        || node.getAttribute?.("aria-hidden")?.toLowerCase() === "true"
        || /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(node.getAttribute?.("style") ?? "")
        || [...(node.classList ?? [])].some(name => /^(?:secret|gm-only|gm-secret|private)$/i.test(name))) return;
      if (tag === "BR" || BLOCKS.has(tag)) pieces.push("\n");
      for (const child of node.childNodes ?? []) walk(child);
      if (BLOCKS.has(tag)) pieces.push("\n");
    };
    try { walk(root); text = pieces.join(""); }
    catch { return null; }
  }
  for (let index = 0; index < catLiterals.length; index++) text = text.split(`${prefix}${index}__`).join(catLiterals[index]);
  return text.replace(/@(?:UUID|Item|Actor|Compendium)\[[^\]]*\](?:\{([^}]*)\})?/g, (_match, label) => label || "…")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\r\n?/g, "\n").replace(/[ \t\u00a0]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, limit);
}

function excerpt(value, limit) {
  if (value.length <= limit) return value;
  const part = value.slice(0, limit - 1);
  const boundary = part.lastIndexOf(" ");
  return `${(boundary >= Math.floor(limit * 0.6) ? part.slice(0, boundary) : part).trimEnd().replace(/[\uD800-\uDBFF]$/, "")}…`;
}

function references(value) {
  if (!Array.isArray(value) || value.length > MAX_REFERENCES || value.some(id => typeof id !== "string" || !ID.test(id))) return null;
  return [...new Set(value)];
}

function permittedItem(item, actor, user, expectedType) {
  if (!item || (item.documentName ?? item.constructor?.documentName) !== "Item" || item.pack || item.type !== expectedType) return false;
  if (item.parent) return item.parent === actor && permittedActor(actor, user);
  return typeof item.testUserPermission === "function" && item.testUserPermission(user, "OBSERVER");
}

function selectedItems(value, actor, user, expectedType, worldItems, { worldOnly = false } = {}) {
  const ids = references(value);
  if (!ids) return null;
  const items = [];
  for (const id of ids) {
    // Match CAIN's sheet: a personal embedded copy wins over a catalog record.
    // An inaccessible/malformed embedded match must never fall back to the world copy.
    const item = (worldOnly ? undefined : actor.items?.get?.(id)) ?? worldItems?.get?.(id);
    if (item?.id !== id || !permittedItem(item, actor, user, expectedType)) return null;
    items.push(item);
  }
  return items;
}

// A shown Item field, in Russian on the stream when cain-ru translates that catalog text.
function itemField(item, key) {
  const path = key !== null && item.system?.[key] ? `system.${key}` : "name";
  return cainTranslated(item, path, path === "name" ? item.name : item.system[key]);
}

const itemDescription = (item, key) => cainTranslated(item, `system.${key}`, item.system?.[key]);

function itemText(item, nameKey, descriptionKey, category) {
  const name = cainPlainText(itemField(item, nameKey), 160);
  if (!name) return null;
  if (!descriptionKey) return name;
  const rawDescription = itemDescription(item, descriptionKey);
  const description = rawDescription === undefined || rawDescription === "" ? "" : cainPlainText(cainCatText(rawDescription, category));
  if (description === null) return null;
  return description ? `${name}\n${description}` : name;
}

function summary(items, nameKey, descriptionKey, category, sources = null) {
  if (!items) return null;
  if (!items.length) return EMPTY;
  const entries = items.map((item, index) => {
    const text = itemText(item, nameKey, descriptionKey, category);
    // Where abilities come from several places, each name says where: "Name (Source)".
    const source = sources?.[index];
    return text && source ? text.replace(/^[^\n]*/, name => `${name} (${source})`) : text;
  });
  if (entries.includes(null)) return null;
  // A blank line separates name + description blocks; plain names stay one per line.
  const text = entries.join(descriptionKey ? "\n\n" : "\n");
  return limited(text);
}

const limited = text => text.length > MAX_SUMMARY ? `${text.slice(0, MAX_SUMMARY - 1).trimEnd()}…` : text;
const originId = item => item.getFlag?.("cain", "originWorldId") ?? item.flags?.cain?.originWorldId ?? item.id;
const sourceName = (item, key) => cainPlainText(itemField(item, key), 160) ?? "";

/**
 * Where each acquired power or agenda ability comes from, as CAIN's sheet groups them: a power
 * belongs to the current blasphemy whose catalog list holds its origin (else its own blasphemy
 * type, as for quirks), an agenda ability to the agenda whose list holds it (the current agenda
 * first; abilities stay when the agenda changes). `home` is the single source a character
 * normally has, so a name is marked only where its source differs.
 */
function abilitySources(actor, user, worldItems, powers) {
  const key = powers ? "currentBlasphemyPowers" : "currentAgendaAbilities";
  const selected = selectedItems(actor.system[key], actor, user, powers ? "blasphemyPower" : "agendaAbility", worldItems);
  if (!selected) return null;
  let owners, home, bonds = [];
  if (powers) {
    owners = selectedItems(actor.system.currentBlasphemies, actor, user, "blasphemy", worldItems) ?? [];
    home = owners.length === 1 ? sourceName(owners[0], "blasphemyName") : "";
    bonds = virtueBonds(actor, user, worldItems) ?? [];
  } else {
    const current = worldItems?.get?.(actor.system.currentAgenda);
    owners = [];
    if (current && permittedItem(current, actor, user, "agenda")) owners.push(current);
    for (const item of worldItems?.values?.() ?? []) {
      if (item !== current && item?.type === "agenda" && permittedItem(item, actor, user, "agenda")) owners.push(item);
    }
    home = current && owners[0] === current ? sourceName(current, null) : "";
  }
  const ownerOf = item => {
    const origin = originId(item);
    const owner = owners.find(entry => Array.isArray(entry.system?.[powers ? "powers" : "abilities"]) && entry.system[powers ? "powers" : "abilities"].includes(origin));
    // A high blasphemy comes from the virtue whose bond gave it, and shows in that virtue's color.
    const bond = !owner && powers ? bonds.find(entry => entry.item.system?.highBlasphemy === origin) : null;
    if (bond) return { owner: bond.item, source: sourceName(bond.item, null) };
    if (owner || !powers || typeof item.system?.blasphemyType !== "string") return { owner, source: owner ? sourceName(owner, powers ? "blasphemyName" : null) : "" };
    const source = cainPlainText(cainTranslated(item, "system.blasphemyType", item.system.blasphemyType), 160) ?? "";
    // A quirk names its blasphemy; the current blasphemy of that name lends its color.
    return { owner: source ? owners.find(entry => sourceName(entry, "blasphemyName") === source) ?? null : null, source };
  };
  const found = selected.map(ownerOf), sources = found.map(entry => entry.source);
  return { selected, sources, owners: found.map(entry => entry.owner ?? null), marked: sources.map(source => source && source !== home ? source : "") };
}

/** Names grouped by where they come from: "Source: name, name", one line per source. */
function grouped(found, nameKey) {
  if (!found) return null;
  if (!found.selected.length) return EMPTY;
  const groups = new Map();
  for (const [index, item] of found.selected.entries()) {
    const name = cainPlainText(itemField(item, nameKey), 160);
    if (!name) return null;
    const source = found.sources[index];
    if (!groups.has(source)) groups.set(source, []);
    groups.get(source).push(name);
  }
  return limited([...groups].map(([source, names]) => `${source ? `${source}: ` : ""}${names.join(", ")}`).join("\n"));
}

const HEX = /^#([\da-f]{6})$/i;
// Bright sheet yellows (Smother, Vector, Track, Gate) are unreadable on light stream panels.
export const CAIN_READABLE_YELLOW = "#e8a000";
// The sheets' pure magenta (Sympathy, Palace, Jaunt) stands for the book's violet.
export const CAIN_VIOLET = "#9966ff";
const channels = color => [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16));
function brightYellow(color) {
  const [red, green, blue] = channels(color), max = Math.max(red, green, blue), delta = max - Math.min(red, green, blue);
  if (max < 200 || delta < 120) return false;
  const hue = max === red ? 60 * (((green - blue) / delta) % 6) : max === green ? 60 * ((blue - red) / delta + 2) : 60 * ((red - green) / delta + 4);
  return hue >= 40 && hue <= 70;
}
/**
 * A blasphemy's signature color from its sheet colors. Most catalog entries keep it in
 * accentColor; some (Smother, Vector) use a black or grey accent with a colored text.
 * Bright yellows become a darker yellow-orange so captions stay readable, and the sheets'
 * pure magenta becomes violet. Character color rules can change any of them.
 */
export function cainBlasphemyColor(system = {}) {
  const candidates = ["accentColor", "textColor", "primaryColor"].map(key => HEX.exec(system?.[key] ?? "")?.[0]?.toLowerCase()).filter(Boolean);
  const saturated = candidates.find(color => Math.max(...channels(color)) - Math.min(...channels(color)) >= 40);
  const color = saturated ?? candidates[0] ?? "";
  if (color === "#ff00ff") return CAIN_VIOLET;
  return color && brightYellow(color) ? CAIN_READABLE_YELLOW : color;
}

/**
 * The Harpocrates Dossier's blasphemies (CAIN's homebrew compendium) ship with CAIN's default
 * item colors, grey and magenta, so all of them would show the same violet. Their colors from
 * the book stand in until a blasphemy gets colors of its own. Original names, then the book's
 * Russian names and cain-ru's where they differ.
 */
const HARPOCRATES_COLORS = Object.freeze([
  ["#22c270", "Hysteria", "Истерия", "Guilt", "Вина", "Revulsion", "Отвращение"],
  ["#ffff00", "Valence", "Валентность", "Roar", "Рев", "Witness", "Свидетельство"],
  ["#ff00f0", "Physic", "Врачевание", "Severed", "Раздвоение", "Раскол", "Somnia", "Сон"],
  ["#ff6a4c", "Expiration", "Истечение", "Pugile", "Сражение", "Wave", "Волна"],
  ["#79dbdd", "Erudition", "Эрудиция"], ["#a087f9", "Enigmata", "Тайна"], ["#e875b0", "Bloom", "Цветение"],
  ["#ffffff", "Husk", "Скорлупа"], ["#ff68d3", "Bonbon", "Сладость"], ["#a2ff00", "Melt", "Таяние"],
  // The XK-class blasphemies are the four horsemen: white, red, black and pale.
  ["#ffffff", "Conquest", "Завоевание"], ["#ff0000", "War", "Война"], ["#000000", "Famine", "Голод"], ["#e5ffae", "Death", "Смерть"]
]);
/**
 * Virtues (CAIN's "bond" Items) also ship with the default colors. Each has its own color in the
 * books — the six of the supplement, then the Harpocrates Dossier's three — kept exactly, yellows
 * included, so no two virtues share a color.
 */
const VIRTUE_COLORS = Object.freeze([
  ["#91ffef", "Justice", "Правосудие", "Справедливость"], ["#ffc93b", "Faith", "Вера"], ["#e40df2", "Charity", "Милосердие"],
  ["#f20d0d", "Fortitude", "Стойкость"], ["#9f00ff", "Hope", "Надежда"], ["#0d79f2", "Prudence", "Благоразумие"],
  ["#fddff0", "Chastity", "Целомудрие"], ["#ffaa00", "Sobriety", "Трезвость"], ["#ff5500", "Absolution", "Отпущение"]
]);
const nameKey = value => String(value ?? "").trim().toLocaleLowerCase().replace(/ё/g, "е");
const colorTable = rows => new Map(rows.flatMap(([color, ...names]) => names.map(name => [nameKey(name), color])));
const BOOK_COLORS = colorTable(HARPOCRATES_COLORS), VIRTUE_BOOK_COLORS = colorTable(VIRTUE_COLORS);
const CAIN_DEFAULT_COLORS = { primaryColor: "#2a2a2a", accentColor: "#ff00ff" };

/** The book's color for an Item that still has CAIN's default colors, by its original or shown names. */
function bookColor(item, table, ...systemNames) {
  const system = item?.system ?? {};
  if (!Object.entries(CAIN_DEFAULT_COLORS).every(([key, value]) => String(system[key] ?? "").toLowerCase() === value)) return "";
  return [item?.flags?.["cain-ru"]?.search?.originalName, item?.flags?.babele?.originalName, ...systemNames.map(key => system[key]), item?.name]
    .map(name => table.get(nameKey(name))).find(Boolean) ?? "";
}

/** A blasphemy Item's color: its book color while it keeps CAIN's default colors, else its sheet colors. */
export function cainBlasphemyItemColor(item) {
  const book = bookColor(item, BOOK_COLORS, "blasphemyName");
  if (book) return brightYellow(book) ? CAIN_READABLE_YELLOW : book;
  return cainBlasphemyColor(item?.system ?? {});
}

/** A virtue's color: its book color while the bond keeps CAIN's default colors, else its sheet colors. */
export function cainVirtueItemColor(item) {
  return bookColor(item, VIRTUE_BOOK_COLORS) || cainBlasphemyColor(item?.system ?? {});
}

const ownerColor = item => item?.type === "bond" ? cainVirtueItemColor(item) : cainBlasphemyItemColor(item);
const pips = level => "●".repeat(level) + "○".repeat(CAIN_BOND_MAX_LEVEL - level);

/** The Character's virtue bonds in sheet order as { item, level }, or null when one cannot be read. */
function virtueBonds(actor, user, worldItems) {
  // Characters made before CAIN had bonds have none.
  const value = actor.system?.bonds ?? [];
  if (!Array.isArray(value) || value.length > MAX_REFERENCES) return null;
  const levels = new Map();
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || typeof entry.bondId !== "string" || !ID.test(entry.bondId)) return null;
    const level = Number(entry.currentLevel ?? 0);
    if (!Number.isInteger(level)) return null;
    if (!levels.has(entry.bondId)) levels.set(entry.bondId, Math.max(0, Math.min(CAIN_BOND_MAX_LEVEL, level)));
  }
  // Bonds name catalog virtues, as on CAIN's sheet.
  const items = selectedItems([...levels.keys()], actor, user, "bond", worldItems, { worldOnly: true });
  return items ? items.map(item => ({ item, level: levels.get(item.id) })) : null;
}

/** The abilities a bond gives at its current level, lowest first, one "▸ text" line each. */
function virtueAbilities(bond, actor, user, worldItems) {
  const abilities = selectedItems(bond.item.system?.abilities ?? [], actor, user, "bondAbility", worldItems, { worldOnly: true });
  if (!abilities) return null;
  const lines = [];
  for (const ability of abilities.filter(item => Number(item.system?.bondLevel) <= bond.level)
    .sort((left, right) => Number(left.system.bondLevel) - Number(right.system.bondLevel))) {
    // Ability names only repeat "Virtue, bond N"; the description says what it does.
    const raw = itemDescription(ability, "abilityDescription");
    const description = raw ? cainPlainText(cainCatText(raw, actor.system.CATLEVEL?.value)) : "";
    if (description === null) return null;
    const text = description || cainPlainText(itemField(ability, null), 160);
    if (!text) return null;
    // Line breaks kept from the book's columns join into one line per ability.
    lines.push(`▸ ${text.replace(/\s+/g, " ")}`);
  }
  return limited(lines.join("\n"));
}

function virtueStrictures(bond) {
  const list = cainTranslated(bond.item, "system.strictures", bond.item.system?.strictures ?? []);
  if (!Array.isArray(list) || list.length > MAX_REFERENCES) return null;
  const lines = list.map(entry => cainPlainText(entry));
  if (lines.includes(null)) return null;
  return limited(lines.filter(Boolean).map(line => `▸ ${line.replace(/\s+/g, " ")}`).join("\n"));
}

function virtueValue(bond, part, actor, user, worldItems) {
  const name = () => cainPlainText(itemField(bond.item, null), 160);
  switch (part) {
    case "name": return name();
    case "epithet": {
      const epithet = bond.item.system?.virtueName;
      return typeof epithet === "string" && epithet ? cainPlainText(cainTranslated(bond.item, "system.virtueName", epithet), 160) : "";
    }
    case "level": return bond.level;
    case "pips": return pips(bond.level);
    case "title": { const value = name(); return value ? `${value} ${pips(bond.level)}` : value; }
    case "color": return cainVirtueItemColor(bond.item);
    case "abilities": return virtueAbilities(bond, actor, user, worldItems);
    case "strictures": return virtueStrictures(bond);
    default: return null;
  }
}

function virtueField(actor, field, user, worldItems) {
  const bonds = virtueBonds(actor, user, worldItems);
  if (!bonds) return null;
  const entry = /^character\.cain\.virtues\.entry([1-8])\.(name|epithet|level|pips|title|color|abilities|strictures)$/.exec(field);
  if (entry) {
    const bond = bonds[Number(entry[1]) - 1];
    // An unused slot is empty text; its level has no number.
    return bond ? virtueValue(bond, entry[2], actor, user, worldItems) : entry[2] === "level" ? null : "";
  }
  if (field === "character.cain.virtues.count") return bonds.length;
  if (field === "character.cain.virtues.color") return bonds.length ? cainVirtueItemColor(bonds[0].item) : "";
  if (!bonds.length) return EMPTY;
  const parts = field === "character.cain.virtues.label" ? ["name"] : ["title", "abilities"];
  const blocks = bonds.map(bond => parts.map(part => virtueValue(bond, part, actor, user, worldItems)));
  if (blocks.some(block => block.includes(null))) return null;
  return limited(blocks.map(block => block.filter(Boolean).join("\n")).join(parts.length > 1 ? "\n\n" : "\n"));
}

/** Called only for known selected fields after CAIN version/type and Actor permission checks. */
export function normalizeCainCollection(actor, field, { user, worldItems = globalThis.game?.items } = {}) {
  if (!SUPPORTED.has(field) || !permittedActor(actor, user)) return null;
  const items = (value, type) => selectedItems(value, actor, user, type, worldItems);
  if (field.startsWith("character.cain.virtues.")) return virtueField(actor, field, user, worldItems);
  const entry =/^character\.cain\.(powers|agendaAbilities)\.entry([1-8])\.(name|description|preview|source|title|color)$/.exec(field);
  if (entry || field === "character.cain.powers.count" || field === "character.cain.agendaAbilities.count") {
    const group = entry?.[1] ?? (field === "character.cain.powers.count" ? "powers" : "agendaAbilities");
    const powers = group === "powers";
    const selected = items(actor.system[powers ? "currentBlasphemyPowers" : "currentAgendaAbilities"], powers ? "blasphemyPower" : "agendaAbility");
    if (!selected) return null;
    if (!entry) return selected.length;
    const item = selected[Number(entry[2]) - 1];
    if (!item) return "";
    if (entry[3] === "source") return abilitySources(actor, user, worldItems, powers)?.sources[Number(entry[2]) - 1] ?? null;
    if (entry[3] === "color") {
      const owner = abilitySources(actor, user, worldItems, true)?.owners[Number(entry[2]) - 1];
      return owner ? ownerColor(owner) : "";
    }
    if (entry[3] === "name") return itemText(item, powers ? "powerName" : "abilityName");
    if (entry[3] === "title") {
      // "Source – Name" for one line per entry; a source nobody can name leaves the name alone.
      const name = itemText(item, powers ? "powerName" : "abilityName"), source = abilitySources(actor, user, worldItems, powers)?.sources[Number(entry[2]) - 1];
      return name && source ? `${source} – ${name}` : name;
    }
    const raw = itemDescription(item, powers ? "powerDescription" : "abilityDescription");
    const description = raw === undefined || raw === "" ? "" : cainPlainText(cainCatText(raw, actor.system.CATLEVEL?.value), MAX_ENTRY_DESCRIPTION + 1);
    if (description === null) return null;
    return entry[3] === "preview" ? excerpt(description.replace(/\s+/g, " ").trim(), MAX_PREVIEW) : excerpt(description, MAX_ENTRY_DESCRIPTION);
  }
  switch (field) {
    case "character.cain.afflictions.summary": return summary(items(actor.system.afflictions, "affliction"), "afflictionName");
    case "character.cain.powers.summary":
    case "character.cain.agendaAbilities.summary": {
      const powers = field === "character.cain.powers.summary", found = abilitySources(actor, user, worldItems, powers);
      return found ? summary(found.selected, powers ? "powerName" : "abilityName", powers ? "powerDescription" : "abilityDescription", actor.system.CATLEVEL?.value, found.marked) : null;
    }
    case "character.cain.powers.grouped": return grouped(abilitySources(actor, user, worldItems, true), "powerName");
    case "character.cain.agendaAbilities.grouped": return grouped(abilitySources(actor, user, worldItems, false), "abilityName");
    case "character.cain.sinMarks.summary": return summary(items(actor.system.sinMarks, "sinMark"), "name");
    case "character.cain.agendaTasks.summary": {
      const ordinary = items(actor.system.currentUnboldedAgendaTasks, "agendaTask"), bold = items(actor.system.currentBoldedAgendaTasks, "agendaTask");
      if (!ordinary || !bold) return null;
      const entries = [...ordinary.map(item => [item, "▸"]), ...bold.map(item => [item, "◆"])].map(([item, prefix]) => {
        const text = cainPlainText(itemField(item, "task")); return text ? `${prefix} ${text}` : null;
      });
      if (entries.includes(null)) return null;
      return entries.length ? entries.join("\n").slice(0, MAX_SUMMARY) : EMPTY;
    }
    case "character.cain.agenda.label": {
      const id = actor.system.currentAgenda;
      if (id === "INVALID" || id === "") return EMPTY;
      // The actual Character sheet displays currentAgenda.name, not the legacy
      // system.agendaName, which may retain an untranslated catalog caption.
      return summary(selectedItems([id], actor, user, "agenda", worldItems, { worldOnly: true }), null);
    }
    case "character.cain.blasphemy.label": return summary(items(actor.system.currentBlasphemies, "blasphemy"), "blasphemyName");
    case "character.cain.blasphemy.color": {
      const selected = items(actor.system.currentBlasphemies, "blasphemy");
      return selected ? selected.length ? cainBlasphemyItemColor(selected[0]) : "" : null;
    }
    default: return null;
  }
}

/** Existing service routes world Item create/update/delete hooks through this predicate. */
export function cainCollectionAffected(event, { actor, document } = {}) {
  if (!/^(?:create|update|delete)Item$/.test(event) || actor?.type !== "character"
    || !document || document.parent || document.pack || (document.documentName ?? document.constructor?.documentName) !== "Item"
    || typeof document.id !== "string" || !ID.test(document.id)) return false;
  const system = actor.system;
  if (system?.currentAgenda === document.id) return true;
  // An agenda's name labels the abilities taken from it, even after the agenda changed.
  if (document.type === "agenda" && Array.isArray(document.system?.abilities) && Array.isArray(system?.currentAgendaAbilities)
    && document.system.abilities.some(id => system.currentAgendaAbilities.includes(id))) return true;
  // A bonded virtue, or an ability of one, changes what the virtue fields show.
  const bonded = Array.isArray(system?.bonds) ? system.bonds.map(entry => entry?.bondId).filter(id => typeof id === "string") : [];
  if (document.type === "bond" && bonded.includes(document.id)) return true;
  if (document.type === "bondAbility" && bonded.some(id => {
    const abilities = globalThis.game?.items?.get?.(id)?.system?.abilities;
    return Array.isArray(abilities) && abilities.includes(document.id);
  })) return true;
  return ["afflictions", "currentBlasphemyPowers", "currentAgendaAbilities", "currentUnboldedAgendaTasks", "currentBoldedAgendaTasks", "sinMarks", "currentBlasphemies"]
    .some(key => Array.isArray(system?.[key]) && system[key].includes(document.id));
}
