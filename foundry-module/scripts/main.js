import { Bridge } from './bridge.js';
import { getAdapter } from './adapters/index.js';

export const MODULE_ID = 'hopedeck';
export const PROTOCOL = 1;
const DEFAULT_PORT = 41780;

let bridge = null;
let adapter = null;
let pushTimer = null;

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, 'enabled', {
    name: 'HOPEDECK.Settings.Enabled.Name',
    hint: 'HOPEDECK.Settings.Enabled.Hint',
    scope: 'client',
    config: true,
    type: Boolean,
    default: false,
    requiresReload: true
  });
  game.settings.register(MODULE_ID, 'port', {
    name: 'HOPEDECK.Settings.Port.Name',
    hint: 'HOPEDECK.Settings.Port.Hint',
    scope: 'client',
    config: true,
    type: Number,
    default: DEFAULT_PORT,
    requiresReload: true
  });
});

Hooks.once('ready', () => {
  if (!game.settings.get(MODULE_ID, 'enabled')) return;

  adapter = getAdapter(game.system.id);
  if (!adapter) {
    ui.notifications.warn(game.i18n.localize('HOPEDECK.Notify.NoSystem'));
    return;
  }

  bridge = new Bridge({
    port: game.settings.get(MODULE_ID, 'port'),
    hello: () => ({
      type: 'hello',
      protocol: PROTOCOL,
      module: game.modules.get(MODULE_ID)?.version,
      system: game.system.id,
      systemVersion: game.system.version,
      user: game.user.name,
      isGM: game.user.isGM
    }),
    onOpen: () => {
      ui.notifications.info(game.i18n.localize('HOPEDECK.Notify.Connected'));
      pushState(true);
    },
    onMessage: handleMessage
  });
  bridge.connect();

  for (const hook of adapter.watchHooks) Hooks.on(hook, () => schedulePush());

  // Expose for macros and debugging: game.modules.get('hopedeck').api
  game.modules.get(MODULE_ID).api = { bridge, adapter, pushState: () => pushState(true) };
});

/** Coalesce bursts of document updates into one state push. */
function schedulePush() {
  if (pushTimer) return;
  pushTimer = setTimeout(() => {
    pushTimer = null;
    pushState();
  }, 50);
}

let lastSent = '';
function pushState(force = false) {
  if (!bridge?.isOpen) return;
  let state;
  try {
    state = adapter.getState();
  } catch (err) {
    console.error('HopeDeck | failed to read game state', err);
    return;
  }
  const json = JSON.stringify(state);
  if (!force && json === lastSent) return;
  lastSent = json;
  bridge.send({ type: 'state', state });
}

async function handleMessage(msg) {
  if (msg.type === 'requestState') return pushState(true);
  if (msg.type !== 'action') return;

  const handler = adapter.actions[msg.action];
  if (!handler) {
    console.warn(`HopeDeck | unknown action "${msg.action}"`);
    return;
  }
  try {
    await handler(msg.args ?? {});
  } catch (err) {
    console.error(`HopeDeck | action "${msg.action}" failed`, err);
    ui.notifications.error(`HopeDeck: ${err.message ?? err}`);
  }
  schedulePush();
}
