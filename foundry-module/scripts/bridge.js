/**
 * WebSocket client that connects this browser tab to the HopeDeck Stream Deck plugin.
 *
 * The Stream Deck plugin runs the server on 127.0.0.1, so this works the same whether
 * Foundry is self-hosted or on The Forge: the connection never leaves your computer.
 */
export class Bridge {
  #socket = null;
  #retryMs = 1000;
  #retryTimer = null;

  constructor({ port, hello, onOpen, onMessage }) {
    this.url = `ws://127.0.0.1:${port}`;
    this.hello = hello;
    this.onOpen = onOpen;
    this.onMessage = onMessage;
  }

  get isOpen() {
    return this.#socket?.readyState === WebSocket.OPEN;
  }

  connect() {
    clearTimeout(this.#retryTimer);
    let socket;
    try {
      socket = new WebSocket(this.url);
    } catch (err) {
      console.warn('HopeDeck | could not open socket', err);
      return this.#scheduleRetry();
    }
    this.#socket = socket;

    socket.addEventListener('open', () => {
      this.#retryMs = 1000;
      console.log(`HopeDeck | connected to Stream Deck at ${this.url}`);
      socket.send(JSON.stringify(this.hello()));
      this.onOpen?.();
    });

    socket.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      this.onMessage?.(msg);
    });

    socket.addEventListener('close', () => {
      if (this.#socket !== socket) return;
      this.#socket = null;
      this.#scheduleRetry();
    });
    // 'error' is always followed by 'close', which handles the retry.
  }

  send(msg) {
    if (this.isOpen) this.#socket.send(JSON.stringify(msg));
  }

  #scheduleRetry() {
    // Back off to 15s so a closed Stream Deck app doesn't spam the console.
    this.#retryTimer = setTimeout(() => this.connect(), this.#retryMs);
    this.#retryMs = Math.min(this.#retryMs * 2, 15000);
  }
}
