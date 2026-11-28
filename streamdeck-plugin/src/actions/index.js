import streamDeck from '@elgato/streamdeck';
import { HopeDeckAction } from './base.js';
import { foundry } from '../server.js';
import { fearKey, countdownKey, spotlightKey, resourceKey, macroKey, barFeedback } from '../render.js';

const UUID = 'com.hopedeck.foundry';
const num = (v, fallback) => (Number.isFinite(Number(v)) && v !== '' && v !== undefined ? Number(v) : fallback);

/* ------------------------------------------------------------------ */
/* Fear                                                                */
/*   gain mode (default): tap +1 Fear, hold −1                         */
/*   spend mode:          tap −1 Fear, hold +1                         */
/*   dial: turn to add/remove, press to spend 1                        */
/* ------------------------------------------------------------------ */
export class FearAction extends HopeDeckAction {
  manifestId = `${UUID}.fear`;
  title = 'Fear';

  face(_s, state) {
    return fearKey(state.fear);
  }
  feedback(_s, state) {
    return barFeedback('Fear', state.fear.value, state.fear.max);
  }
  tap(s) {
    const step = num(s.step, 1);
    return foundry.send('fear.adjust', { delta: s.mode === 'spend' ? -step : step });
  }
  hold(s) {
    const step = num(s.step, 1);
    return foundry.send('fear.adjust', { delta: s.mode === 'spend' ? step : -step });
  }
  rotate(_s, _state, ticks) {
    return foundry.send('fear.adjust', { delta: ticks });
  }
}

/* ------------------------------------------------------------------ */
/* Countdown — tap ticks it down one, hold resets it to the top        */
/* ------------------------------------------------------------------ */
export class CountdownAction extends HopeDeckAction {
  manifestId = `${UUID}.countdown`;
  title = 'Countdown';

  #find(s, state) {
    const list = state?.countdowns ?? [];
    return list.find((c) => c.id === s.countdownId) ?? null;
  }
  face(s, state) {
    return countdownKey(this.#find(s, state));
  }
  feedback(s, state) {
    const cd = this.#find(s, state);
    return cd ? barFeedback(cd.name, cd.current, cd.start) : { title: 'Countdown', value: 'pick one', indicator: { value: 0 } };
  }
  tap(s, state) {
    if (!this.#find(s, state)) return false;
    return foundry.send('countdown.adjust', { id: s.countdownId, delta: s.direction === 'up' ? 1 : -1 });
  }
  hold(s, state) {
    if (!this.#find(s, state)) return false;
    return foundry.send('countdown.reset', { id: s.countdownId });
  }
  rotate(s, state, ticks) {
    if (!this.#find(s, state)) return false;
    return foundry.send('countdown.adjust', { id: s.countdownId, delta: ticks });
  }

  /** The property inspector's countdown dropdown asks for this list (sdpi-components datasource). */
  async onSendToPlugin(ev) {
    if (ev.payload?.event !== 'getCountdowns') return;
    const items = (foundry.state?.countdowns ?? []).map((c) => ({
      value: c.id,
      label: `${c.name} (${c.type === 'encounter' ? 'encounter' : 'narrative'})`
    }));
    await streamDeck.ui.sendToPropertyInspector({
      event: 'getCountdowns',
      items: items.length ? items : [{ value: '', label: foundry.connected ? 'No countdowns in this world' : 'Connect Foundry first', disabled: true }]
    });
  }
}

/* ------------------------------------------------------------------ */
/* Spotlight                                                           */
/*   selected:    spotlight the selected token (hold = hand it back)   */
/*   nextRequest: spotlight whoever asked first                        */
/*   clear:       nobody spotlit — the GM's move                       */
/* ------------------------------------------------------------------ */
export class SpotlightAction extends HopeDeckAction {
  manifestId = `${UUID}.spotlight`;
  title = 'Spotlight';

  face(s, state) {
    return spotlightKey({ mode: s.mode ?? 'selected', combat: state.combat });
  }
  tap(s, state) {
    if (!state?.combat?.active) return false;
    const mode = s.mode ?? 'selected';
    if (mode === 'nextRequest') {
      if (!state.combat.requests?.length) return false;
      return foundry.send('spotlight.nextRequest');
    }
    if (mode === 'clear') return foundry.send('spotlight.clear');
    if (!state.selected) return false;
    return foundry.send('spotlight.selected');
  }
  hold(_s, state) {
    if (!state?.combat?.active) return false;
    return foundry.send('spotlight.clear');
  }
}

/* ------------------------------------------------------------------ */
/* HP / Stress / Hope on the selected token(s)                         */
/*   tap marks one, hold clears one. With several tokens selected,     */
/*   every one of them takes it (handy for minions).                   */
/* ------------------------------------------------------------------ */
export class ResourceAction extends HopeDeckAction {
  manifestId = `${UUID}.resource`;
  title = 'HP';

  face(s, state) {
    return resourceKey({ resource: s.resource ?? 'hitPoints', selected: state.selected });
  }
  feedback(s, state) {
    const key = s.resource ?? 'hitPoints';
    const r = state.selected?.[key];
    const names = { hitPoints: 'HP', stress: 'Stress', hope: 'Hope' };
    if (!r) return { title: names[key], value: state.selected ? 'n/a' : 'no token', indicator: { value: 0 } };
    return barFeedback(`${names[key]} · ${state.selected.name}`, r.value, r.max);
  }
  #adjust(s, state, delta) {
    const key = s.resource ?? 'hitPoints';
    if (!state?.selected?.[key]) return false;
    return foundry.send('resource.adjust', { resource: key, delta });
  }
  tap(s, state) {
    return this.#adjust(s, state, num(s.step, 1));
  }
  hold(s, state) {
    return this.#adjust(s, state, -num(s.step, 1));
  }
  rotate(s, state, ticks) {
    return this.#adjust(s, state, ticks);
  }
}

/* ------------------------------------------------------------------ */
/* Macro — run any world macro by name. The escape hatch for anything  */
/* HopeDeck doesn't do yet (scene changes, sound cues, rolls).         */
/* ------------------------------------------------------------------ */
export class MacroAction extends HopeDeckAction {
  manifestId = `${UUID}.macro`;
  title = 'Macro';

  face(s) {
    return macroKey({ name: s.macroName, label: s.label });
  }
  tap(s) {
    if (!s.macroName) return false;
    return foundry.send('macro.run', { name: s.macroName });
  }
}
