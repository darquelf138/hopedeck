/**
 * Daggerheart adapter, written against the Foundryborne "daggerheart" system 2.x (Foundry v14).
 *
 * Data paths used (all confirmed in the system source):
 *   Fear            game.settings 'daggerheart.ResourcesFear' (Number), max = homebrew.maxFear
 *   Countdowns      game.settings 'daggerheart.Countdowns' -> .countdowns[id].progress.{current,start}
 *                   (counts DOWN to 0; "start" is the top of the clock)
 *   Spotlight       ui.combat.setCombatantSpotlight(id); combatant.system.spotlight.{requesting,requestOrderIndex}
 *   HP / Stress     actor.system.resources.{hitPoints,stress}.{value,max}, value = boxes MARKED
 *   Hope            actor.system.resources.hope.{value,max}, value = Hope you HAVE
 */
const SYS = 'daggerheart';
const FEAR_KEY = 'ResourcesFear';
const COUNTDOWN_KEY = 'Countdowns';

const MARKABLE = new Set(['hitPoints', 'stress', 'hope']);

const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function requireGM() {
  if (!game.user.isGM) throw new Error(t('HOPEDECK.Notify.GMOnly'));
}

/* ---------------------------------------------------------------- */
/*  Reading state                                                   */
/* ---------------------------------------------------------------- */

function maxFear() {
  return game.system.settings?.homebrew?.maxFear ?? game.settings.get(SYS, 'Homebrew')?.maxFear ?? 12;
}

function readFear() {
  return { value: Number(game.settings.get(SYS, FEAR_KEY) ?? 0), max: maxFear() };
}

function readCountdowns() {
  const setting = game.settings.get(SYS, COUNTDOWN_KEY);
  const entries = Object.entries(setting?.countdowns ?? {});
  return entries.map(([id, cd]) => ({
    id,
    name: cd.name,
    type: cd.type, // 'narrative' | 'encounter'
    current: Number(cd.progress?.current ?? 0),
    start: Number(cd.progress?.start ?? 0),
    progressType: cd.progress?.type, // custom | spotlight | characterSpotlight | ...
    img: cd.img
  }));
}

function activeCombat() {
  return ui.combat?.viewed ?? game.combat ?? null;
}

function readCombat() {
  const combat = activeCombat();
  if (!combat) return { active: false };
  const spotlit = combat.turn !== null && combat.turn !== undefined ? combat.combatant : null;
  const combatants = combat.combatants.contents.map((c) => ({
    id: c.id,
    name: c.name,
    isNPC: c.isNPC,
    defeated: Boolean(c.system?.isDefeated ?? c.defeated),
    requesting: Boolean(c.system?.spotlight?.requesting),
    requestOrder: c.system?.spotlight?.requestOrderIndex ?? 0,
    actionTokens: c.system?.actionTokens ?? null
  }));
  return {
    active: true,
    round: combat.round,
    spotlight: spotlit ? { id: spotlit.id, name: spotlit.name, isNPC: spotlit.isNPC } : null,
    requests: combatants.filter((c) => c.requesting).sort((a, b) => a.requestOrder - b.requestOrder),
    combatants
  };
}

function resource(actor, key) {
  const r = actor?.system?.resources?.[key];
  if (!r) return null;
  return { value: Number(r.value ?? 0), max: Number(r.max ?? 0) };
}

function readSelected() {
  const tokens = canvas?.tokens?.controlled ?? [];
  const token = tokens[0];
  const actor = token?.actor;
  if (!actor) return null;
  return {
    tokenId: token.id,
    actorId: actor.id,
    name: token.name ?? actor.name,
    type: actor.type, // adversary | character | companion | environment
    count: tokens.length,
    difficulty: actor.system?.difficulty ?? null,
    hitPoints: resource(actor, 'hitPoints'),
    stress: resource(actor, 'stress'),
    hope: resource(actor, 'hope')
  };
}

/* ---------------------------------------------------------------- */
/*  Actions                                                         */
/* ---------------------------------------------------------------- */

async function setFear(value) {
  requireGM();
  const { max } = readFear();
  await game.settings.set(SYS, FEAR_KEY, clamp(Math.round(value), 0, max));
}

async function writeCountdowns(mutate) {
  requireGM();
  const setting = game.settings.get(SYS, COUNTDOWN_KEY);
  const data = setting.toObject();
  mutate(data.countdowns);
  // Use the system's own setter so other clients' countdown windows refresh.
  const DhCountdowns = game.system.api?.applications?.ui?.DhCountdowns;
  if (DhCountdowns?.gmSetSetting) await DhCountdowns.gmSetSetting(data);
  else await game.settings.set(SYS, COUNTDOWN_KEY, data);
}

function selectedCombatant() {
  const combat = activeCombat();
  if (!combat) throw new Error(t('HOPEDECK.Notify.NoCombat'));
  const token = canvas.tokens.controlled[0];
  if (!token) throw new Error(t('HOPEDECK.Notify.NoToken'));
  const combatant = combat.combatants.find((c) => c.tokenId === token.id);
  if (!combatant) throw new Error(t('HOPEDECK.Notify.NotInCombat'));
  return combatant;
}

export const daggerheart = {
  id: SYS,

  watchHooks: [
    'updateSetting',
    'createCombat',
    'updateCombat',
    'deleteCombat',
    'createCombatant',
    'updateCombatant',
    'deleteCombatant',
    'controlToken',
    'updateActor',
    'updateToken',
    'canvasReady'
  ],

  getState() {
    return {
      system: SYS,
      isGM: game.user.isGM,
      world: game.world.title,
      fear: readFear(),
      countdowns: readCountdowns(),
      combat: readCombat(),
      selected: readSelected()
    };
  },

  actions: {
    /** args: { delta } */
    'fear.adjust': async ({ delta = 1 }) => setFear(readFear().value + Number(delta)),

    /** args: { value } */
    'fear.set': async ({ value = 0 }) => setFear(Number(value)),

    /** args: { id, delta } — negative delta ticks the countdown toward 0 */
    'countdown.adjust': async ({ id, delta = -1 }) =>
      writeCountdowns((all) => {
        const cd = all[id];
        if (!cd) throw new Error(`Countdown not found (${id}). Pick it again on the key.`);
        cd.progress.current = clamp(cd.progress.current + Number(delta), 0, cd.progress.start);
      }),

    /** args: { id } — reset to the top */
    'countdown.reset': async ({ id }) =>
      writeCountdowns((all) => {
        const cd = all[id];
        if (!cd) throw new Error(`Countdown not found (${id}). Pick it again on the key.`);
        cd.progress.current = cd.progress.start;
      }),

    /** Spotlight the selected token's combatant (same as the system's Spotlight keybinding). */
    'spotlight.selected': async () => {
      requireGM();
      await ui.combat.setCombatantSpotlight(selectedCombatant().id);
    },

    /** Spotlight whoever has been waiting longest in the request queue. */
    'spotlight.nextRequest': async () => {
      requireGM();
      const next = readCombat().requests?.[0];
      if (!next) return;
      await ui.combat.setCombatantSpotlight(next.id);
    },

    /** Hand the spotlight back: no one is spotlit. */
    'spotlight.clear': async () => {
      requireGM();
      if (!activeCombat()) throw new Error(t('HOPEDECK.Notify.NoCombat'));
      if (ui.combat.clearTurn) await ui.combat.clearTurn();
      else await activeCombat().update({ turn: null });
    },

    /**
     * Mark/clear a resource on every selected token, so a whole group of minions takes it at once.
     * args: { resource: 'hitPoints'|'stress'|'hope', delta }
     */
    'resource.adjust': async ({ resource: key = 'hitPoints', delta = 1 }) => {
      if (!MARKABLE.has(key)) throw new Error(`Unknown resource "${key}"`);
      const tokens = canvas.tokens.controlled;
      if (!tokens.length) throw new Error(t('HOPEDECK.Notify.NoToken'));
      const updates = tokens.map(async (token) => {
        const actor = token.actor;
        const r = resource(actor, key);
        if (!r || !actor.isOwner) return;
        const hi = r.max > 0 ? r.max : Infinity;
        const value = clamp(r.value + Number(delta), 0, hi);
        if (value !== r.value) await actor.update({ [`system.resources.${key}.value`]: value });
      });
      await Promise.all(updates);
    },

    /** args: { name } */
    'macro.run': async ({ name }) => {
      const macro = game.macros.getName(name);
      if (!macro) throw new Error(t('HOPEDECK.Notify.NoMacro', { name }));
      await macro.execute();
    }
  }
};
