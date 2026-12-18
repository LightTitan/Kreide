import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
const script = readFileSync(new URL('../src-tauri/src/provider-focus.js', import.meta.url), 'utf8');
function page(host = 'chatgpt.com', html = '', before = () => {}) {
  const dom = new JSDOM(`<body>${html}</body>`, { url: `https://${host}/`, runScripts: 'outside-only' });
  before(dom.window);
  // jsdom has no layout engine. Mark fixture elements visible unless explicitly hidden.
  dom.window.Element.prototype.getClientRects = function () { return this.closest('[hidden]') ? [] : [{ width: 10, height: 10 }]; };
  dom.window.eval(script);
  // Simulate navigation lifecycle before tearing down jsdom's document.
  const close = dom.window.close.bind(dom.window);
  dom.window.close = () => { dom.window.dispatchEvent(new dom.window.Event('pagehide')); close(); };
  return dom.window;
}
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('collapses the authenticated Hide sidebar control after it mounts and permits manual reopening', async () => {
  const w = page('chatgpt.com', '<textarea id="prompt-textarea"></textarea><div hidden><button aria-label="Close sidebar"></button></div>');
  await tick();
  const toggle = w.document.createElement('button');
  toggle.setAttribute('aria-label', 'Hide sidebar');
  toggle.setAttribute('aria-expanded', 'true');
  let clicks = 0;
  toggle.addEventListener('click', () => {
    clicks++;
    const expanded = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!expanded));
    toggle.setAttribute('aria-label', expanded ? 'Show sidebar' : 'Hide sidebar');
  });
  w.document.body.append(toggle);
  await tick();
  assert.equal(toggle.getAttribute('aria-label'), 'Show sidebar');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(clicks, 1);
  toggle.dispatchEvent(new w.Event('pointerdown', { bubbles: true }));
  toggle.click();
  await tick();
  assert.equal(toggle.getAttribute('aria-label'), 'Hide sidebar');
  assert.equal(clicks, 2);
  w.close();
});
test('recognizes an initially collapsed authenticated Show sidebar control', async () => {
  const w = page('chatgpt.com', '<button aria-label="Show sidebar"></button>');
  await tick();
  const toggle = w.document.querySelector('button');
  let clicks = 0;
  toggle.addEventListener('click', () => { clicks++; });
  toggle.setAttribute('aria-label', 'Hide sidebar');
  await tick();
  assert.equal(clicks, 0);
  w.close();
});
test('honors manual keyboard operation of the authenticated toggle before it is ready', async () => {
  const w = page('chatgpt.com', '<button aria-label="Hide sidebar"></button>');
  const toggle = w.document.querySelector('button');
  let clicks = 0;
  toggle.addEventListener('click', () => { clicks++; });
  await tick();
  toggle.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  const previousClicks = clicks;
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.equal(clicks, previousClicks);
  w.close();
});

test('collapses ChatGPT sidebar on load without preventing manual reopening', async () => {
  const w = page('chatgpt.com', '<button aria-label="Close sidebar"></button>');
  const toggle = w.document.querySelector('button');
  let clicks = 0;
  toggle.addEventListener('click', () => {
    clicks++;
    toggle.setAttribute('aria-label', clicks % 2 ? 'Open sidebar' : 'Close sidebar');
  });
  await tick();
  assert.equal(clicks, 1);
  toggle.click();
  await tick();
  assert.equal(clicks, 2);
  assert.equal(toggle.getAttribute('aria-label'), 'Close sidebar');
  w.close();
});
test('collapses a ChatGPT sidebar mounted after the composer', async () => {
  const w = page('chatgpt.com', '<textarea id="prompt-textarea"></textarea>');
  await tick();
  const toggle = w.document.createElement('button');
  toggle.dataset.testid = 'close-sidebar-button';
  let clicks = 0;
  toggle.addEventListener('click', () => { clicks++; toggle.dataset.testid = 'open-sidebar-button'; });
  w.document.body.append(toggle);
  await tick();
  assert.equal(clicks, 1);
  w.document.body.append(w.document.createElement('div'));
  await tick();
  assert.equal(clicks, 1);
  w.close();
});
test('retries an early click until the sidebar actually collapses, then stops', async () => {
  const w = page('chatgpt.com', '<button aria-label="Close sidebar"></button>');
  const toggle = w.document.querySelector('button');
  let ready = false;
  let clicks = 0;
  toggle.addEventListener('click', () => {
    clicks++;
    if (ready) toggle.setAttribute('aria-label', 'Open sidebar');
  });
  await tick();
  assert.equal(toggle.getAttribute('aria-label'), 'Close sidebar');
  ready = true;
  const deadline = Date.now() + 1500;
  while (toggle.getAttribute('aria-label') !== 'Open sidebar' && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(toggle.getAttribute('aria-label'), 'Open sidebar');
  const completedClicks = clicks;
  // Manual reopening after success must not restart the watcher.
  toggle.setAttribute('aria-label', 'Close sidebar');
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.equal(clicks, completedClicks);
  w.close();
});
test('stops automation when the user operates the sidebar during startup', async () => {
  const w = page('chatgpt.com', '<button aria-label="Close sidebar"></button>');
  const toggle = w.document.querySelector('button');
  let clicks = 0;
  toggle.addEventListener('click', () => { clicks++; });
  await tick();
  toggle.dispatchEvent(new w.Event('pointerdown', { bubbles: true }));
  const previousClicks = clicks;
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.equal(clicks, previousClicks);
  w.close();
});
test('leaves an initially collapsed sidebar available to open', async () => {
  const w = page('chatgpt.com', '<button aria-label="Open sidebar"></button>');
  await tick();
  const toggle = w.document.querySelector('button');
  let clicks = 0;
  toggle.addEventListener('click', () => { clicks++; });
  toggle.setAttribute('aria-label', 'Close sidebar');
  await tick();
  assert.equal(clicks, 0);
  w.close();
});
test('does not collapse Claude sidebar or click hidden ChatGPT or Gemini controls', async () => {
  for (const [host, html] of [
    ['claude.ai', '<button aria-label="Close sidebar"></button>'],
    ['chatgpt.com', '<div hidden><button aria-label="Close sidebar"></button></div>'],
    ['gemini.google.com', '<div hidden><button aria-label="Close sidebar"></button></div>'],
  ]) {
    const w = page(host, html);
    let clicks = 0;
    w.document.querySelector('button').addEventListener('click', () => { clicks++; });
    await tick();
    assert.equal(clicks, 0);
    w.close();
  }
});
test('ignores unrelated DOM and style mutations while watching for the ChatGPT sidebar', async () => {
  const w = page('chatgpt.com', '<textarea id="prompt-textarea"></textarea><div hidden><button aria-label="Close sidebar"></button></div>');
  await tick();
  let layoutReads = 0;
  const orig = w.Element.prototype.getClientRects;
  w.Element.prototype.getClientRects = function () { layoutReads++; return orig.call(this); };
  const msg = w.document.createElement('div');
  w.document.body.append(msg);
  for (let i = 0; i < 20; i++) {
    const span = w.document.createElement('span');
    span.textContent = `token-${i}`;
    span.className = `c-${i}`;
    span.style.opacity = String(i / 20);
    msg.append(span);
  }
  await tick();
  assert.equal(layoutReads, 0);
  w.close();
});
test('stops watching the ChatGPT sidebar once the user starts typing', async () => {
  const w = page('chatgpt.com', '<textarea id="prompt-textarea"></textarea>');
  await tick();
  w.document.querySelector('#prompt-textarea').dispatchEvent(new w.Event('input', { bubbles: true }));
  const toggle = w.document.createElement('button');
  toggle.setAttribute('aria-label', 'Hide sidebar');
  let clicks = 0;
  toggle.addEventListener('click', () => { clicks++; });
  w.document.body.append(toggle);
  await tick();
  assert.equal(clicks, 0);
  w.close();
});

test('activates Gemini Temporary Chat on load, refocuses composer, and permits manual toggling', async () => {
  const w = page('gemini.google.com', '<chat-window></chat-window><rich-textarea><div class="ql-editor" contenteditable="true"></div></rich-textarea>');
  await tick();
  const host = w.document.createElement('temp-chat-button');
  const toggle = w.document.createElement('button');
  toggle.setAttribute('aria-label', 'Turn on temporary chat');
  const icon = w.document.createElement('mat-icon');
  icon.setAttribute('data-mat-icon-name', 'gemini_chat_temp');
  toggle.append(icon);
  host.append(toggle);
  const chatWindow = w.document.querySelector('chat-window');
  let clicks = 0;
  toggle.addEventListener('click', () => {
    clicks++;
    const active = toggle.getAttribute('aria-label') === 'Turn off temporary chat';
    toggle.setAttribute('aria-label', active ? 'Turn on temporary chat' : 'Turn off temporary chat');
    icon.setAttribute('data-mat-icon-name', active ? 'gemini_chat_temp' : 'close');
    chatWindow.classList.toggle('is-temporary-chat', !active);
  });
  w.document.body.append(host);
  await tick();
  assert.equal(toggle.getAttribute('aria-label'), 'Turn off temporary chat');
  assert.equal(clicks, 1);
  assert.equal(w.document.activeElement, w.document.querySelector('.ql-editor'));
  toggle.dispatchEvent(new w.Event('pointerdown', { bubbles: true }));
  toggle.click();
  await tick();
  assert.equal(toggle.getAttribute('aria-label'), 'Turn on temporary chat');
  assert.equal(clicks, 2);
  w.close();
});
test('activates Gemini Temporary Chat using language-independent icon and card indicators', async () => {
  const w = page(
    'gemini.google.com',
    '<chat-window></chat-window><rich-textarea><div class="ql-editor" contenteditable="true"></div></rich-textarea><div data-test-id="temp-chat-button-container"><temp-chat-button><button aria-label="Temporären Chat einschalten"><mat-icon data-mat-icon-name="gemini_chat_temp"></mat-icon></button></temp-chat-button></div>',
  );
  const toggle = w.document.querySelector('temp-chat-button button');
  const icon = toggle.querySelector('mat-icon');
  let clicks = 0;
  toggle.addEventListener('click', () => {
    clicks++;
    toggle.setAttribute('aria-label', 'Temporären Chat ausschalten');
    icon.setAttribute('data-mat-icon-name', 'close');
    const card = w.document.createElement('div');
    card.className = 'temporary-chat-card';
    w.document.body.append(card);
  });
  await tick();
  assert.equal(clicks, 1);
  assert.equal(icon.getAttribute('data-mat-icon-name'), 'close');
  assert.equal(w.document.activeElement, w.document.querySelector('.ql-editor'));
  w.close();
});
test('activates Gemini Temporary Chat, collapses an expanded sidebar, and permits manual reopening', async () => {
  const w = page('gemini.google.com', '<chat-window></chat-window><rich-textarea><div class="ql-editor" contenteditable="true"></div></rich-textarea>');
  await tick();
  const sidebar = w.document.createElement('div');
  const closeWrap = w.document.createElement('gem-icon-button');
  closeWrap.className = 'close-sidenav-button';
  const closeBtn = w.document.createElement('button');
  closeBtn.setAttribute('aria-label', 'Close sidebar');
  closeBtn.setAttribute('aria-expanded', 'true');
  closeWrap.append(closeBtn);
  const openBtn = w.document.createElement('button');
  openBtn.dataset.testId = 'side-nav-sparkle-button';
  openBtn.setAttribute('aria-label', 'Open sidebar');
  openBtn.setAttribute('aria-expanded', 'false');
  openBtn.hidden = true;
  const tempHost = w.document.createElement('temp-chat-button');
  const tempBtn = w.document.createElement('button');
  tempBtn.setAttribute('aria-label', 'Turn on temporary chat');
  const icon = w.document.createElement('mat-icon');
  icon.setAttribute('data-mat-icon-name', 'gemini_chat_temp');
  tempBtn.append(icon);
  tempHost.append(tempBtn);
  let tempClicks = 0;
  let closeClicks = 0;
  let openClicks = 0;
  tempBtn.addEventListener('click', () => {
    tempClicks++;
    tempBtn.setAttribute('aria-label', 'Turn off temporary chat');
    icon.setAttribute('data-mat-icon-name', 'close');
  });
  closeBtn.addEventListener('click', () => {
    closeClicks++;
    closeBtn.hidden = true;
    openBtn.hidden = false;
  });
  openBtn.addEventListener('click', () => {
    openClicks++;
    openBtn.hidden = true;
    closeBtn.hidden = false;
  });
  sidebar.append(closeWrap, openBtn, tempHost);
  w.document.body.append(sidebar);
  await tick();
  assert.equal(tempClicks, 1);
  assert.equal(closeClicks, 1);
  assert.equal(tempBtn.getAttribute('aria-label'), 'Turn off temporary chat');
  assert.equal(closeBtn.hidden, true);
  assert.equal(openBtn.hidden, false);
  assert.equal(w.document.activeElement, w.document.querySelector('.ql-editor'));
  // Manual reopening after startup must not be re-collapsed.
  openBtn.dispatchEvent(new w.Event('pointerdown', { bubbles: true }));
  openBtn.click();
  await tick();
  assert.equal(closeBtn.hidden, false);
  assert.equal(openClicks, 1);
  assert.equal(closeClicks, 1);
  w.close();
});
test('collapses an expanded signed-out Gemini sidebar and leaves a collapsed one closed', async () => {
  const expanded = page(
    'gemini.google.com',
    '<button aria-label="Close sidebar"></button><button data-test-id="side-nav-sparkle-button" aria-label="Open sidebar" hidden></button>',
  );
  const closeBtn = expanded.document.querySelector('[aria-label="Close sidebar"]');
  const openBtn = expanded.document.querySelector('[aria-label="Open sidebar"]');
  let closeClicks = 0;
  closeBtn.addEventListener('click', () => {
    closeClicks++;
    closeBtn.hidden = true;
    openBtn.hidden = false;
  });
  await tick();
  assert.equal(closeClicks, 1);
  assert.equal(openBtn.hidden, false);
  expanded.close();

  const collapsed = page(
    'gemini.google.com',
    '<button data-test-id="side-nav-sparkle-button" aria-label="Open sidebar"></button>',
  );
  let openClicks = 0;
  collapsed.document.querySelector('button').addEventListener('click', () => { openClicks++; });
  await tick();
  assert.equal(openClicks, 0);
  collapsed.close();
});
test('leaves ChatGPT and Gemini sidebars open when auto-hide is disabled', async () => {
  const chatgpt = page('chatgpt.com', '<button aria-label="Hide sidebar"></button>');
  chatgpt.__kreide.hideSidebar(false);
  let chatgptClicks = 0;
  chatgpt.document.querySelector('button').addEventListener('click', () => { chatgptClicks++; });
  await tick();
  assert.equal(chatgptClicks, 0);
  chatgpt.close();

  const gemini = page(
    'gemini.google.com',
    '<rich-textarea><div class="ql-editor" contenteditable="true"></div></rich-textarea><button aria-label="Close sidebar"></button><temp-chat-button><button aria-label="Turn on temporary chat"><mat-icon data-mat-icon-name="gemini_chat_temp"></mat-icon></button></temp-chat-button>',
  );
  gemini.__kreide.hideSidebar(false);
  let closeClicks = 0;
  let tempClicks = 0;
  const closeBtn = gemini.document.querySelector('[aria-label="Close sidebar"]');
  const tempBtn = gemini.document.querySelector('temp-chat-button button');
  closeBtn.addEventListener('click', () => { closeClicks++; });
  tempBtn.addEventListener('click', () => {
    tempClicks++;
    tempBtn.setAttribute('aria-label', 'Turn off temporary chat');
  });
  await tick();
  assert.equal(tempClicks, 1);
  assert.equal(tempBtn.getAttribute('aria-label'), 'Turn off temporary chat');
  assert.equal(closeClicks, 0);
  assert.equal(gemini.document.activeElement, gemini.document.querySelector('.ql-editor'));
  gemini.close();
});
test('remembers Gemini thinking level across reloads, including a switch back to Low', async () => {
  function mountModePicker(w, { initialThinking = 'Low', withThinking = true } = {}) {
    const btn = w.document.createElement('button');
    btn.dataset.testId = 'bard-mode-menu-button';
    btn.setAttribute('aria-expanded', 'false');
    const primary = w.document.createElement('span');
    primary.className = 'picker-primary-text';
    primary.textContent = 'Neon';
    btn.append(primary);
    function renderButton(level) {
      btn.querySelector('.picker-secondary-text')?.remove();
      if (level !== 'Low') {
        const sec = w.document.createElement('span');
        sec.className = 'picker-secondary-text';
        sec.textContent = level;
        btn.append(sec);
        btn.setAttribute('aria-label', `Open mode picker, currently Neon ${level}`);
      } else {
        btn.setAttribute('aria-label', 'Open mode picker, currently Neon');
      }
    }
    let current = initialThinking;
    renderButton(current);

    const menu = w.document.createElement('gem-menu');
    menu.dataset.testId = 'gem-mode-menu';
    menu.setAttribute('role', 'menu');
    menu.hidden = true;
    const modelItem = w.document.createElement('gem-menu-item');
    modelItem.setAttribute('role', 'menuitemradio');
    modelItem.dataset.modeId = 'e6fa609c3fa255c0';
    modelItem.dataset.testId = 'bard-mode-option-e6fa609c3fa255c0';
    modelItem.setAttribute('aria-checked', 'true');
    modelItem.textContent = '4 Neon';
    menu.append(modelItem);

    let expand = null;
    const levelItems = [];
    if (withThinking) {
      expand = w.document.createElement('gem-menu-item');
      expand.setAttribute('role', 'menuitem');
      expand.className = 'expandable';
      expand.setAttribute('aria-expanded', 'false');
      expand.textContent = 'Thinking level';
      const sub = w.document.createElement('div');
      sub.hidden = true;
      for (const [label, desc] of [['Low', 'Fast and efficient'], ['Medium', 'Balanced depth'], ['High', 'Extra thorough']]) {
        const item = w.document.createElement('gem-menu-item');
        item.setAttribute('role', 'menuitemradio');
        item.setAttribute('aria-checked', String(label === current));
        item.innerHTML = `<mat-icon>check</mat-icon><div><span>${label}</span><span>${desc}</span></div>`;
        item.addEventListener('click', () => {
          current = label;
          for (const opt of levelItems) opt.setAttribute('aria-checked', String(opt === item));
          renderButton(label);
          menu.hidden = true;
          btn.setAttribute('aria-expanded', 'false');
        });
        levelItems.push(item);
        sub.append(item);
      }
      expand.addEventListener('click', () => {
        const open = expand.getAttribute('aria-expanded') === 'true';
        expand.setAttribute('aria-expanded', String(!open));
        sub.hidden = open;
      });
      menu.append(expand, sub);
    }

    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      menu.hidden = open;
    });
    w.document.body.append(btn, menu);
    return { btn, menu, expand, levelItems, modelItem };
  }

  // 1. User selects High, then a model -> both persisted.
  const first = page('gemini.google.com', '<rich-textarea><div class="ql-editor" contenteditable="true"></div></rich-textarea>');
  const ui1 = mountModePicker(first);
  await tick();
  ui1.btn.click();
  ui1.expand.click();
  ui1.levelItems[2].click(); // High
  ui1.modelItem.click();
  const saved = first.localStorage.getItem('__kreide_gemini_mode');
  assert.deepEqual(JSON.parse(saved), { model: { id: 'e6fa609c3fa255c0', label: '4 Neon' }, thinking: { index: 2, label: 'High' } });
  first.close();

  // 2. Reload with saved High -> waits for sidebar collapse + temp chat, then restores High and cleans up style.
  const second = page(
    'gemini.google.com',
    '<chat-window class="is-temporary-chat"></chat-window><button data-test-id="side-nav-sparkle-button" aria-label="Open sidebar"></button><rich-textarea><div class="ql-editor" contenteditable="true"></div></rich-textarea>',
    w => { w.localStorage.setItem('__kreide_gemini_mode', saved); },
  );
  const ui2 = mountModePicker(second);
  await tick();
  assert.equal(ui2.btn.getAttribute('aria-label'), 'Open mode picker, currently Neon High');
  assert.equal(ui2.menu.hidden, true);
  assert.equal(second.document.head.querySelectorAll('style').length, 0);
  assert.equal(second.document.activeElement, second.document.querySelector('.ql-editor'));

  // 3. User switches back to Low -> Low is remembered.
  ui2.btn.dispatchEvent(new second.Event('pointerdown', { bubbles: true }));
  ui2.btn.click();
  ui2.expand.click();
  ui2.levelItems[0].click(); // Low
  assert.deepEqual(JSON.parse(second.localStorage.getItem('__kreide_gemini_mode')).thinking, { index: 0, label: 'Low' });
  second.close();

  // 4. Reload on a model without a Thinking level submenu -> closes menu cleanly after settle and cleans up style.
  const third = page(
    'gemini.google.com',
    '<chat-window class="is-temporary-chat"></chat-window><button data-test-id="side-nav-sparkle-button" aria-label="Open sidebar"></button><rich-textarea><div class="ql-editor" contenteditable="true"></div></rich-textarea>',
    w => { w.localStorage.setItem('__kreide_gemini_mode', saved); },
  );
  const ui3 = mountModePicker(third, { withThinking: false });
  const deadline3 = Date.now() + 1500;
  while ((!ui3.menu.hidden || third.document.head.querySelectorAll('style').length > 0) && Date.now() < deadline3) {
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(ui3.menu.hidden, true);
  assert.equal(third.document.head.querySelectorAll('style').length, 0);
  third.close();

  // 5. Async menu hydration & early dismissal -> retries instead of giving up until High sticks.
  const flaky = page(
    'gemini.google.com',
    '<chat-window class="is-temporary-chat"></chat-window><button data-test-id="side-nav-sparkle-button" aria-label="Open sidebar"></button><rich-textarea><div class="ql-editor" contenteditable="true"></div></rich-textarea>',
    w => { w.localStorage.setItem('__kreide_gemini_mode', saved); },
  );
  const btn = flaky.document.createElement('button');
  btn.dataset.testId = 'bard-mode-menu-button';
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-label', 'Open mode picker, currently Neon');
  const menu = flaky.document.createElement('gem-menu');
  menu.dataset.testId = 'gem-mode-menu';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  let openCount = 0;
  btn.addEventListener('click', () => {
    openCount++;
    btn.setAttribute('aria-expanded', 'true');
    menu.hidden = false;
    menu.innerHTML = '';
    if (openCount === 1) {
      // First open: empty menu gets dismissed externally before items hydrate.
      setTimeout(() => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); }, 30);
      return;
    }
    // Second open: items hydrate asynchronously after 40ms.
    setTimeout(() => {
      const expand = flaky.document.createElement('gem-menu-item');
      expand.setAttribute('role', 'menuitem');
      expand.className = 'expandable';
      expand.setAttribute('aria-expanded', 'false');
      expand.textContent = 'Thinking level';
      const sub = flaky.document.createElement('div');
      sub.hidden = true;
      for (const label of ['Low', 'Medium', 'High']) {
        const item = flaky.document.createElement('gem-menu-item');
        item.setAttribute('role', 'menuitemradio');
        item.setAttribute('aria-checked', String(label === 'Low'));
        item.textContent = label;
        item.addEventListener('click', () => {
          btn.setAttribute('aria-label', `Open mode picker, currently Neon ${label}`);
          menu.hidden = true;
          btn.setAttribute('aria-expanded', 'false');
        });
        sub.append(item);
      }
      expand.addEventListener('click', () => {
        expand.setAttribute('aria-expanded', 'true');
        sub.hidden = false;
      });
      menu.append(expand, sub);
    }, 40);
  });
  flaky.document.body.append(btn, menu);
  const deadlineFlaky = Date.now() + 2000;
  while (btn.getAttribute('aria-label') !== 'Open mode picker, currently Neon High' && Date.now() < deadlineFlaky) {
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(btn.getAttribute('aria-label'), 'Open mode picker, currently Neon High');
  assert.equal(openCount, 2);
  assert.equal(flaky.document.head.querySelectorAll('style').length, 0);
  flaky.close();

  // 6. When rememberMode is off -> neither restores saved level nor saves new clicks.
  const disabled = page(
    'gemini.google.com',
    '<chat-window class="is-temporary-chat"></chat-window><button data-test-id="side-nav-sparkle-button" aria-label="Open sidebar"></button><rich-textarea><div class="ql-editor" contenteditable="true"></div></rich-textarea>',
    w => { w.localStorage.setItem('__kreide_gemini_mode', saved); },
  );
  disabled.__kreide.rememberMode(false);
  const ui4 = mountModePicker(disabled);
  await tick();
  assert.equal(ui4.btn.getAttribute('aria-label'), 'Open mode picker, currently Neon');
  disabled.localStorage.removeItem('__kreide_gemini_mode');
  ui4.btn.click();
  ui4.expand.click();
  ui4.levelItems[2].click();
  assert.equal(disabled.localStorage.getItem('__kreide_gemini_mode'), null);
  disabled.close();
});
// A Gemini mode picker shaped like the live one: model items carry data-mode-id
// and a .label/.sublabel pair; only "Deeper analysis" has a Thinking level.
function mountGeminiPicker(w, { model = 'auto', thinking = 'Low', overlay = false, disabledFor = 0 } = {}) {
  const models = [['auto', 'Auto', 'Adapts to your needs', false], ['neon', 'Deeper analysis', '4 Neon', true]];
  const state = { model, thinking, opens: 0 };
  const enabledAt = Date.now() + disabledFor;
  const el = (tag, attrs = {}) => { const e = w.document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  const item = (attrs, label, sublabel = '') => {
    const e = el('gem-menu-item', attrs);
    e.innerHTML = `<gem-menu-item-content><div class="leading-container"><gem-icon><mat-icon aria-hidden="true">check</mat-icon></gem-icon></div><div class="label-container"><span class="label"> ${label} </span><div class="sublabel">${sublabel}</div></div></gem-menu-item-content>`;
    return e;
  };
  const btn = el('button', { 'data-test-id': 'bard-mode-menu-button', 'aria-expanded': 'false' });
  const menu = el('gem-menu', { 'data-test-id': 'gem-mode-menu', role: 'menu' });
  const sub = el(overlay ? 'gem-menu' : 'div', overlay ? { role: 'menu' } : {});
  menu.hidden = sub.hidden = true;
  function render() {
    const [, label, , hasThinking] = models.find(m => m[0] === state.model);
    const level = hasThinking && state.thinking !== 'Low' ? ` ${state.thinking}` : '';
    btn.textContent = `${label}${level}`;
    btn.setAttribute('aria-label', `Open mode picker, currently ${label}${level}`);
  }
  function close() { menu.hidden = sub.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
  function build() {
    menu.replaceChildren();
    sub.replaceChildren();
    for (const [id, label, sublabel] of models) {
      const option = item({ role: 'menuitemradio', 'data-mode-id': id, 'data-test-id': `bard-mode-option-${id}`, 'aria-checked': String(id === state.model), 'aria-disabled': String(Date.now() < enabledAt) }, label, sublabel);
      if (Date.now() < enabledAt) setTimeout(() => option.setAttribute('aria-disabled', 'false'), enabledAt - Date.now());
      option.addEventListener('click', () => { if (option.getAttribute('aria-disabled') === 'true') return; state.model = id; render(); close(); });
      menu.append(option);
    }
    if (!models.find(m => m[0] === state.model)[3]) return;
    const expand = item({ role: 'menuitem', class: 'expandable', 'aria-expanded': 'false' }, 'Thinking level');
    expand.addEventListener('click', () => { expand.setAttribute('aria-expanded', 'true'); sub.hidden = false; });
    for (const level of ['Low', 'Medium', 'High']) {
      const option = item({ role: 'menuitemradio', 'aria-checked': String(level === state.thinking) }, level, 'Description');
      option.addEventListener('click', () => { state.thinking = level; render(); close(); });
      sub.append(option);
    }
    menu.append(expand);
    if (!overlay) menu.append(sub);
  }
  btn.addEventListener('click', () => {
    if (btn.getAttribute('aria-expanded') === 'true') { close(); return; }
    state.opens++;
    build();
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
  });
  render();
  w.document.body.append(btn, menu);
  if (overlay) w.document.body.append(sub);
  return { btn, menu, sub, state };
}
const geminiReady = '<chat-window class="is-temporary-chat"></chat-window><button data-test-id="side-nav-sparkle-button" aria-label="Open sidebar"></button><rich-textarea><div class="ql-editor" contenteditable="true"></div></rich-textarea>';
async function until(condition, ms = 2500) {
  const deadline = Date.now() + ms;
  while (!condition() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
}
const savedMode = mode => w => { w.localStorage.setItem('__kreide_gemini_mode', JSON.stringify(mode)); };

test('restores the Gemini model before its thinking level', async () => {
  const w = page('gemini.google.com', geminiReady, savedMode({ model: { id: 'neon', label: 'Deeper analysis' }, thinking: { index: 2, label: 'High' } }));
  const ui = mountGeminiPicker(w);
  await until(() => ui.btn.getAttribute('aria-label') === 'Open mode picker, currently Deeper analysis High' && ui.menu.hidden && !w.document.head.querySelector('style'));
  assert.equal(ui.btn.getAttribute('aria-label'), 'Open mode picker, currently Deeper analysis High');
  assert.equal(ui.menu.hidden, true);
  assert.equal(w.document.head.querySelectorAll('style').length, 0);
  assert.equal(w.document.activeElement, w.document.querySelector('.ql-editor'));
  w.close();
});
test('falls back to the model label when Gemini changes its mode ids', async () => {
  const w = page('gemini.google.com', geminiReady, savedMode({ model: { id: 'stale-id', label: 'Deeper analysis' }, thinking: null }));
  const ui = mountGeminiPicker(w);
  await until(() => ui.state.model === 'neon' && ui.menu.hidden);
  assert.equal(ui.state.model, 'neon');
  assert.equal(ui.menu.hidden, true);
  w.close();
});
test('waits for Gemini to enable its models before restoring one', async () => {
  const w = page('gemini.google.com', geminiReady, savedMode({ model: { id: 'neon', label: 'Deeper analysis' }, thinking: { index: 1, label: 'Medium' } }));
  const ui = mountGeminiPicker(w, { disabledFor: 400 });
  await until(() => ui.state.model === 'neon' && ui.state.thinking === 'Medium' && ui.menu.hidden);
  assert.deepEqual([ui.state.model, ui.state.thinking], ['neon', 'Medium']);
  assert.equal(ui.menu.hidden, true);
  w.close();
});
test('finds and records thinking levels in a submenu rendered in its own overlay', async () => {
  const first = page('gemini.google.com', geminiReady);
  const ui1 = mountGeminiPicker(first, { model: 'neon', overlay: true });
  await tick();
  ui1.btn.click();
  ui1.menu.querySelector('.expandable').click();
  ui1.sub.querySelectorAll('gem-menu-item')[2].click();
  assert.deepEqual(JSON.parse(first.localStorage.getItem('__kreide_gemini_mode')), { model: null, thinking: { index: 2, label: 'High' } });
  first.close();

  const second = page('gemini.google.com', geminiReady, savedMode({ model: { id: 'neon', label: 'Deeper analysis' }, thinking: { index: 2, label: 'High' } }));
  const ui2 = mountGeminiPicker(second, { overlay: true });
  await until(() => ui2.state.thinking === 'High' && ui2.menu.hidden);
  assert.deepEqual([ui2.state.model, ui2.state.thinking], ['neon', 'High']);
  assert.equal(ui2.sub.hidden, true);
  second.close();
});
test('reselects the Gemini model when the page resets it right after restoring', async () => {
  const w = page('gemini.google.com', geminiReady, savedMode({ model: { id: 'neon', label: 'Deeper analysis' }, thinking: null }));
  const ui = mountGeminiPicker(w);
  await until(() => ui.state.model === 'neon' && ui.menu.hidden);
  assert.equal(ui.state.model, 'neon');
  await new Promise(resolve => setTimeout(resolve, 100));
  ui.state.model = 'auto';
  ui.btn.setAttribute('aria-label', 'Open mode picker, currently Auto');
  ui.btn.textContent = 'Auto';
  await until(() => ui.state.model === 'neon' && ui.menu.hidden);
  assert.equal(ui.state.model, 'neon');
  assert.equal(ui.menu.hidden, true);
  w.close();
});
test('restores a thinking level saved by earlier builds', async () => {
  const w = page('gemini.google.com', geminiReady, win => { win.localStorage.setItem('__kreide_gemini_thinking', JSON.stringify({ index: 1, label: 'Medium' })); });
  const ui = mountGeminiPicker(w, { model: 'neon' });
  await until(() => ui.state.thinking === 'Medium' && ui.menu.hidden);
  assert.equal(ui.state.thinking, 'Medium');
  w.close();
});
test('leaves the Gemini mode alone once the user opens the picker', async () => {
  const w = page('gemini.google.com', '<rich-textarea><div class="ql-editor" contenteditable="true"></div></rich-textarea>', savedMode({ model: { id: 'neon', label: 'Deeper analysis' }, thinking: null }));
  const ui = mountGeminiPicker(w);
  await tick();
  // The sidebar and Temporary Chat haven't settled yet, so restoring waits.
  ui.btn.dispatchEvent(new w.Event('pointerdown', { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 900));
  assert.equal(ui.state.model, 'auto');
  assert.equal(ui.state.opens, 0);
  w.close();
});
test('does not click Gemini Temporary Chat when already active or after user input', async () => {
  const alreadyOn = page(
    'gemini.google.com',
    '<chat-window class="is-temporary-chat"></chat-window><temp-chat-button><button aria-label="Turn off temporary chat"><mat-icon data-mat-icon-name="close"></mat-icon></button></temp-chat-button>',
  );
  let activeClicks = 0;
  alreadyOn.document.querySelector('button').addEventListener('click', () => { activeClicks++; });
  await tick();
  assert.equal(activeClicks, 0);
  alreadyOn.close();

  const typed = page('gemini.google.com', '<rich-textarea><div class="ql-editor" contenteditable="true"></div></rich-textarea>');
  await tick();
  typed.document.querySelector('.ql-editor').dispatchEvent(new typed.Event('input', { bubbles: true }));
  const host = typed.document.createElement('temp-chat-button');
  const toggle = typed.document.createElement('button');
  toggle.setAttribute('aria-label', 'Turn on temporary chat');
  let typedClicks = 0;
  toggle.addEventListener('click', () => { typedClicks++; });
  host.append(toggle);
  typed.document.body.append(host);
  await tick();
  assert.equal(typedClicks, 0);
  typed.close();
});

test('focuses the composer on load', () => {
  const w = page('claude.ai', '<div contenteditable="true"></div>');
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  assert.equal(w.document.activeElement, w.document.querySelector('[contenteditable]'));
  w.close();
});
test('focuses a composer that mounts after load', async () => {
  const w = page('chatgpt.com', '');
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  const editor = w.document.createElement('textarea'); editor.id = 'prompt-textarea';
  w.document.body.append(editor);
  await tick();
  assert.equal(w.document.activeElement, editor);
  w.close();
});
test('prioritizes provider composers ahead of generic contenteditable elements', () => {
  const w = page('gemini.google.com', '<div id="other" contenteditable="true"></div><rich-textarea><div class="ql-editor" contenteditable="true"></div></rich-textarea>');
  assert.equal(w.__kreide.focus(), true);
  assert.equal(w.document.activeElement, w.document.querySelector('.ql-editor'));
  w.close();
});
test('ignores hidden composers', () => {
  const w = page('chatgpt.com', '<div hidden><textarea id="prompt-textarea"></textarea></div>');
  assert.equal(w.__kreide.focus(), false);
  w.close();
});
test('never blocks typing or sending', () => {
  const w = page('chatgpt.com', '<div id="prompt-textarea" contenteditable="true"></div><button aria-label="Send prompt"></button>');
  const editor = w.document.querySelector('#prompt-textarea');
  for (const type of ['beforeinput', 'paste', 'drop']) assert.equal(editor.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true })), true, type);
  assert.equal(editor.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })), true);
  assert.equal(w.document.querySelector('button').dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true })), true);
  w.close();
});
test('does not inject on authentication or other unrelated origins', () => {
  const w = page('accounts.google.com', '<input>');
  assert.equal(w.__kreide, undefined); w.close();
});
test('reports whether the user has typed anything', () => {
  const w = page('chatgpt.com', '<div id="prompt-textarea" contenteditable="true"></div>');
  assert.equal(w.__kreide.used(), false);
  w.document.querySelector('#prompt-textarea').dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(w.__kreide.used(), true);
  w.close();
  const pasted = page('claude.ai', '<div contenteditable="true"></div>');
  pasted.document.querySelector('div').dispatchEvent(new pasted.Event('paste', { bubbles: true }));
  assert.equal(pasted.__kreide.used(), true);
  pasted.close();
});
test('toggles the Incognito frame recolor on Claude only', () => {
  const w = page(
    'claude.ai',
    '<div data-app-frame="true" data-incognito=""></div><div data-testid="incognito-frame"><button data-leaves-incognito="true"></button></div>',
  );
  w.__kreide.recolorFrame(true);
  const style = [...w.document.head.querySelectorAll('style')].find(s => s.textContent.includes('data-app-frame'));
  assert.ok(style);
  assert.equal(style.media, 'all');
  const frame = w.document.querySelector('[data-app-frame][data-incognito]');
  const header = w.document.querySelector('[data-testid="incognito-frame"]');
  assert.ok(w.getComputedStyle(frame).boxShadow.includes('--cds-surface-0'));
  assert.equal(w.getComputedStyle(header).boxShadow, '');
  assert.equal(w.getComputedStyle(header).color, 'var(--cds-text-secondary)');
  w.__kreide.recolorFrame(false);
  assert.equal(style.media, 'not all');
  assert.equal(w.document.head.querySelectorAll('style').length, 1);
  w.close();
  for (const host of ['chatgpt.com', 'gemini.google.com']) {
    const other = page(host);
    other.__kreide.recolorFrame(true);
    assert.equal(other.document.querySelectorAll('style').length, 0);
    other.close();
  }
});

function clipboardPage(host) {
  const written = [];
  const w = page(host, '', w => {
    // jsdom has no async clipboard: record what reaches the original method.
    w.Clipboard = class { writeText(text) { written.push(text); return Promise.resolve(); } };
  });
  return { w, written, clipboard: new w.Clipboard() };
}
test('strips tracking parameters from links the page copies', async () => {
  for (const host of ['chatgpt.com', 'claude.ai', 'gemini.google.com']) {
    const { w, written, clipboard } = clipboardPage(host);
    await clipboard.writeText('https://www.google.com?utm_source=chatgpt.com');
    await clipboard.writeText('See [docs](https://a.test/p?id=1&utm_medium=x&fbclid=y#top).');
    await clipboard.writeText('<a href="https://a.test/?utm_source=claude.ai&amp;q=1">x</a> https://b.test/?q=%20&gclid=1, done');
    await clipboard.writeText('https://a.test/?q=1&b=2 untouched https://c.test/a(b)');
    assert.deepEqual(written, [
      'https://www.google.com',
      'See [docs](https://a.test/p?id=1#top).',
      '<a href="https://a.test/?q=1">x</a> https://b.test/?q=%20, done',
      'https://a.test/?q=1&b=2 untouched https://c.test/a(b)',
    ]);
    w.close();
  }
});
test('strips site-specific share tags only on their own sites', async () => {
  const { w, written, clipboard } = clipboardPage('claude.ai');
  await clipboard.writeText('https://youtu.be/abc?si=XyZ&t=42 https://open.spotify.com/track/1?si=a1 https://example.com/?si=keep');
  await clipboard.writeText('https://a.test/?FBCLID=1&ScCid=2&id=3 https://x.com/u/status/1?ref_src=twsrc https://a.test/?var=1');
  assert.deepEqual(written, [
    'https://youtu.be/abc?t=42 https://open.spotify.com/track/1 https://example.com/?si=keep',
    'https://a.test/?id=3 https://x.com/u/status/1 https://a.test/?var=1',
  ]);
  w.close();
});
test('leaves copied links alone when cleaning is off', async () => {
  const { w, written, clipboard } = clipboardPage('chatgpt.com');
  w.__kreide.cleanLinks(false);
  await clipboard.writeText('https://www.google.com?utm_source=chatgpt.com');
  assert.deepEqual(written, ['https://www.google.com?utm_source=chatgpt.com']);
  w.close();
});
test('cleans a link before the native Copy Link menu reads it', () => {
  for (const type of ['pointerdown', 'mousedown', 'contextmenu']) {
    const w = page('chatgpt.com', '<a href="https://www.google.com/?utm_source=chatgpt.com"><span>Google</span></a>');
    w.document.querySelector('span').dispatchEvent(new w.MouseEvent(type, { bubbles: true }));
    assert.equal(w.document.querySelector('a').href, 'https://www.google.com/', type);
    w.close();
  }
});
test('cleans links written by custom copy handlers even when clipboardData.getData is write-only', () => {
  const written = new Map();
  const w = page('chatgpt.com', '', w => {
    w.DataTransfer = class {
      setData(type, value) { written.set(type, value); }
      getData() { return ''; }
    };
  });
  const dt = new w.DataTransfer();
  w.document.addEventListener('copy', event => {
    event.preventDefault();
    event.clipboardData.setData('text/plain', 'https://a.test/p?utm_source=chatgpt.com&id=1');
    event.clipboardData.setData('text/html', '<a href="https://a.test/p?utm_source=chatgpt.com&amp;id=1">Docs</a>');
    event.clipboardData.setData('application/x-custom', 'https://a.test/?utm_source=keep');
  });
  const ev = new w.Event('copy', { bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'clipboardData', { value: dt });
  w.document.body.dispatchEvent(ev);
  assert.equal(written.get('text/plain'), 'https://a.test/p?id=1');
  assert.equal(written.get('text/html'), '<a href="https://a.test/p?id=1">Docs</a>');
  assert.equal(written.get('application/x-custom'), 'https://a.test/?utm_source=keep');
  w.close();
});
test('cleans the enclosing link href when copying text selected inside an anchor', () => {
  const written = new Map();
  const w = page('chatgpt.com', '<p><a href="https://a.test/docs?utm_source=chatgpt.com&id=2">Example docs</a></p>');
  const textNode = w.document.querySelector('a').firstChild;
  const range = w.document.createRange();
  range.setStart(textNode, 0);
  range.setEnd(textNode, 7);
  const sel = w.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
  const ev = new w.Event('copy', { bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'clipboardData', {
    value: { setData(type, value) { written.set(type, value); }, getData() { return ''; } },
  });
  w.document.querySelector('a').dispatchEvent(ev);
  assert.equal(ev.defaultPrevented, true);
  assert.equal(written.get('text/plain'), 'Example');
  assert.equal(written.get('text/html'), '<a href="https://a.test/docs?id=2">Example</a>');
  w.close();
});
