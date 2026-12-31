// The computer normally thinks in a Web Worker; if that fails it thinks on the page instead
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('cancelling also stops the fallback search after the worker fails', async () => {
  class BrokenWorker {
    postMessage() { setTimeout(() => this.onerror(), 0); }
    terminate() {}
  }
  const load = () => {
    const ctx = { window: {}, setTimeout, Worker: BrokenWorker, location: { protocol: 'https:' } };
    vm.createContext(ctx);
    vm.runInContext(['engine.js', 'game.js', 'ai.js']
      .map(f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')).join('\n') + '\nthis.GameState = GameState;', ctx);
    return ctx;
  };
  const wait = (ms) => new Promise(r => setTimeout(r, ms));

  const a = load();
  const turn = await new Promise(done => a.window.PharaohAI.thinkInBackground(new a.GameState(), 'easy', done));
  assert.ok(turn, 'the fallback still finds a move');

  const b = load();
  let moved = false;
  const cancel = b.window.PharaohAI.thinkInBackground(new b.GameState(), 'easy', () => { moved = true; });
  await wait(10);   // the worker has failed and the fallback is about to start
  cancel();
  await wait(700);
  assert.strictEqual(moved, false);
});
