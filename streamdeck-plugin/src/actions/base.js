import { SingletonAction } from '@elgato/streamdeck';
import { foundry } from '../server.js';
import { offlineKey } from '../render.js';

/** How long a key must be held to count as a hold instead of a tap. */
const HOLD_MS = 450;

/**
 * Shared behavior for every HopeDeck key:
 *  - redraws itself whenever Foundry sends new state
 *  - shows "not connected" when no game is attached
 *  - turns key presses into tap() or hold(), and dial turns into rotate()
 *
 * Subclasses set `manifestId` and `title`, and implement:
 *   face(settings, state)                -> SVG data URL for a key
 *   feedback?(settings, state)           -> Stream Deck+ dial feedback ($B1 layout)
 *   tap(settings, state) / hold(...)     -> send actions to Foundry
 *   rotate?(settings, state, ticks)
 */
export class HopeDeckAction extends SingletonAction {
  title = 'HopeDeck';
  #settings = new Map();
  #downAt = new Map();

  constructor() {
    super();
    foundry.on('state', () => this.redrawAll());
  }

  redrawAll() {
    for (const action of this.actions) this.#draw(action, this.#settings.get(action.id) ?? {});
  }

  async #draw(action, settings) {
    const state = foundry.state;
    if (action.isDial()) {
      if (!state) return action.setFeedback({ title: this.title, value: 'offline', indicator: { value: 0 } });
      if (this.feedback) return action.setFeedback(this.feedback(settings, state));
      return;
    }
    if (!action.isKey()) return;
    await action.setImage(state ? this.face(settings, state) : offlineKey(this.title));
  }

  onWillAppear(ev) {
    this.#settings.set(ev.action.id, ev.payload.settings ?? {});
    return this.#draw(ev.action, ev.payload.settings ?? {});
  }

  onWillDisappear(ev) {
    this.#settings.delete(ev.action.id);
  }

  onDidReceiveSettings(ev) {
    this.#settings.set(ev.action.id, ev.payload.settings ?? {});
    return this.#draw(ev.action, ev.payload.settings ?? {});
  }

  onKeyDown(ev) {
    this.#downAt.set(ev.action.id, Date.now());
  }

  async onKeyUp(ev) {
    const started = this.#downAt.get(ev.action.id) ?? Date.now();
    this.#downAt.delete(ev.action.id);
    const held = Date.now() - started >= HOLD_MS;
    await this.#run(ev.action, () => (held && this.hold ? this.hold(ev.payload.settings, foundry.state) : this.tap(ev.payload.settings, foundry.state)));
  }

  async onDialRotate(ev) {
    if (!this.rotate) return;
    await this.#run(ev.action, () => this.rotate(ev.payload.settings, foundry.state, ev.payload.ticks));
  }

  async onDialDown(ev) {
    await this.#run(ev.action, () => this.tap(ev.payload.settings, foundry.state));
  }

  async onTouchTap(ev) {
    await this.#run(ev.action, () => (ev.payload.hold && this.hold ? this.hold(ev.payload.settings, foundry.state) : this.tap(ev.payload.settings, foundry.state)));
  }

  /** Runs a press handler; a false return (nothing sent) flashes the key's warning triangle. */
  async #run(action, fn) {
    if (!foundry.connected) return action.showAlert();
    const sent = await fn();
    if (sent === false) await action.showAlert();
  }

  tap() {
    return false;
  }
}
