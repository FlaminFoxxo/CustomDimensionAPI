// Shattered Sky - the Lumenari Journal (per player). Use it to open a form with the story chapters you
// have unlocked and your milestone progress. The first Sky Fragment you hold grants "A Piece of the Sky"
// and a free journal. Chapters V-VIII are written in later phases; until then they show as sealed.

import { ItemStack, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { MILESTONES, grantMilestone, hasMilestone, milestonesOf } from "../lore/milestones.js";

/** @typedef {import("@minecraft/server").Player} Player */
/** @typedef {import("@minecraft/server").RawMessage} RawMessage */

const GIVEN_PROP = "shsky:journal_given";

/**
 * Chapter order. `unlock` is the milestone that opens it (undefined = written in a later phase);
 * `paragraphs` is the number of `shsky.journal.chapter.<n>.p<i>` lang keys.
 * @type {readonly { unlock: string | undefined, paragraphs: number }[]}
 */
const CHAPTERS = Object.freeze([
  { unlock: "a_piece_of_the_sky", paragraphs: 3 },
  { unlock: "into_the_blue", paragraphs: 3 },
  { unlock: "updraft_rider", paragraphs: 3 },
  { unlock: "the_tempest_falls", paragraphs: 3 },
  { unlock: undefined, paragraphs: 0 },
  { unlock: undefined, paragraphs: 0 },
  { unlock: undefined, paragraphs: 0 },
  { unlock: undefined, paragraphs: 0 },
]);

/**
 * @param {Player} player
 * @param {number} index
 */
const chapterOpen = (player, index) => {
  const id = CHAPTERS[index].unlock;
  return id !== undefined && hasMilestone(player, id);
};

/** @param {Player} player */
async function openMain(player) {
  const done = milestonesOf(player);
  const unlocked = CHAPTERS.filter((_, i) => chapterOpen(player, i)).length;
  const form = new ActionFormData()
    .title({ translate: "shsky.journal.title" })
    .body({ translate: "shsky.journal.summary", with: [String(unlocked), String(CHAPTERS.length),
                                                     String(MILESTONES.filter((m) => done.has(m)).length), String(MILESTONES.length)] })
    .button({ translate: "shsky.journal.chapters" }, "textures/items/shsky/lumenari_journal")
    .button({ translate: "shsky.journal.milestones" }, "textures/items/shsky/storm_core");
  const res = await form.show(player);
  if (res.canceled) return;
  if (res.selection === 0) await openChapterList(player);
  else if (res.selection === 1) await openMilestones(player);
}

/** @param {Player} player */
async function openChapterList(player) {
  const form = new ActionFormData().title({ translate: "shsky.journal.chapters" });
  CHAPTERS.forEach((_, i) => {
    form.button(chapterOpen(player, i) ? { translate: `shsky.journal.chapter.${i + 1}.title` }
                                       : { rawtext: [{ text: "§8" }, { translate: "shsky.journal.locked" }] });
  });
  form.button({ translate: "shsky.journal.back" });
  const res = await form.show(player);
  if (res.canceled || res.selection === undefined) return;
  if (res.selection >= CHAPTERS.length) {
    await openMain(player);
    return;
  }
  await openChapter(player, res.selection);
}

/**
 * @param {Player} player
 * @param {number} index
 */
async function openChapter(player, index) {
  /** @type {RawMessage[]} */
  const body = [];
  if (chapterOpen(player, index)) {
    for (let p = 1; p <= CHAPTERS[index].paragraphs; p++) {
      if (p > 1) body.push({ text: "\n\n" });
      body.push({ translate: `shsky.journal.chapter.${index + 1}.p${p}` });
    }
  } else {
    body.push({ translate: "shsky.journal.locked_body" });
  }
  const form = new ActionFormData()
    .title(chapterOpen(player, index) ? { translate: `shsky.journal.chapter.${index + 1}.title` } : { translate: "shsky.journal.locked" })
    .body({ rawtext: body })
    .button({ translate: "shsky.journal.back" });
  const res = await form.show(player);
  if (!res.canceled) await openChapterList(player);
}

/** @param {Player} player */
async function openMilestones(player) {
  const done = milestonesOf(player);
  /** @type {RawMessage[]} */
  const body = [];
  MILESTONES.forEach((id, i) => {
    if (i > 0) body.push({ text: "\n" });
    const have = done.has(id);
    body.push({ text: have ? "§a✔ §f" : "§7✘ " }, { translate: `shsky.milestone.${id}` },
              { text: have ? "§7 - " : "§8 - " }, { translate: `shsky.milestone.${id}.desc` });
  });
  const form = new ActionFormData()
    .title({ translate: "shsky.journal.milestones" })
    .body({ rawtext: body })
    .button({ translate: "shsky.journal.back" });
  const res = await form.show(player);
  if (!res.canceled) await openMain(player);
}

/**
 * Gives the journal to a player once (into the inventory, or at their feet if it is full).
 * @param {Player} player
 */
function giveJournal(player) {
  if (player.getDynamicProperty(GIVEN_PROP) === true) return;
  player.setDynamicProperty(GIVEN_PROP, true);
  const inventory = /** @type {import("@minecraft/server").EntityInventoryComponent | undefined} */ (player.getComponent("minecraft:inventory"));
  const leftover = inventory?.container?.addItem(new ItemStack("shsky:lumenari_journal", 1));
  if (leftover || !inventory?.container) player.dimension.spawnItem(new ItemStack("shsky:lumenari_journal", 1), player.location);
  player.onScreenDisplay.setActionBar({ translate: "shsky.journal.given" });
}

/** @type {import("@minecraft/server").ItemCustomComponent} */
export const JournalComponent = {
  onUse({ source }) {
    source.playSound("item.book.page_turn");
    void openMain(source).catch((error) => console.warn(`[Shattered Sky] Journal failed: ${error}`));
  },
};

export function initJournal() {
  world.afterEvents.playerInventoryItemChange.subscribe(({ player, itemStack }) => {
    if (itemStack?.typeId !== "shsky:sky_fragment" || hasMilestone(player, "a_piece_of_the_sky")) return;
    grantMilestone(player, "a_piece_of_the_sky");
    giveJournal(player);
  }, { includeItems: ["shsky:sky_fragment"] });
}
