import { EventEmitter } from 'node:events';
import { WebSocketServer } from 'ws';
import streamDeck from '@elgato/streamdeck';

export const DEFAULT_PORT = 41780;
const PROTOCOL = 1;

/**
 * Local WebSocket server the Foundry module connects to.
 *
 * Bound to 127.0.0.1 only, so nothing outside this computer can reach it. Foundry runs in
 * your browser (including on The Forge), and the browser tab is the client.
 *
 * Events:  'state' (state)  — fresh game state from Foundry
 *          'status' (bool)  — Foundry connected / disconnected
 */
class FoundryServer extends EventEmitter {
  #wss = null;
  #port = null;
  /** The connection actions are sent to: the most recent one that said hello. */
  #controller = null;
  state = null;
  hello = null;

  get connected() {
    return this.#controller !== null;
  }

  start(port = DEFAULT_PORT) {
    if (this.#wss && this.#port === port) return;
    this.stop();
    this.#port = port;
    const wss = new WebSocketServer({ host: '127.0.0.1', port });
    this.#wss = wss;

    wss.on('listening', () => streamDeck.logger.info(`HopeDeck listening on ws://127.0.0.1:${port}`));
    wss.on('error', (err) => streamDeck.logger.error(`HopeDeck server error on port ${port}: ${err.message}`));

    wss.on('connection', (socket) => {
      socket.on('message', (raw) => {
        let msg;
        try {
          msg = JSON.parse(raw.toString());
        } catch {
          return;
        }
        if (msg.type === 'hello') {
          if (msg.protocol !== PROTOCOL) {
            streamDeck.logger.warn(`Foundry module speaks protocol ${msg.protocol}, plugin speaks ${PROTOCOL}`);
          }
          this.hello = msg;
          this.#controller = socket;
          streamDeck.logger.info(`Foundry connected: ${msg.user} (${msg.system} ${msg.systemVersion})`);
          this.emit('status', true);
        } else if (msg.type === 'state' && socket === this.#controller) {
          this.state = msg.state;
          this.emit('state', this.state);
        }
      });

      socket.on('close', () => {
        if (socket !== this.#controller) return;
        this.#controller = null;
        this.state = null;
        this.emit('status', false);
        this.emit('state', null);
      });
    });
  }

  stop() {
    this.#wss?.close();
    this.#wss = null;
    this.#controller = null;
  }

  /** Ask Foundry to do something. Returns false when no game is connected. */
  send(action, args = {}) {
    if (!this.#controller) return false;
    this.#controller.send(JSON.stringify({ type: 'action', action, args }));
    return true;
  }
}

export const foundry = new FoundryServer();
