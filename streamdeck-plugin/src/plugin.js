import streamDeck from '@elgato/streamdeck';
import { foundry, DEFAULT_PORT } from './server.js';
import { FearAction, CountdownAction, SpotlightAction, ResourceAction, MacroAction } from './actions/index.js';

streamDeck.logger.setLevel('info');

streamDeck.actions.registerAction(new FearAction());
streamDeck.actions.registerAction(new CountdownAction());
streamDeck.actions.registerAction(new SpotlightAction());
streamDeck.actions.registerAction(new ResourceAction());
streamDeck.actions.registerAction(new MacroAction());

const portFrom = (settings) => {
  const p = Number(settings?.port);
  return Number.isInteger(p) && p > 1024 && p < 65536 ? p : DEFAULT_PORT;
};

// The port is a global setting, editable from any HopeDeck key's settings panel.
streamDeck.settings.onDidReceiveGlobalSettings((ev) => foundry.start(portFrom(ev.settings)));

await streamDeck.connect();
foundry.start(portFrom(await streamDeck.settings.getGlobalSettings()));
