const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const inspectorUrl = process.argv[2];
const recordOnly = process.argv.includes('--record');
const durationArgument = process.argv.find(argument => argument.startsWith('--seconds='));
const duration = durationArgument ? Number(durationArgument.split('=')[1]) : 60;
const keys = {
  DOWN: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  LEFT: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  RIGHT: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  OK: { key: 'Enter', code: 'Enter', keyCode: 13 },
  BACK: { key: 'GoBack', keyCode: 461 },
  PAUSE: { key: 'MediaPause', keyCode: 19 },
  PLAY: { key: 'MediaPlay', keyCode: 415 },
};

if (!inspectorUrl || !Number.isFinite(duration) || duration <= 0) {
  console.error('Usage: node tests/tv-remote.cjs http://localhost:PORT [--record] [--seconds=60]');
  process.exit(1);
}

const entries = [];
let socket;
let requestId = 0;
const pending = new Map();

function log(type, value) {
  const entry = { timestamp: new Date().toISOString(), type, value };
  entries.push(entry);
  console.log(JSON.stringify(entry));
}

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++requestId;
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(new Error('CDP timeout: ' + method));
    }, 10000);
    pending.set(id, { resolve, reject, timeout });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true });
  if (response.exceptionDetails) {
    throw new Error(response.exceptionDetails.exception
      ? response.exceptionDetails.exception.description
      : response.exceptionDetails.text);
  }
  return response.result.value;
}

function observePage() {
  function visible(element) {
    for (var ancestor = element; ancestor; ancestor = ancestor.parentElement) {
      var style = window.getComputedStyle(ancestor);
      if (style.display === 'none' || style.visibility === 'hidden' || ancestor.classList.contains('bmpui-hidden')) {
        return false;
      }
    }
    return element.getBoundingClientRect().width > 0;
  }
  var focus = document.querySelector('.bmpui-focus-visible');
  var panels = Array.prototype.filter.call(document.querySelectorAll('.bmpui-ui-settings-panel'), visible);
  return {
    userAgent: navigator.userAgent,
    playing: window.player && window.player.isPlaying(),
    focus: focus && { classes: focus.className, text: focus.textContent },
    panels: panels.map(function (panel) { return { classes: panel.className, text: panel.textContent }; }),
  };
}

async function snapshot(label) {
  const state = await evaluate('(' + observePage.toString() + ')()');
  log(label, state);
  return state;
}

async function press(name) {
  const key = keys[name];
  log('send-key', { name, ...key });
  for (const type of ['keyDown', 'keyUp']) {
    await send('Input.dispatchKeyEvent', {
      type,
      key: key.key,
      ...(key.code ? { code: key.code } : {}),
      windowsVirtualKeyCode: key.keyCode,
      nativeVirtualKeyCode: key.keyCode,
    });
  }
  await new Promise(resolve => setTimeout(resolve, 200));
  return snapshot('after-' + name);
}

function installEventRecorder() {
  if (window.__tvRemoteRecorderInstalled) {
    return;
  }
  window.__tvRemoteRecorderInstalled = true;
  var handlers = [];
  ['keydown', 'keyup'].forEach(function (type) {
    var handler = function (event) {
      var captured = {
        type: event.type,
        key: event.key,
        code: event.code,
        keyCode: event.keyCode,
        which: event.which,
        repeat: event.repeat,
        trusted: event.isTrusted,
        target: event.target && event.target.className,
      };
      setTimeout(function () {
        captured.defaultPrevented = event.defaultPrevented;
        if (typeof window.__tvRemoteTrace === 'function') {
          window.__tvRemoteTrace(JSON.stringify(captured));
        }
      }, 0);
    };
    handlers.push({ type: type, handler: handler });
    document.addEventListener(type, handler, true);
  });
  window.__tvRemoteRecorderCleanup = function () {
    handlers.forEach(function (entry) {
      document.removeEventListener(entry.type, entry.handler, true);
    });
    delete window.__tvRemoteRecorderInstalled;
    delete window.__tvRemoteRecorderCleanup;
  };
}

async function run() {
  let inspector;
  try {
    inspector = new URL(inspectorUrl);
    assert.ok(inspector.protocol === 'http:' || inspector.protocol === 'https:');
  } catch {
    throw new Error('Invalid inspector URL: ' + inspectorUrl
      + '. PORT is a placeholder, not a port number. Run npm run debug, keep it running, and pass the complete http:// URL printed after Application Debugging.');
  }
  const response = await fetch(new URL('/json/list', inspector), { signal: AbortSignal.timeout(10000) });
  assert.equal(response.ok, true, 'Inspector page list unavailable');
  const pages = await response.json();
  const page = pages.find(candidate => candidate.url.includes('com.bitmovin.demo.webapp/'));
  assert.ok(page, 'Bitmovin app not found in inspector');
  socket = new WebSocket(page.webSocketDebuggerUrl);
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.bindingCalled' && message.params.name === '__tvRemoteTrace') {
      log('received-key', JSON.parse(message.params.payload));
    }
    const request = pending.get(message.id);
    if (request) {
      pending.delete(message.id);
      clearTimeout(request.timeout);
      if (message.error) request.reject(new Error(JSON.stringify(message.error)));
      else request.resolve(message.result);
    }
  });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('WebSocket connection timeout')), 10000);
    socket.addEventListener('open', () => { clearTimeout(timeout); resolve(); }, { once: true });
    socket.addEventListener('error', () => { clearTimeout(timeout); reject(new Error('WebSocket connection failed')); }, { once: true });
  });
  await send('Runtime.enable');
  await send('Runtime.addBinding', { name: '__tvRemoteTrace' });
  await evaluate('(' + installEventRecorder.toString() + ')()');
  const initial = await snapshot('initial');

  if (recordOnly) {
    console.log('Use the physical remote now. No keys or clicks are sent in record mode.');
    const end = Date.now() + duration * 1000;
    while (Date.now() < end) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      await snapshot('physical-remote-state');
    }
    return;
  }

  if (initial.panels.length) {
    assert.equal((await press('BACK')).panels.length, 0, 'Back did not close the initially open settings panel');
  }
  let state = await press('PAUSE');
  for (let attempt = 0; attempt < 4 && !(state.focus && /bmpui-ui-(playbacktogglebutton|settingstogglebutton)\b/.test(state.focus.classes)); attempt++) {
    state = await press('DOWN');
  }
  for (let attempt = 0; attempt < 8 && !(state.focus && /bmpui-ui-playbacktogglebutton\b/.test(state.focus.classes)); attempt++) {
    state = await press('LEFT');
  }
  assert.ok(state.focus && /bmpui-ui-playbacktogglebutton\b/.test(state.focus.classes), 'Could not reach playback button using Down and Left');
  for (let attempt = 0; attempt < 8 && !(state.focus && /bmpui-ui-settingstogglebutton\b/.test(state.focus.classes)); attempt++) {
    state = await press('RIGHT');
  }
  assert.ok(state.focus && /bmpui-ui-settingstogglebutton\b/.test(state.focus.classes), 'Could not reach settings using Right');
  state = await press('OK');
  assert.ok(state.panels.length > 0, 'OK did not open settings');
  assert.equal(state.playing, false, 'OK on settings unexpectedly resumed playback');
  assert.ok(state.focus && /Video Quality/.test(state.focus.text), 'Expected initial focus on video quality');
  state = await press('OK');
  assert.ok(state.panels.length > 0, 'Quality subpage should remain open');
  assert.ok(state.focus && /bmpui-ui-settingspanelpagebackbutton\b/.test(state.focus.classes)
    && /Video Quality/.test(state.focus.text), 'OK did not enter the video quality subpage');
  state = await press('BACK');
  assert.equal(state.panels.length, 0, 'Back did not close settings');
  await press('PLAY');
  log('PASS', 'Opened settings and quality page and closed with Back using only remote keys');
}

run().catch(error => {
  log('FAIL', error.message);
  process.exitCode = 1;
}).finally(async () => {
  if (socket && socket.readyState === WebSocket.OPEN) {
    try {
      await evaluate("if (window.__tvRemoteRecorderCleanup) window.__tvRemoteRecorderCleanup(); window.__tvRemoteTrace = function () {}; ");
    } catch (error) {
      log('cleanup-error', error.message);
    }
  }
  for (const request of pending.values()) clearTimeout(request.timeout);
  if (socket) socket.close();
  const directory = path.join(__dirname, '..', 'artifacts');
  fs.mkdirSync(directory, { recursive: true });
  const filename = 'tv-remote-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
  const output = path.join(directory, filename);
  fs.writeFileSync(output, JSON.stringify({ mode: recordOnly ? 'physical-record' : 'cdp-keys', entries }, null, 2));
  console.log('Trace: ' + output);
  setTimeout(() => process.exit(process.exitCode || 0), 250);
});
