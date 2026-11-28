import { daggerheart } from './daggerheart.js';

/**
 * One adapter per game system. An adapter is:
 *   {
 *     watchHooks: string[]          // Foundry hooks that should trigger a state push
 *     getState(): object            // plain JSON snapshot the Stream Deck draws from
 *     actions: { [name]: async (args) => void }
 *   }
 *
 * To add Blades in the Dark (system id "blades-in-the-dark"), write adapters/blades.js
 * with the same shape and register it here. Shared concepts (clocks, the selected
 * token, macros) use the same action names so keys carry across systems.
 */
const ADAPTERS = {
  daggerheart
};

export function getAdapter(systemId) {
  return ADAPTERS[systemId] ?? null;
}
