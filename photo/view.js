import layout from './view.html';
import css from './view.css';
import { verifier } from './verifier.js';

const scenes = {
  garden: ['The house and barn', 'Spring aerial illustration of the barn, loggia and existing house'],
  lawn: ['From the west lawn', 'Garden elevation with the loggia meeting the conservatory'],
  doorway: ['Brick, flint and steel', 'Arched glazed door with red brick reveals and coursed flint'],
};

const encode = text => new TextEncoder().encode(text);
const digest = bytes => crypto.subtle.digest('SHA-256', bytes);
async function keyFromFile(file) {
  const data = new Blob([encode('Longbourne photo v1\0'), file]);
  const bytes = new Uint8Array(await digest(await data.arrayBuffer()));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function importKey(value) {
  const bytes = Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
  const check = Array.from(new Uint8Array(await digest(bytes)), b => b.toString(16).padStart(2, '0')).join('');
  if (check !== verifier) return null;
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['decrypt']);
}

async function readAsset(key, name) {
  const response = await fetch('/photo/assets/' + name + '.bin');
  if (!response.ok) throw Error('Asset unavailable');
  const bytes = new Uint8Array(await response.arrayBuffer());
  return crypto.subtle.decrypt({
    name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: encode(name),
  }, key, bytes.subarray(12));
}

export function mount(host, api, activation) {
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<style>' + css + '</style>' + layout;
  const $ = id => root.getElementById(id);
  const image = $('scene'), frame = $('frame'), model = $('model');
  const photos = new Map();
  let key, viewer, mode = 'model', scene = 'garden', opening, loading3D, jump;

  function show(id) {
    if (id !== 'model') viewer?.stop();
    for (const name of ['gallery', 'model', 'notice']) $(name).hidden = name !== id;
    $('finish').hidden = id !== 'model';
    $('still').setAttribute('aria-pressed', String(mode === 'gallery'));
    $('explore').setAttribute('aria-pressed', String(mode === 'model'));
  }
  function notice(title, advice = '', action = '') {
    $('status').textContent = title;
    $('advice').textContent = advice;
    $('retry').hidden = action !== 'retry';
    $('choose').hidden = action !== 'choose';
    show('notice');
  }

  async function unlock() {
    const saved = (await api('/api/photo')).key;
    const value = saved || activation;
    key = value && await importKey(value);
    if (!key) {
      notice(value ? 'This file does not match the model' : 'Unlock the Longbourne views',
        'Choose the original Longbourne 2025-08-01.bimx once for the shared planner. The file stays on this device. Only its access key is saved.', 'choose');
      return;
    }
    if (!saved) {
      try {
        await api('/api/photo', { method: 'PUT', body: JSON.stringify({ key: value }) });
      } catch (e) {
        if (e.auth) { key = null; throw e; }
        $('warning').textContent = 'Open for this session. The access key could not be saved for other devices.';
        $('warning').hidden = false;
      }
    }
    activation = null;
  }

  async function loadModel() {
    const [{ createModel }, packed] = await Promise.all([import('./model.js'), readAsset(key, 'model')]);
    const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
    const bytes = await new Response(stream).arrayBuffer();
    return createModel(model, bytes);
  }
  async function display() {
    if (!key) return;
    const name = scene;
    if (mode === 'model') {
      if (!viewer) {
        notice('Opening the 3D view…', 'Loading the architect’s model, garden and finishes.');
        loading3D ??= loadModel();
        try {
          viewer = await loading3D;
          if (finishSelect.value === 'wood') viewer.setWoodBuilt(true);
        } catch (error) {
          console.error('Cannot open the 3D model', error);
          loading3D = null;
          if (mode === 'model') notice('The model could not open', 'Check your connection and use a current browser with WebGL 2 enabled. The spring illustrations are still available.', 'retry');
          return;
        }
      }
      if (mode === 'model') {
        show('model');
        if (jump) { viewer.setView(jump); jump = null; }
        viewer.resize();
        $('canvas').focus({ preventScroll: true });
      }
      return;
    }
    if (!photos.has(name)) {
      notice('Opening ' + scenes[name][0].toLowerCase() + '…');
      try {
        const data = await readAsset(key, name);
        const url = URL.createObjectURL(new Blob([data], { type: 'image/webp' }));
        const preload = new Image();
        preload.src = url;
        await preload.decode();
        photos.set(name, url);
      } catch {
        if (mode === 'gallery' && scene === name) notice('The illustration could not open', 'Check your connection and try again.', 'retry');
        return;
      }
    }
    if (mode !== 'gallery' || scene !== name) return;
    [$('caption').textContent, image.alt] = scenes[name];
    image.src = photos.get(name);
    for (const b of root.querySelectorAll('[data-scene]')) b.setAttribute('aria-pressed', String(b.dataset.scene === name));
    show('gallery');
    zoom(1);
  }

  async function open() {
    if (key) return display();
    if (opening) return;
    notice('Opening the Longbourne views…');
    try {
      opening = unlock();
      await opening;
      if (key) await display();
    } catch {
      notice('Could not open the views', 'Check your connection and sign in again if asked.', 'retry');
    } finally { opening = null; }
  }

  // The finish is local to the live model. Keep it through camera changes
  // and visits to the fixed spring illustrations, without editing a design.
  const finishButtons = root.querySelectorAll('[data-finish]');
  const finishSelect = $('compact-finish');
  function changeFinish(value) {
    viewer.setWoodBuilt(value === 'wood');
    finishSelect.value = value;
    for (const b of finishButtons) b.setAttribute('aria-pressed', String(b.dataset.finish === value));
    $('canvas').focus({ preventScroll: true });
  }
  for (const b of finishButtons) b.onclick = () => changeFinish(b.dataset.finish);
  finishSelect.onchange = () => changeFinish(finishSelect.value);

  $('choose').onclick = () => $('source').click();
  $('source').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    notice('Checking the BIMx file…');
    try {
      if (file.size > 64 * 1024 * 1024) throw Error();
      activation = await keyFromFile(file);
      await open();
    } catch {
      notice('Could not read the file', 'Choose the original BIMx export dated 1 August 2025.', 'choose');
    }
  };
  $('retry').onclick = open;
  $('explore').onclick = () => { mode = 'model'; open(); };
  $('still').onclick = () => { mode = 'gallery'; jump = null; open(); };
  $('jump').onclick = () => {
    jump = { garden: 'aerial', lawn: 'lawn', doorway: 'doors' }[scene];
    mode = 'model';
    open();
  };
  model.addEventListener('modelerror', () => {
    viewer?.dispose();
    viewer = loading3D = null;
    // Retry with a fresh canvas after loss of the WebGL context.
    $('canvas').replaceWith($('canvas').cloneNode());
    if (mode === 'model') notice('The graphics connection was lost', 'Reopen the model or switch to Spring views.', 'retry');
  });

  const expand = $('expand');
  expand.hidden = !document.fullscreenEnabled;
  expand.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await host.requestFullscreen();
    } catch { expand.hidden = true; }
  };
  host.addEventListener('fullscreenchange', () => {
    expand.title = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
    expand.setAttribute('aria-label', expand.title);
  });

  // Constrain panning to the visible picture, including any letterboxing.
  let scale = 1, x = 0, y = 0, drag;
  function zoom(amount) {
    scale = Math.max(1, Math.min(5, amount));
    const w = frame.clientWidth, h = frame.clientHeight;
    const fit = Math.min(w / image.naturalWidth, h / image.naturalHeight) || 0;
    const bound = (position, limit) => Math.sign(position) * Math.min(Math.abs(position), Math.max(0, limit / 2));
    x = bound(x, image.naturalWidth * fit * scale - w);
    y = bound(y, image.naturalHeight * fit * scale - h);
    image.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
    frame.classList.toggle('enlarged', scale > 1);
    $('smaller').disabled = scale === 1;
    $('larger').disabled = scale === 5;
  }
  for (const b of root.querySelectorAll('[data-scene]')) b.onclick = () => { scene = b.dataset.scene; display(); };
  $('fit').onclick = () => zoom(1);
  $('larger').onclick = () => zoom(scale * 1.4);
  $('smaller').onclick = () => zoom(scale / 1.4);
  image.onclick = () => { if (scale === 1) zoom(2); };
  image.onpointerdown = e => {
    if (scale === 1) return;
    image.setPointerCapture(e.pointerId);
    drag = { x: e.clientX - x, y: e.clientY - y };
  };
  image.onpointermove = e => {
    if (!drag) return;
    x = e.clientX - drag.x;
    y = e.clientY - drag.y;
    zoom(scale);
  };
  image.onlostpointercapture = () => { drag = null; };
  frame.addEventListener('wheel', e => {
    e.preventDefault();
    zoom(scale * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .002)));
  }, { passive: false });
  frame.onkeydown = e => {
    if (e.key === '+' || e.key === '=') zoom(scale * 1.4);
    if (e.key === '-') zoom(scale / 1.4);
    if (e.key === 'Escape' || e.key === 'Home') zoom(1);
  };
  new ResizeObserver(() => { if (frame.clientWidth && image.naturalWidth) zoom(scale); }).observe(frame);
  return { open };
}
