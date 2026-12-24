import layout from './view.html';
import css from './view.css';
import roomPlan from './room-plan.svg';
import { verifier } from './verifier.js';
import { rooms, scenes } from './scenes.js';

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
  const photos = new Map(), illustrations = new Map();
  // The model and gallery share the same decoded asset source in this mount.
  function illustration(name) {
    if (!illustrations.has(name)) {
      illustrations.set(name, readAsset(key, name)
        .then(data => new Blob([data], { type: 'image/webp' }))
        .catch(error => { illustrations.delete(name); throw error; }));
    }
    return illustrations.get(name);
  }
  const roomNames = Object.keys(rooms);
  const picker = $('room-picker'), dialog = $('room-dialog');
  let key, viewer, mode = 'model', scene = 'garden', room = roomNames[0], opening, loading3D, jump;
  // Bookmarks open a single protected illustration without loading the GLB.
  const initial = location.hash.match(/^#photo\/([a-z-]+)$/)?.[1];
  // The lawn comparison uses the same camera and shares the live model.
  // Keep the lighter original setting on touch and low-memory devices.
  if (['standard', 'high', 'ultra'].includes(initial)) {
    $('quality').value = initial;
    scene = jump = 'lawn';
  } else if (!matchMedia('(pointer: coarse)').matches && !(navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4)) {
    $('quality').value = 'high';
  }
  if (['district', 'hanger', 'country', 'setting', 'slope', 'lythe', 'footpath', 'drive', 'poodle', 'aphrodite', 'northwindow', 'barnpool', 'poolarch', 'poolwest', 'pool', 'poolside'].includes(initial)) jump = initial;
  if (initial === 'photoreal') {
    $('quality').value = 'photoreal';
    room = jump = 'sitting';
  }
  const studio = initial?.match(/^studio(?:-(sitting|study|lawn|poolwest|pool|poolarch|barnpool|garden))?$/);
  if (studio) {
    $('quality').value = 'studio';
    jump = studio[1] || 'sitting';
    if (Object.hasOwn(rooms, jump)) room = jump;
  }
  const walk = initial?.match(/^walk-([a-z]+)$/)?.[1];
  if (Object.hasOwn(rooms, walk)) room = jump = walk;
  if (Object.hasOwn(rooms, initial)) { mode = 'interiors'; room = initial; }
  if (Object.hasOwn(scenes, initial)) { mode = 'gallery'; scene = initial; }

  function show(id) {
    if (!host.hidden && id !== 'notice') {
      history.replaceState(null, '', id === 'model' ? '#photo' : '#photo/' + (mode === 'interiors' ? room : scene));
    }
    if (id !== 'model') viewer?.stop();
    for (const name of ['gallery', 'model', 'notice']) $(name).hidden = name !== id;
    $('finish').hidden = id !== 'model';
    $('still').setAttribute('aria-pressed', String(mode === 'gallery'));
    $('interiors').setAttribute('aria-pressed', String(mode === 'interiors'));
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
    // Reuse the protected illustrations for small material samples. A
    // missing illustration must never prevent the 3D shell from opening.
    const artwork = {};
    async function sample(name) {
      try {
        const blob = await illustration(name);
        artwork[name] = await createImageBitmap(blob, {imageOrientation: name === 'golf' ? 'flipY' : 'none'});
      } catch { /* Procedural fallback */ }
    }
    const [{ createModel }, packed] = await Promise.all([import('./model.js'), readAsset(key, 'model'),
      ...['golf','doorway','garden','study','sitting','spa'].map(sample)]);
    try {
      const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
      return await createModel(model, await new Response(stream).arrayBuffer(), artwork.golf, artwork);
    } finally {
      for (const [name,bitmap] of Object.entries(artwork)) if (name !== 'golf') bitmap.close()
    }
  }
  async function display() {
    if (!key) return;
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
    const inside = mode === 'interiors';
    const name = inside ? room : scene;
    const [title, alt] = inside ? rooms[name] : scenes[name];
    const current = () => inside ? mode === 'interiors' && room === name : mode === 'gallery' && scene === name;
    if (!photos.has(name)) {
      notice('Opening ' + title.toLowerCase() + '…');
      let url;
      try {
        url = URL.createObjectURL(await illustration(name));
        const preload = new Image();
        preload.src = url;
        await preload.decode();
        if (photos.has(name)) URL.revokeObjectURL(url);
        else photos.set(name, url);
      } catch {
        illustrations.delete(name);
        if (url) URL.revokeObjectURL(url);
        if (current()) notice('The illustration could not open', 'Check your connection and try again.', 'retry');
        return;
      }
    }
    if (!current()) return;
    $('caption').textContent = title;
    $('credit').textContent = inside ? 'Option A · AI illustration' : 'AI illustration · Proposed finishes and planting';
    $('jump').textContent = inside ? 'Walk here →' : 'Explore this view in 3D →';
    $('spring-nav').hidden = inside;
    $('open-plan').hidden = $('room-nav').hidden = !inside;
    picker.value = room;
    image.alt = alt;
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
  $('interiors').onclick = () => { mode = 'interiors'; jump = null; open(); };
  $('jump').onclick = () => {
    jump = mode === 'interiors' ? room : { garden: 'aerial', lawn: 'lawn', doorway: 'doors' }[scene];
    mode = 'model';
    open();
  };

  // The room list and plan navigate the same stills. Remember the last
  // room independently of the selected exterior and live camera.
  for (const [i, id] of roomNames.entries()) {
    picker.add(new Option(`${i + 1} / ${roomNames.length} · ${rooms[id][0]}`, id));
  }
  async function chooseRoom(id) {
    const focus = root.activeElement;
    room = id;
    await display();
    // A new image briefly hides the gallery while it decodes. Return focus
    // for consecutive keyboard actions unless the user has moved elsewhere.
    if (!root.activeElement && mode === 'interiors' && room === id && !host.hidden) {
      focus?.focus({ preventScroll: true });
    }
  }
  function stepRoom(direction) {
    chooseRoom(roomNames[(roomNames.indexOf(room) + direction + roomNames.length) % roomNames.length]);
  }
  picker.onchange = () => chooseRoom(picker.value);
  $('back-room').onclick = () => stepRoom(-1);
  $('next-room').onclick = () => stepRoom(1);
  $('plan-map').innerHTML = roomPlan;
  const areas = dialog.querySelectorAll('[data-room]');
  $('open-plan').onclick = () => {
    for (const area of areas) area.setAttribute('aria-pressed', String(area.dataset.room === room));
    dialog.showModal();
  };
  $('close-plan').onclick = () => dialog.close();
  for (const area of areas) {
    area.onclick = () => {
      dialog.close();
      chooseRoom(area.dataset.room);
    };
    area.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        area.onclick();
      }
    };
  }
  model.addEventListener('modelerror', () => {
    viewer?.dispose();
    viewer = loading3D = null;
    // Reopen with the smallest memory footprint after a context loss.
    $('quality').value = 'standard';
    $('canvas').replaceWith($('canvas').cloneNode());
    if (mode === 'model') notice('The graphics connection was lost', 'Reopen in Standard quality or switch to Spring views.', 'retry');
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
    if (mode === 'interiors' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      stepRoom(e.key === 'ArrowRight' ? 1 : -1);
    }
    if (e.key === '+' || e.key === '=') zoom(scale * 1.4);
    if (e.key === '-') zoom(scale / 1.4);
    if (e.key === 'Escape' || e.key === 'Home') zoom(1);
  };
  new ResizeObserver(() => { if (frame.clientWidth && image.naturalWidth) zoom(scale); }).observe(frame);
  return { open };
}
