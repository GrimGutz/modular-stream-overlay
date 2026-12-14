import test from "node:test";
import assert from "node:assert/strict";
import { cainAdapter } from "../scripts/adapters/cain.js";
import { cainPlainText, cainCatText, cainBlasphemyColor, cainBlasphemyItemColor, cainVirtueItemColor, cainCollectionAffected, CAIN_COLLECTION_FIELDS, CAIN_ENTRY_COUNT } from "../scripts/adapters/cain-collections.js";
import { AdapterRegistry } from "../scripts/core/registry.js";
import { genericAdapter } from "../scripts/adapters/generic.js";
import { CharacterDataService } from "../scripts/data/character-data.js";
import { CAIN_VIEWER as viewer, createCainCharacter } from "./fixtures/cain-1.3.26.js";

const id = suffix => `character.cain.${suffix}`;
const fields = CAIN_COLLECTION_FIELDS.map(field => field.id);
/** Entries a list leaves unused, and sources nobody can name, read as empty strings. */
function withEmptyEntries(expected, abilities = true) {
  if (abilities) for (const group of ["powers", "agendaAbilities"]) for (let index = 1; index <= CAIN_ENTRY_COUNT; index++) {
    expected[id(`${group}.entry${index}.title`)] ??= expected[id(`${group}.entry${index}.name`)] ?? "";
    for (const part of ["name", "description", "preview", "source", ...(group === "powers" ? ["color"] : [])]) expected[id(`${group}.entry${index}.${part}`)] ??= "";
  }
  // No virtue bonds: a dash for the lists, no color, empty slots and no level.
  for (const [field, value] of [["virtues.label", "—"], ["virtues.summary", "—"], ["virtues.color", ""], ["virtues.count", 0]]) expected[id(field)] ??= value;
  for (let index = 1; index <= CAIN_ENTRY_COUNT; index++) for (const part of ["name", "epithet", "level", "pips", "title", "color", "abilities", "strictures"]) {
    expected[id(`virtues.entry${index}.${part}`)] ??= part === "level" ? null : "";
  }
  return expected;
}
function fixture() {
  const actor = createCainCharacter();
  Object.assign(actor.system, { currentAgenda: "agenda", currentBlasphemies: ["blasphemy"], currentBlasphemyPowers: ["personal", "legacy"],
    afflictions: ["illness"], currentAgendaAbilities: ["ability"], currentUnboldedAgendaTasks: ["ordinary"], currentBoldedAgendaTasks: ["bold"], sinMarks: ["mark"] });
  actor.items = new Map();
  const world = new Map();
  const item = (itemId, type, name, system, parent = null) => ({ documentName: "Item", id: itemId, type, name, system, parent, allowed: true,
    testUserPermission(user, permission) { return this.allowed && user?.id === viewer.id && permission === "OBSERVER"; } });
  actor.items.set("personal", item("personal", "blasphemyPower", "Personal name", { powerName: "Personal power", powerDescription: "Personal edit" }, actor));
  for (const record of [item("personal", "blasphemyPower", "Wrong world copy", { powerName: "Wrong world copy", powerDescription: "Wrong world description" }),
    item("legacy", "blasphemyPower", "Legacy", { powerName: "Legacy power", powerDescription: "World description" }),
    item("illness", "affliction", "Affliction", { afflictionName: "Exhaustion", afflictionDescription: "Unrequested private description" }),
    item("ability", "agendaAbility", "Ability", { abilityName: "Care", abilityDescription: "Protect an ally" }),
    item("ordinary", "agendaTask", "Ordinary", { task: "Put people first" }), item("bold", "agendaTask", "Bold", { task: "Do no harm" }),
    item("mark", "sinMark", "Marked hand", { bodyPartName: "Hand" }), item("agenda", "agenda", "Agenda", { agendaName: "Temperance" }),
    // Catalog Smother colors: a grey accent with the signature color in its text color.
    item("blasphemy", "blasphemy", "Blasphemy", { blasphemyName: "Suppression", primaryColor: "#000000", accentColor: "#8f8f8f", textColor: "#ffe100" })]) world.set(record.id, record);
  const normalize = (requested = fields, options = {}) => cainAdapter.normalize(actor, { user: viewer, fields: requested, systemVersion: "1.3.26", worldItems: world, ...options });
  return { actor, world, normalize };
}

test("CAIN selected collections resolve embedded edits before world Items into bounded plain scalar summaries", () => {
  const { actor, normalize } = fixture(), before = structuredClone(actor.system);
  assert.deepEqual(normalize(), withEmptyEntries({
    [id("afflictions.summary")]: "Exhaustion",
    [id("powers.grouped")]: "Personal power, Legacy power", [id("agendaAbilities.grouped")]: "Care",
    [id("powers.summary")]: "Personal power\nPersonal edit\n\nLegacy power\nWorld description",
    [id("agendaAbilities.summary")]: "Care\nProtect an ally",
    [id("agendaTasks.summary")]: "▸ Put people first\n◆ Do no harm",
    [id("sinMarks.summary")]: "Marked hand",
    [id("agenda.label")]: "Agenda", [id("blasphemy.label")]: "Suppression", [id("blasphemy.color")]: "#e8a000",
    [id("powers.entry1.name")]: "Personal power", [id("powers.entry1.description")]: "Personal edit",
    [id("powers.entry1.preview")]: "Personal edit",
    [id("powers.entry2.name")]: "Legacy power", [id("powers.entry2.description")]: "World description",
    [id("powers.entry2.preview")]: "World description",
    [id("powers.entry3.name")]: "", [id("powers.entry3.description")]: "",
    [id("powers.entry3.preview")]: "",
    [id("agendaAbilities.entry1.name")]: "Care", [id("agendaAbilities.entry1.description")]: "Protect an ally",
    [id("agendaAbilities.entry1.preview")]: "Protect an ally",
    [id("agendaAbilities.entry2.name")]: "", [id("agendaAbilities.entry2.description")]: "",
    [id("agendaAbilities.entry2.preview")]: "",
    [id("agendaAbilities.entry3.name")]: "", [id("agendaAbilities.entry3.description")]: "",
    [id("agendaAbilities.entry3.preview")]: "",
    [id("powers.count")]: 2, [id("agendaAbilities.count")]: 1
  }));
  assert.deepEqual(actor.system, before);
  assert(!JSON.stringify(normalize()).includes("Unrequested private"));
  assert(!JSON.stringify(normalize()).includes("Wrong world"));
});

test("blasphemy color picks the first saturated sheet color and stays empty without a blasphemy", () => {
  assert.equal(cainBlasphemyColor({ accentColor: "#0064FF", textColor: "#ffffff" }), "#0064ff");
  assert.equal(cainBlasphemyColor({ accentColor: "#000000", textColor: "#ffdc00", primaryColor: "#333333" }), "#e8a000", "Bright yellow becomes a readable yellow-orange");
  assert.equal(cainBlasphemyColor({ accentColor: "#f79646" }), "#f79646", "Orange is not treated as yellow");
  assert.equal(cainBlasphemyColor({ accentColor: "#aaff00" }), "#aaff00", "Lime is not treated as yellow");
  assert.equal(cainBlasphemyColor({ accentColor: "#555555", textColor: "#ffffff" }), "#555555", "Greyscale sheets keep their accent");
  assert.equal(cainBlasphemyColor({ accentColor: "magenta" }), "");
  const { actor, normalize } = fixture();
  actor.system.currentBlasphemies = [];
  assert.equal(normalize([id("blasphemy.color")])[id("blasphemy.color")], "");
});

test("agenda caption matches the actual Character sheet document name, including translated and personal names", () => {
  const { actor, world, normalize } = fixture();
  const agenda = world.get("agenda");
  agenda.name = "Умеренность";
  agenda.system.agendaName = "Temperance";
  assert.equal(normalize([id("agenda.label")])[id("agenda.label")], "Умеренность");
  agenda.name = "Мой подход";
  assert.equal(normalize([id("agenda.label")])[id("agenda.label")], "Мой подход");
  actor.items.set("agenda", { ...agenda, name: "Unselected embedded agenda", parent: actor });
  assert.equal(normalize([id("agenda.label")])[id("agenda.label")], "Мой подход", "Native Character heading resolves currentAgenda from world Items only");
});

test("indexed power and agenda fields preserve selected order, empty slots, CAT display, and permission revocation", () => {
  const { actor, world, normalize } = fixture();
  const selected = [id("powers.entry1.name"), id("powers.entry1.description"), id("powers.entry2.name"), id("powers.count"), id("agendaAbilities.count")];
  actor.system.currentBlasphemyPowers.reverse();
  world.get("legacy").system.powerDescription = "Reaches {<CAT> range}.";
  assert.deepEqual(normalize(selected), {
    [selected[0]]: "Legacy power", [selected[1]]: "Reaches down the block.", [selected[2]]: "Personal power", [selected[3]]: 2, [selected[4]]: 1
  });
  world.get("legacy").allowed = false;
  assert.deepEqual(normalize(selected), { [selected[0]]: null, [selected[1]]: null, [selected[2]]: null, [selected[3]]: null, [selected[4]]: 1 });
  actor.system.currentBlasphemyPowers = [];
  assert.deepEqual(normalize(selected), { [selected[0]]: "", [selected[1]]: "", [selected[2]]: "", [selected[3]]: 0, [selected[4]]: 1 });
});

test("CAT tokens in learned power and agenda descriptions display the Character's prepared category without HTML damage", () => {
  const { actor, world, normalize } = fixture();
  actor.system.CATLEVEL.value = 3;
  actor.items.get("personal").system.powerDescription = "Affects {<CAT> people}; reaches {<CAT/2> range 1}.";
  world.get("ability").system.abilityDescription = "Size {&lt;CAT+1&gt; size}; magnitude {<CAT> magnitude -2}.";
  const values = normalize([id("powers.summary"), id("agendaAbilities.summary")]);
  assert.match(values[id("powers.summary")], /Affects large group; reaches down the block\./);
  assert.equal(values[id("agendaAbilities.summary")], "Care\nSize large vehicle; magnitude noticable.");
  actor.system.CATLEVEL.value = 1;
  assert.match(normalize([id("powers.summary")])[id("powers.summary")], /Affects a few; reaches across the street\./);
  assert.equal(cainCatText("{<CAT*2> CAT 1}", 4), "7");
  assert.equal(cainCatText("{<CAT/0> range} {<CAT> future_key}", 3), "{<CAT/0> range} {<CAT> future_key}");
  assert.equal(cainCatText("{<CAT> range}", undefined), "{<CAT> range}");
  assert.equal(cainCatText("{<CAT> range} [[1d6]]", 0), "touch [[1d6]]");
  assert.equal(cainPlainText(cainCatText("Неизвестный {<CAT> distance_normal 0}", 1)), "Неизвестный {<CAT> distance_normal 0}");
  assert.equal(cainPlainText("{&lt;CAT&gt; future_key 0}"), "{<CAT> future_key 0}");
});

test("compact preview fields visibly abbreviate at a word boundary while separate descriptions preserve longer sheet text", () => {
  const { actor, normalize } = fixture();
  const full = "Способность сохраняет актуальное описание из листа персонажа и показывает его без изменения правил игры. ".repeat(10).trim();
  actor.items.get("personal").system.powerDescription = full;
  const result = normalize([id("powers.entry1.preview"), id("powers.entry1.description")]);
  assert.equal(result[id("powers.entry1.description")], full);
  const preview = result[id("powers.entry1.preview")];
  assert(preview.length <= 90 && preview.endsWith("…"));
  assert(full.startsWith(preview.slice(0, -1)));
  assert.equal(full[preview.length - 1], " ", "Visible abbreviation ends at a complete word");
});

test("empty collections differ from missing, inaccessible, malformed, wrong-type and compendium references", () => {
  const { actor, world, normalize } = fixture(), field = id("afflictions.summary");
  actor.system.afflictions = []; assert.equal(normalize([field])[field], "—");
  for (const value of [undefined, null, "illness", ["missing"], ["Item.illness"], Array(33).fill("illness"), ["illness", null]]) {
    actor.system.afflictions = value; assert.equal(normalize([field])[field], null);
  }
  actor.system.afflictions = ["illness"];
  const item = world.get("illness");
  item.allowed = false; assert.equal(normalize([field])[field], null);
  item.allowed = true; item.type = "item"; assert.equal(normalize([field])[field], null);
  item.type = "affliction"; item.pack = "world.private"; assert.equal(normalize([field])[field], null);
  delete item.pack; assert.equal(normalize([field])[field], "Exhaustion");
  actor.items.set("illness", { ...item, parent: { uuid: "Actor.other" } });
  assert.equal(normalize([field])[field], null, "A mismatched embedded copy cannot fall through to an accessible world Item");
});

test("collection selection, Actor permissions and exact version/type guards prevent unrelated reads", () => {
  const { actor, normalize } = fixture();
  Object.defineProperty(actor, "items", { get() { throw new Error("Collection must remain unselected"); } });
  assert.deepEqual(normalize(["character.cain.cat"]), { "character.cain.cat": 3 });
  assert.deepEqual(normalize(fields, { systemVersion: "1.4.0" }), Object.fromEntries(fields.map(field => [field, null])));
  actor.type = "sin"; assert.deepEqual(normalize(), Object.fromEntries(fields.map(field => [field, null])));
  assert.equal(normalize(fields, { user: { id: "other" } }), null);
});

test("collection text refuses rich input without an inert parser, strips UUID IDs and remains bounded", () => {
  const { world, normalize } = fixture(), field = id("powers.summary");
  world.get("legacy").system.powerDescription = "@UUID[Item.private]{Readable label} and @UUID[Item.other]";
  assert.match(normalize([field])[field], /Readable label and …/);
  assert(!normalize([field])[field].includes("Item.private"));
  world.get("legacy").system.powerDescription = "x".repeat(900);
  assert.equal(normalize([field])[field].match(/x+/)[0].length, 800);
  world.get("legacy").system.powerDescription = "x".repeat(20001);
  assert.equal(normalize([field])[field], null);
  assert.equal(cainPlainText("A & B\u0000\r\n next"), "A & B\nnext");
  assert.equal(cainPlainText('<p>Public</p><section class="secret">Hidden</section>'), null);
});

// Parsed DOM fixtures exercise our secret/text traversal. HTML grammar itself belongs to
// the browser's native inert template parser, not a second handwritten parser in the provider.
function text(value) { return { nodeType: 3, textContent: value }; }
function element(tagName, children = [], attributes = {}) {
  return { nodeType: 1, tagName, childNodes: children, classList: (attributes.class ?? "").split(/\s+/).filter(Boolean),
    hasAttribute: key => Object.hasOwn(attributes, key), getAttribute: key => attributes[key] ?? null };
}
test("parsed rich text removes nested Foundry secrets, hidden content and executable blocks before extracting text", t => {
  const previous = globalThis.document;
  t.after(() => { if (previous === undefined) delete globalThis.document; else globalThis.document = previous; });
  globalThis.document = {
    createElement(tag) { assert.equal(tag, "template"); return { content: { nodeType: 11, childNodes: [element("P", [text("Public & visible")]),
      element("SECTION", [text("SECRET"), element("P", [text("NESTED SECRET")])], { class: "secret revealed" }),
      element("DIV", [text("HIDDEN")], { hidden: "" }), element("DIV", [text("CSS HIDDEN")], { style: "display: none" }),
      element("SCRIPT", [text("EXECUTABLE")]), element("STYLE", [text("CSS")]), element("P", [text("Next"), element("BR"), text("line")])] } }; }
  };
  assert.equal(cainPlainText("<p>parsed content</p>"), "Public & visible\n\nNext\nline");
});

function hooksMock() {
  let next = 0; const listeners = new Map();
  return { listeners, on(name, callback) { listeners.set(++next, { name, callback }); return next; }, off(_name, key) { listeners.delete(key); },
    fire(name, ...args) { for (const listener of listeners.values()) if (listener.name === name) listener.callback(...args); } };
}
const tick = () => new Promise(resolve => setTimeout(resolve, 8));
test("world Item edit/delete/permission changes invalidate only subscribed referencing Actors and clear stale summaries", async t => {
  const { actor, world } = fixture(), unrelated = createCainCharacter();
  unrelated.uuid = "Actor.unrelated"; unrelated.id = "unrelated";
  unrelated.system.afflictions = [];
  const hooks = hooksMock(), registry = new AdapterRegistry(); registry.register(genericAdapter); registry.register(cainAdapter);
  const previous = globalThis.game; globalThis.game = { items: world };
  t.after(() => { if (previous === undefined) delete globalThis.game; else globalThis.game = previous; });
  const service = new CharacterDataService({ adapters: registry, getUser: () => viewer, getSystemId: () => "cain", getSystemVersion: () => "1.3.26",
    getActors: () => ({ contents: [actor, unrelated] }), resolveUuid: uuid => [actor, unrelated].find(record => record.uuid === uuid), hooks, debounceMs: 0 });
  t.after(() => service.stop());
  const calls = [];
  service.subscribe(actor.uuid, uuid => calls.push(uuid)); service.subscribe(unrelated.uuid, uuid => calls.push(uuid)); service.start();
  const field = id("afflictions.summary"), item = world.get("illness");
  assert.equal((await service.resolve(actor.uuid, [field])).values[field], "Exhaustion");
  item.system.afflictionName = "Recovered affliction"; hooks.fire("updateItem", item); await tick();
  assert.deepEqual(calls, [actor.uuid]); calls.length = 0;
  assert.equal((await service.resolve(actor.uuid, [field])).values[field], "Recovered affliction");
  item.allowed = false; hooks.fire("updateItem", item, { ownership: {} }); await tick();
  assert.deepEqual(calls, [actor.uuid]); calls.length = 0;
  assert.equal((await service.resolve(actor.uuid, [field])).fieldStatus[field], "unavailable");
  world.delete(item.id); hooks.fire("deleteItem", item); await tick();
  assert.deepEqual(calls, [actor.uuid]); calls.length = 0;
  assert.equal((await service.resolve(actor.uuid, [field])).values[field], null);
  world.set(item.id, item); item.allowed = true; hooks.fire("createItem", item); await tick();
  assert.deepEqual(calls, [actor.uuid]);
  assert.equal((await service.resolve(actor.uuid, [field])).values[field], "Recovered affliction");
  service.stop(); assert.equal(hooks.listeners.size, 0);
});

test("name-only lists put one entry per line while name and description blocks stay separated", () => {
  const { actor, world, normalize } = fixture();
  world.set("cough", { ...world.get("illness"), id: "cough", system: { afflictionName: "Cough" } });
  actor.system.afflictions = ["illness", "cough"];
  assert.equal(normalize([id("afflictions.summary")])[id("afflictions.summary")], "Exhaustion\nCough");
  assert.equal(normalize([id("powers.summary")])[id("powers.summary")], "Personal power\nPersonal edit\n\nLegacy power\nWorld description");
});

test("multiclass powers and abilities kept from an earlier agenda say where they come from", () => {
  const { actor, world, normalize } = fixture();
  const item = (itemId, type, name, system, parent = null) => ({ documentName: "Item", id: itemId, type, name, system, parent, allowed: true,
    testUserPermission(user, permission) { return this.allowed && user?.id === viewer.id && permission === "OBSERVER"; } });
  // Two blasphemies: the personal copy of a Vector power records its catalog origin; a quirk is in no list but names its blasphemy.
  world.set("vector", item("vector", "blasphemy", "Vector", { blasphemyName: "Vector", powers: ["launch-catalog"], accentColor: "#808080", textColor: "#3366cc" }));
  world.set("tension", item("tension", "blasphemy", "Tension", { blasphemyName: "Tension", powers: ["sever"], accentColor: "#cc3333" }));
  world.set("sever", item("sever", "blasphemyPower", "Sever", { powerName: "Sever", powerDescription: "Cut", blasphemyType: "Tension" }));
  const launch = item("launch", "blasphemyPower", "Launch", { powerName: "Launch", powerDescription: "Throw", blasphemyType: "Vector" }, actor);
  launch.flags = { cain: { originWorldId: "launch-catalog" } };
  actor.items.set("launch", launch);
  actor.items.set("rail", item("rail", "blasphemyPower", "Rail", { powerName: "Rail", powerDescription: "Speed", blasphemyType: "Vector", isPassive: true }, actor));
  Object.assign(actor.system, { currentBlasphemies: ["vector", "tension"], currentBlasphemyPowers: ["launch", "rail", "sever"] });
  // The agenda changed from Loner to Beast; the Loner ability stays.
  world.set("loner", item("loner", "agenda", "Loner", { agendaName: "Loner", abilities: ["fine"] }));
  world.set("beast", item("beast", "agenda", "Beast", { agendaName: "Beast", abilities: ["red"] }));
  world.set("fine", item("fine", "agendaAbility", "Fine", { abilityName: "It's nothing", abilityDescription: "Ignore an injury" }));
  world.set("red", item("red", "agendaAbility", "Red", { abilityName: "Red muscle", abilityDescription: "+1D" }));
  Object.assign(actor.system, { currentAgenda: "beast", currentAgendaAbilities: ["fine", "red"] });
  const values = normalize();
  assert.deepEqual([1, 2, 3].map(index => values[id(`powers.entry${index}.source`)]), ["Vector", "Vector", "Tension"]);
  assert.equal(values[id("powers.grouped")], "Vector: Launch, Rail\nTension: Sever");
  assert.deepEqual([1, 2, 3].map(index => values[id(`powers.entry${index}.title`)]), ["Vector – Launch", "Vector – Rail", "Tension – Sever"]);
  assert.deepEqual([1, 2, 3, 4].map(index => values[id(`powers.entry${index}.color`)]), ["#3366cc", "#3366cc", "#cc3333", ""],
    "Each power takes its own blasphemy's color; the quirk takes the color of the blasphemy it names");
  assert.equal(values[id("powers.summary")], "Launch (Vector)\nThrow\n\nRail (Vector)\nSpeed\n\nSever (Tension)\nCut",
    "A multiclassed exorcist's powers name their blasphemy");
  assert.deepEqual([values[id("agendaAbilities.entry1.source")], values[id("agendaAbilities.entry2.source")]], ["Loner", "Beast"]);
  assert.equal(values[id("agendaAbilities.summary")], "It's nothing (Loner)\nIgnore an injury\n\nRed muscle\n+1D", "Only abilities from another agenda are marked");
  assert.equal(values[id("agendaAbilities.grouped")], "Loner: It's nothing\nBeast: Red muscle");
  // One blasphemy: its own powers, a quirk naming it included, stay unmarked.
  Object.assign(actor.system, { currentBlasphemies: ["vector"], currentBlasphemyPowers: ["launch", "rail"] });
  assert.equal(normalize([id("powers.summary")])[id("powers.summary")], "Launch\nThrow\n\nRail\nSpeed");
  // A catalog agenda the viewer cannot observe names nothing, and the abilities still show.
  world.get("loner").allowed = false;
  assert.equal(normalize([id("agendaAbilities.entry1.source")])[id("agendaAbilities.entry1.source")], "");
  assert.equal(normalize([id("agendaAbilities.entry1.title")])[id("agendaAbilities.entry1.title")], "It's nothing", "Without a nameable source the line keeps the name");
});

test("a renamed agenda refreshes the abilities taken from it, even after the agenda changed", () => {
  const actor = { type: "character", system: { currentAgenda: "beast", currentAgendaAbilities: ["fine"] } };
  const agenda = { documentName: "Item", id: "loner", type: "agenda", system: { abilities: ["fine"] } };
  assert.equal(cainCollectionAffected("updateItem", { actor, document: agenda }), true);
  assert.equal(cainCollectionAffected("updateItem", { actor, document: { ...agenda, id: "other", system: { abilities: ["else"] } } }), false);
});

test("character color rules for a blasphemy also color the powers of that blasphemy", async t => {
  const { actor, world } = fixture();
  const item = (itemId, type, name, system, parent = null) => ({ documentName: "Item", id: itemId, type, name, system, parent, allowed: true,
    testUserPermission(user, permission) { return this.allowed && user?.id === viewer.id && permission === "OBSERVER"; } });
  world.set("vector", item("vector", "blasphemy", "Vector", { blasphemyName: "Vector", powers: ["launch"], accentColor: "#3366cc" }));
  world.set("tension", item("tension", "blasphemy", "Tension", { blasphemyName: "Tension", powers: ["sever"], accentColor: "#cc3333" }));
  world.set("launch", item("launch", "blasphemyPower", "Launch", { powerName: "Launch", powerDescription: "Throw" }));
  world.set("sever", item("sever", "blasphemyPower", "Sever", { powerName: "Sever", powerDescription: "Cut" }));
  Object.assign(actor.system, { currentBlasphemies: ["vector", "tension"], currentBlasphemyPowers: ["launch", "sever"] });
  const registry = new AdapterRegistry(); registry.register(genericAdapter); registry.register(cainAdapter);
  const previous = globalThis.game; globalThis.game = { items: world };
  t.after(() => { if (previous === undefined) delete globalThis.game; else globalThis.game = previous; });
  let rules = { field: "", colors: { Vector: "#00aa00" } };
  const service = new CharacterDataService({ adapters: registry, getUser: () => viewer, getSystemId: () => "cain", getSystemVersion: () => "1.3.26",
    getActors: () => ({ contents: [actor] }), resolveUuid: uuid => uuid === actor.uuid ? actor : null, getAccentRules: () => rules, debounceMs: 0 });
  t.after(() => service.stop());
  const fields = [id("powers.entry1.color"), id("powers.entry2.color")];
  assert.deepEqual(Object.values((await service.resolve(actor.uuid, fields)).values), ["#00aa00", "#cc3333"], "The rule wins; a blasphemy without one keeps its sheet color");
  assert.equal((await service.resolve(actor.uuid, fields)).values[id("powers.entry1.source")], undefined, "The source is read for the rule, not returned");
  // Rules keyed by another field (a class, say) do not speak of blasphemies.
  rules = { field: id("agenda.label"), colors: { Vector: "#00aa00" } };
  service.refresh?.();
  assert.equal((await service.resolve(actor.uuid, fields)).values[id("powers.entry1.color")], "#3366cc");
});

test("Harpocrates Dossier blasphemies with CAIN's default colors take their colors from the book", () => {
  const defaults = { primaryColor: "#2a2a2a", accentColor: "#FF00FF", secondaryColor: "#555555", textColor: "#ffffff" };
  const blasphemy = (name, system = defaults, flags = {}) => ({ name, flags, system: { blasphemyName: name, ...system } });
  assert.equal(cainBlasphemyItemColor(blasphemy("Истерия")), "#22c270");
  assert.equal(cainBlasphemyItemColor(blasphemy("Раскол")), "#ff00f0", "cain-ru's name for Severed");
  assert.equal(cainBlasphemyItemColor(blasphemy("Раздвоение")), "#ff00f0", "the book's name for Severed");
  assert.equal(cainBlasphemyItemColor(blasphemy("Рёв")), "#e8a000", "Bright book yellow stays readable, like the core yellows");
  assert.equal(cainBlasphemyItemColor(blasphemy("Translated", defaults, { babele: { originalName: "Enigmata" } })), "#a087f9");
  assert.deepEqual(["Завоевание", "Война", "Голод", "Смерть"].map(name => cainBlasphemyItemColor(blasphemy(name))), ["#ffffff", "#ff0000", "#000000", "#e5ffae"],
    "The XK class are the four horsemen");
  assert.equal(cainBlasphemyItemColor(blasphemy("Истерия", { ...defaults, accentColor: "#0055ff" })), "#0055ff", "A blasphemy colored by the GM keeps its colors");
  assert.equal(cainBlasphemyItemColor(blasphemy("Sympathy")), "#9966ff", "Other blasphemies with default colors keep the usual reading");
});

// Two bonds as CAIN 1.3.26 stores them: { bondId, currentLevel } naming world "bond" Items.
function virtueFixture() {
  const { actor, world, normalize } = fixture();
  const add = (itemId, type, name, system, flags = {}) => world.set(itemId, { documentName: "Item", id: itemId, type, name, system, flags, parent: null, allowed: true,
    testUserPermission(user, permission) { return this.allowed && user?.id === viewer.id && permission === "OBSERVER"; } });
  const defaults = { primaryColor: "#2a2a2a", accentColor: "#ff00ff", secondaryColor: "#555555", textColor: "#ffffff" };
  add("justice", "bond", "Правосудие", { ...defaults, virtueName: "ПАЛАЧ", abilities: ["j3", "j0", "j1", "j2"], highBlasphemy: "law", highBlasphemyLevel: 1,
    strictures: ["Вы не можете ослушаться приказа начальства.", "Бросайте 0d,\nесли нарушаете закон."] }, { "cain-ru": { search: { originalName: "Justice" } } });
  add("j0", "bondAbility", "Правосудие, связь 0", { bondLevel: 0, abilityDescription: "Дополнительное условие\nполучения опыта." });
  add("j1", "bondAbility", "Правосудие, связь 1", { bondLevel: 1, abilityDescription: "Вы получаете богохульство Закон." });
  add("j2", "bondAbility", "Правосудие, связь 2", { bondLevel: 2, abilityDescription: "Казнённый грех уменьшается ещё на 1." });
  add("j3", "bondAbility", "Правосудие, связь 3", { bondLevel: 3, abilityDescription: "Ещё не получено." });
  add("faith", "bond", "Faith", { ...defaults, virtueName: "THE TIMID", strictures: [], abilities: ["f0", "f1"] });
  add("f0", "bondAbility", "Faith Bond 0", { bondLevel: 0, abilityDescription: "" });
  add("f1", "bondAbility", "Faith Bond 1", { bondLevel: 1, abilityDescription: "Not yet" });
  add("law", "blasphemyPower", "Закон", { powerName: "Закон", powerDescription: "Суд", blasphemyType: "Высшее богохульство" });
  actor.system.bonds = [{ bondId: "justice", currentLevel: 2 }, { bondId: "faith", currentLevel: 0 }];
  const virtues = () => Object.fromEntries(Object.entries(normalize()).filter(([field]) => field.startsWith(id("virtues."))));
  return { actor, world, normalize, virtues };
}

test("every virtue bond shows its book color, its bond level and the abilities it gives now", () => {
  const { actor, virtues } = virtueFixture(), before = structuredClone(actor.system);
  const justice = "▸ Дополнительное условие получения опыта.\n▸ Вы получаете богохульство Закон.\n▸ Казнённый грех уменьшается ещё на 1.";
  assert.deepEqual(virtues(), withEmptyEntries({
    [id("virtues.label")]: "Правосудие\nFaith", [id("virtues.count")]: 2, [id("virtues.color")]: "#91ffef",
    [id("virtues.summary")]: `Правосудие ●●○\n${justice}\n\nFaith ○○○\n▸ Faith Bond 0`,
    [id("virtues.entry1.name")]: "Правосудие", [id("virtues.entry1.epithet")]: "ПАЛАЧ", [id("virtues.entry1.level")]: 2,
    [id("virtues.entry1.pips")]: "●●○", [id("virtues.entry1.title")]: "Правосудие ●●○", [id("virtues.entry1.color")]: "#91ffef",
    [id("virtues.entry1.abilities")]: justice,
    [id("virtues.entry1.strictures")]: "▸ Вы не можете ослушаться приказа начальства.\n▸ Бросайте 0d, если нарушаете закон.",
    [id("virtues.entry2.name")]: "Faith", [id("virtues.entry2.epithet")]: "THE TIMID", [id("virtues.entry2.level")]: 0,
    [id("virtues.entry2.pips")]: "○○○", [id("virtues.entry2.title")]: "Faith ○○○", [id("virtues.entry2.color")]: "#ffc93b",
    [id("virtues.entry2.abilities")]: "▸ Faith Bond 0"
  }, false));
  assert.deepEqual(actor.system, before);
});

test("virtue bonds read like CAIN's sheet and refuse what cannot be shown", () => {
  const { actor, world, virtues } = virtueFixture();
  actor.system.bonds = [{ bondId: "justice", currentLevel: 7 }, { bondId: "justice", currentLevel: 1 }];
  assert.equal(virtues()[id("virtues.count")], 1, "A virtue is bonded once");
  assert.equal(virtues()[id("virtues.entry1.level")], 3, "Bond levels stop at 3");
  assert.equal(virtues()[id("virtues.entry1.abilities")].split("\n").length, 4);
  for (const bonds of ["justice", [{ bondId: "not an id" }], [{ bondId: "justice", currentLevel: 1.5 }], [{ bondId: "gone" }]]) {
    actor.system.bonds = bonds;
    assert(Object.values(virtues()).every(value => value === null), JSON.stringify(bonds));
  }
  actor.system.bonds = [{ bondId: "justice", currentLevel: 0 }];
  world.get("justice").allowed = false;
  assert.equal(virtues()[id("virtues.entry1.name")], null, "A virtue the stream account cannot observe stays hidden");
  world.get("justice").allowed = true;
  world.get("j0").allowed = false;
  assert.equal(virtues()[id("virtues.entry1.abilities")], null);
  assert.equal(virtues()[id("virtues.entry1.name")], "Правосудие");
  delete actor.system.bonds;
  assert.equal(virtues()[id("virtues.count")], 0, "A Character from before bonds has none");
});

test("virtues keep the books' colors until the GM recolors them", () => {
  const defaults = { primaryColor: "#2a2a2a", accentColor: "#FF00FF" };
  const virtue = (name, system = defaults, flags = {}) => ({ type: "bond", name, flags, system });
  assert.deepEqual(["Правосудие", "Вера", "Милосердие", "Стойкость", "Надежда", "Благоразумие"].map(name => cainVirtueItemColor(virtue(name))),
    ["#91ffef", "#ffc93b", "#e40df2", "#f20d0d", "#9f00ff", "#0d79f2"]);
  assert.deepEqual(["Chastity", "Sobriety", "Absolution"].map(name => cainVirtueItemColor(virtue(name))), ["#fddff0", "#ffaa00", "#ff5500"],
    "The Harpocrates Dossier's virtues");
  assert.equal(cainVirtueItemColor(virtue("Перевод", defaults, { babele: { originalName: "Hope" } })), "#9f00ff");
  assert.equal(cainVirtueItemColor(virtue("Вера", { ...defaults, accentColor: "#00aa55" })), "#00aa55", "A recolored virtue keeps its colors");
  assert.equal(cainVirtueItemColor(virtue("Своя добродетель")), "#9966ff", "An unknown virtue reads like any default-colored Item");
  assert.equal(cainBlasphemyItemColor({ name: "Перевод", flags: { "cain-ru": { search: { originalName: "Hysteria" } } }, system: defaults }), "#22c270",
    "cain-ru's original names find blasphemies too");
});

test("a high blasphemy comes from the virtue that gave it, in that virtue's color", () => {
  const { actor, normalize } = virtueFixture();
  actor.system.currentBlasphemyPowers = ["law"];
  const values = normalize([id("powers.entry1.source"), id("powers.entry1.title"), id("powers.entry1.color"), id("powers.grouped")]);
  assert.deepEqual(Object.values(values), ["Правосудие", "Правосудие – Закон", "#91ffef", "Правосудие: Закон"]);
  actor.system.bonds = [];
  assert.deepEqual(Object.values(normalize([id("powers.entry1.source"), id("powers.entry1.color")])), ["Высшее богохульство", ""],
    "Without the bond it is the power's own blasphemy type");
});

test("edits to a bonded virtue or one of its abilities refresh the Character", t => {
  const { actor, world } = virtueFixture();
  const previous = globalThis.game; globalThis.game = { items: world };
  t.after(() => { if (previous === undefined) delete globalThis.game; else globalThis.game = previous; });
  const affected = itemId => cainCollectionAffected("updateItem", { actor, document: world.get(itemId) });
  assert.deepEqual(["justice", "j3", "faith", "f1"].map(affected), [true, true, true, true]);
  actor.system.bonds = [{ bondId: "faith", currentLevel: 0 }];
  assert.deepEqual(["justice", "j3", "f1"].map(affected), [false, false, true]);
});

test("character color rules for a virtue's name color that virtue", async t => {
  const { actor, world } = virtueFixture();
  const registry = new AdapterRegistry(); registry.register(genericAdapter); registry.register(cainAdapter);
  const previous = globalThis.game; globalThis.game = { items: world };
  t.after(() => { if (previous === undefined) delete globalThis.game; else globalThis.game = previous; });
  const service = new CharacterDataService({ adapters: registry, getUser: () => viewer, getSystemId: () => "cain", getSystemVersion: () => "1.3.26",
    getActors: () => ({ contents: [actor] }), resolveUuid: uuid => uuid === actor.uuid ? actor : null,
    getAccentRules: () => ({ field: "", colors: { "Правосудие": "#008888" } }), debounceMs: 0 });
  t.after(() => service.stop());
  const fields = [id("virtues.entry1.color"), id("virtues.entry2.color")];
  assert.deepEqual(Object.values((await service.resolve(actor.uuid, fields)).values), ["#008888", "#ffc93b"]);
});
