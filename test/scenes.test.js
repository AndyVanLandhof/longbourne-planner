import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import { rooms, scenes } from '../photo/scenes.js';

const photo = name => new URL('../photo/' + name, import.meta.url);

test('each gallery and room plan target has one corresponding illustration', async () => {
  for (const [filename, attribute, entries] of [
    ['room-plan.svg', 'data-room', rooms],
    ['view.html', 'data-scene', scenes],
  ]) {
    const markup = await readFile(photo(filename), 'utf8');
    const targets = Array.from(markup.matchAll(new RegExp(attribute + '="([^"]+)"', 'g')), m => m[1]);
    assert.deepEqual(targets.sort(), Object.keys(entries).sort());
  }
});

test('all named views have distinct bookmark paths, captions, alt text and packaged files', async () => {
  const names = new Set();
  for (const [name, [title, alt]] of [...Object.entries(scenes), ...Object.entries(rooms)]) {
    assert.match(name, /^[a-z-]+$/);
    assert.ok(!names.has(name) && title && alt);
    names.add(name);
    const file = await stat(photo('assets/' + name + '.bin'));
    assert.ok(file.isFile() && file.size > 28, name);
  }
});
