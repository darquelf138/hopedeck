# HopeDeck

Run Daggerheart in Foundry VTT from an Elgato Stream Deck, built for the GM side of the screen.

Other Foundry Stream Deck tools know D&D and Pathfinder. HopeDeck knows the parts of Daggerheart you reach for mid-scene: the Fear pool, countdowns, the spotlight, and marking HP and Stress on whatever you just hit. It's built so Blades in the Dark and other Forged in the Dark games can plug in next.

## What's on the deck

| Key | Tap | Hold | Dial (Stream Deck+) |
|---|---|---|---|
| **Fear** | Gain 1 Fear (or spend, if you flip it) | The opposite | Turn to gain or spend |
| **Countdown** | Tick it down one | Reset to the start | Turn to move it |
| **Spotlight** | Spotlight the selected token, the next player who asked, or nobody (your turn) | Hand the spotlight back to you | |
| **HP / Stress / Hope** | Mark one on every selected token | Clear one | Turn to mark or clear |
| **Run Macro** | Run any world macro by name | | |

Every key shows live state. Fear shows the number and the pips, a countdown shows its ring, and HP shows the boxes on the selected token. When Foundry isn't connected, the keys dim and say so.

Select a whole pack of minions and tap HP once: they all mark. Run Macro covers everything else, like scene changes, sound cues and rolls you've already scripted.

## How it fits together

```
Stream Deck app ──► HopeDeck plugin (Node, on your computer)
                       │  WebSocket on ws://127.0.0.1:41780
                       ▼
            Your browser running Foundry ──► The Forge / your server
            (HopeDeck Foundry module)
```

Foundry runs in your browser, even on The Forge, so the module in that browser tab connects to the plugin on the same computer. Nothing is exposed to the internet, and The Forge needs no special setup.

**Browser:** use Chrome, Edge or Firefox. Safari blocks pages on https sites from reaching `127.0.0.1`. The first time it connects, Chrome may ask to let the site "access other apps and services on this device." Say yes.

## Setup

### 1. Stream Deck plugin

Needs Node 20+ (`brew install node`).

```bash
cd streamdeck-plugin
```

```bash
npm install
```

```bash
npm run build
```

```bash
npx streamdeck link com.hopedeck.foundry.sdPlugin
```

`link` puts the plugin into the Stream Deck app; restart Stream Deck if it doesn't show up. The **HopeDeck** category then appears in the actions list. To make a shareable `.streamDeckPlugin` file instead, run `npm run pack`.

### 2. Foundry module

The module is `foundry-module/`. Foundry needs it at a manifest URL:

- **The Forge:** install from the manifest URL `https://github.com/darquelf138/hopedeck/releases/latest/download/module.json`, using Foundry's *Add-on Modules → Install Module → Manifest URL* or the equivalent in The Forge's Bazaar.
- **Local Foundry for testing:** copy or symlink `foundry-module` into your Foundry `Data/modules/hopedeck`.

Then, in your world:

1. Enable **HopeDeck** under *Manage Modules*.
2. Go to *Game Settings → Configure Settings → HopeDeck* and turn on **Connect to Stream Deck**. It's a per-browser setting, so only the computer with the deck connects; players are unaffected.
3. Reload. You should see "HopeDeck: Stream Deck connected."

### Changing the port

Open any HopeDeck key's settings, expand **Connection**, and set the port. Then set the same number in Foundry's HopeDeck settings.

## Releasing

One command publishes both halves to GitHub: the Foundry module (`module.json` and `hopedeck.zip`) and the Stream Deck plugin (`.streamDeckPlugin`).

```bash
scripts/release.sh 0.1.1
```

It stamps the version into both manifests, builds, commits, tags, pushes, and creates the GitHub release. Foundry and The Forge always install from the latest release:

```
https://github.com/darquelf138/hopedeck/releases/latest/download/module.json
```

Once it's installed, Foundry offers the update whenever a new release goes out.

## Supported versions

- Foundry VTT **v14**
- Daggerheart system (Foundryborne) **2.x**, written against 2.13.4
- Stream Deck app **7.1+**, plugin SDK v3

## Adding another game (Blades in the Dark, etc.)

All the rules live in `foundry-module/scripts/adapters/`. An adapter is three things:

```js
export const blades = {
  watchHooks: ['updateActor', 'updateItem', ...], // when to push fresh state
  getState() { return { system: 'blades-in-the-dark', clocks: [...], selected: {...} }; },
  actions: { 'clock.adjust': async ({ id, delta }) => { ... }, ... }
};
```

Register it in `adapters/index.js` under the system's id. On the Stream Deck side, add a key in `streamdeck-plugin/src/actions/index.js`, a face in `src/render.js`, a settings page in `com.hopedeck.foundry.sdPlugin/ui/`, and an entry in `manifest.json`.

Shared ideas keep shared action names. A Blades clock and a Daggerheart countdown are both "a track you tick," and `resource.adjust` and `macro.run` already work for any system.

## Project layout

```
foundry-module/            Foundry module (runs in the GM's browser)
  scripts/main.js          settings, hooks, routes actions to the adapter
  scripts/bridge.js        WebSocket client with reconnect
  scripts/adapters/        one file per game system
streamdeck-plugin/
  src/server.js            local WebSocket server (127.0.0.1 only)
  src/render.js            SVG key faces
  src/actions/             Stream Deck keys (tap/hold/dial handling in base.js)
  com.hopedeck.foundry.sdPlugin/   manifest, settings pages, icons, built bin/
```
