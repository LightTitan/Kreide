// Runs at document start in the provider's top-level page only. It puts the
// cursor in the message box, collapses ChatGPT's and Gemini's sidebars on load,
// activates Gemini's Temporary Chat on load, restores the Gemini model and
// thinking level the user last chose, and remembers whether the user has
// typed anything so Kreide can unload untouched pages when hidden. It also
// strips tracking parameters from copied links. Only the yes/no is reported; no
// IPC access, and nothing on the page is read or sent to Kreide.
(() => {
  if (window.top !== window || !['chatgpt.com', 'claude.ai', 'gemini.google.com'].includes(location.hostname)) return;
  const composerSelectors = [
    '#prompt-textarea, textarea[name="prompt-textarea"], rich-textarea [contenteditable="true"], .ql-editor[contenteditable="true"]',
    '[contenteditable="true"], textarea[placeholder*="Message"], textarea[placeholder*="Ask"], textarea[placeholder*="Reply"]',
  ];
  const composerSelector = composerSelectors.join(', ');
  const visible = el => !!el && !el.closest('[hidden], [aria-hidden="true"]') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  function focus() {
    let el;
    for (const selector of composerSelectors) {
      el = [...document.querySelectorAll(selector)].find(visible);
      if (el) break;
    }
    if (!el) return false;
    el.focus();
    if (el.isContentEditable) { const range = document.createRange(); range.selectNodeContents(el); range.collapse(false); const sel = getSelection(); sel?.removeAllRanges(); sel?.addRange(range); }
    return true;
  }
  let used = false;
  for (const type of ['input', 'paste', 'drop']) window.addEventListener(type, () => { used = true; }, { capture: true, passive: true });
  // Claude's Incognito mode paints its border with a 6.25rem box-shadow spread
  // in an inverted solid colour (--cds-solid-primary) on [data-app-frame][data-incognito],
  // and sits the [data-testid="incognito-frame"] header bar on top in inverted
  // text colour. (Older builds painted the shadow on [data-testid="incognito-frame"]
  // itself.) Kreide can repaint the border in the theme's chrome surface;
  // Settings toggles this through recolorFrame().
  const frameStyle = document.createElement('style');
  const frame = '[data-app-frame][data-incognito]';
  const header = `${frame} ~ [data-testid="incognito-frame"]`;
  const headerByButton = '[data-testid="incognito-frame"]:has([data-leaves-incognito])';
  const frameShadow = 'box-shadow: 0 0 0 1px color-mix(in srgb, var(--cds-text-primary) 8%, transparent), 0 0 0 6.25rem var(--cds-surface-0) !important;';
  const legacyFrame = ':root:not(:has([data-app-frame])) [data-testid="incognito-frame"]:not(:has([data-leaves-incognito]))';
  const legacyClose = '.animate-incognito-header-in ~ .draggable-none';
  frameStyle.textContent = `
    ${frame} { ${frameShadow} }
    ${legacyFrame} { ${frameShadow} }
    ${header}, .animate-incognito-header-in, ${legacyClose} { color: var(--cds-text-secondary) !important; }
    ${headerByButton} { color: var(--cds-text-secondary) !important; }
    ${header} button, ${legacyClose} * { color: inherit !important; }
    ${headerByButton} button { color: inherit !important; }
    ${header} button:hover { color: var(--cds-text-primary) !important; }
    ${headerByButton} button:hover { color: var(--cds-text-primary) !important; }
    ${legacyClose} button > span > span { background-color: transparent !important; }
    ${legacyClose} button:hover > span > span { background-color: color-mix(in srgb, currentColor 15%, transparent) !important; }`;
  function recolorFrame(on) {
    frameStyle.media = on ? 'all' : 'not all';
    if (location.hostname !== 'claude.ai' || frameStyle.isConnected) return;
    if (document.head) document.head.append(frameStyle);
    else document.addEventListener('DOMContentLoaded', () => document.head.append(frameStyle), { once: true });
  }
  // Providers tag the links they cite (ChatGPT adds ?utm_source=chatgpt.com).
  // Links can't be opened from Kreide, only copied, so strip tracking
  // parameters from everything the page or the user copies. Settings toggles
  // this through cleanLinks().
  // Every utm_* parameter, Firefox's Copy Clean Link global list (MPL2 and
  // LGPL StripOnShare.json, without the generic "var"), and the click IDs in
  // Brave's query-filter.json, both retrieved 2026-10-30. Matched without case.
  // https://searchfox.org/firefox-main/source/toolkit/components/antitracking/StripOnShareLists
  // https://github.com/brave/adblock-lists/blob/master/brave-lists/query-filter.json
  const tracking = new Set(`__hsfp __hssc __hstc __s _bhlid _branch_match_id _branch_referrer _bta_c _bta_tid _ga _gl
    _hsenc _hsmi _ke _kx _openstat adgroupid adid adtype at_campaign at_campaign_type at_creation at_emailtype at_link
    at_link_id at_link_origin at_link_type at_medium at_ptr_name at_recipient_id at_recipient_list at_send_date bbeml
    bg_aid_k bg_aid_v bg_campaign bg_kw bg_source bg_source_id bsft_clkid bsft_uid channable cq_cmp cq_con cq_med cq_net
    cq_plac cq_plt cq_src cq_term cto_pld dclid dm_i ef_id epik et_rid fb_action_ids fb_comment_id fbadid fbc_id fbclid
    gad_campaignid gad_source gadid gbraid gclid gclsrc gpromocode gqt guce_referrer guce_referrer_sig h_ad_id hsa_acc
    hsa_ad hsa_cam hsa_grp hsa_kw hsa_la hsa_mt hsa_net hsa_ol hsa_src hsa_tgt hsa_ver hsctatracking im_ref irclickid
    klar_adid klar_cpid klar_source li_fat_id matomo_campaign matomo_cid matomo_content matomo_group matomo_keyword
    matomo_medium matomo_placement matomo_source mc_cid mc_eid meta_placement meta_site_source mkwid ml_subscriber
    ml_subscriber_hash msclkid mtm_campaign mtm_cid mtm_content mtm_group mtm_keyword mtm_medium mtm_placement mtm_source
    nb_adtype nb_ap nb_expid_meta nb_fii nb_klid nb_kwd nb_li_ms nb_lp_ms nb_mi nb_mt nb_pc nb_pi nb_placement nb_ppi
    nb_ti nbt ndclid oft_c oft_ck oft_d oft_id oft_ids oft_k oft_lk oft_sk oly_anon_id oly_enc_id padid pcrid
    piwik_campaign piwik_keyword piwik_kwd pk_campaign pk_cid pk_content pk_keyword pk_kwd pk_medium pk_source pl_gc
    rb_clickid redirect_log_mongo_id redirect_mongo_id rtbhc rtid s_cid s_kwcid sb_referer_host sc_customer sc_eh sc_uid
    scadid sccid sfmc_activityid sfmc_id sms_click sms_source sms_uph srsltid ss_email_id syclid trk_contact trk_module
    trk_msg trk_sid ttadid ttclid tw_adid tw_campaign tw_content tw_kwdid tw_source tw_term twclid unicorn_click_id
    vero_conv vero_id vgo_ee wbraid wickedid wt_mc yclid ymclid ymid ysclid`.split(/\s+/));
  // Share and referral tags these sites add to their own links, from the same lists.
  const siteTracking = [
    [['youtube.com', 'youtu.be'], ['si', 'pp', 'feature']],
    [['spotify.com'], ['si']],
    [['instagram.com'], ['igsh', 'igshid', 'ig_rid', 'stkn']],
    [['twitter.com', 'x.com'], ['ref_src', 'ref_url', 'refsrc']],
    [['facebook.com'], ['mibextid', '__tn__']],
    [['linkedin.com'], ['rcm', 'trk', 'trackingid', 'refid']],
    [['reddit.com'], ['share_id', 'ref_source', 'ref_campaign', 'correlation_id']],
    [['tiktok.com'], ['share_app_id', 'share_author_id', 'sender_device', 'is_from_webapp']],
    [['nytimes.com'], ['smid']],
    [['wikipedia.org', 'wikimedia.org'], ['wprov']],
  ];
  let cleaning = true;
  function trackedOn(host) {
    const own = siteTracking.filter(([domains]) => domains.some(d => host === d || host.endsWith(`.${d}`)));
    return name => name.startsWith('utm_') || tracking.has(name) || own.some(([, params]) => params.includes(name));
  }
  function cleanUrl(url) {
    // Edit the query as text: URL() would also re-encode the rest of the link.
    const trail = url.match(/[.,;:!?)\]]*$/)[0];
    let link = url.slice(0, url.length - trail.length);
    const q = link.indexOf('?');
    if (q < 0) return url;
    let tracked;
    try { tracked = trackedOn(new URL(link.slice(0, q)).hostname); } catch { return url; }
    const hash = link.indexOf('#', q);
    const end = hash < 0 ? link.length : hash;
    // HTML-escaped links separate parameters with &amp;.
    const parts = link.slice(q + 1, end).split(/(&amp;|&)/);
    const kept = [];
    for (let i = 0; i < parts.length; i += 2) {
      let name = parts[i].split('=')[0];
      try { name = decodeURIComponent(name); } catch {}
      if (!tracked(name.toLowerCase())) kept.push(parts[i]);
    }
    if (kept.length === (parts.length + 1) / 2) return url;
    const sep = parts[1] || '&';
    link = link.slice(0, q) + (kept.length ? `?${kept.join(sep)}` : '') + link.slice(end);
    return link + trail;
  }
  const cleanText = text => text.replace(/https?:\/\/[^\s<>"'`]+/g, cleanUrl);
  const clipboard = window.Clipboard?.prototype;
  if (clipboard) {
    const { writeText, write } = clipboard;
    clipboard.writeText = function (text) { return writeText.call(this, cleaning ? cleanText(String(text)) : text); };
    clipboard.write = function (items) {
      if (!cleaning) return write.call(this, items);
      const text = type => /^text\/(plain|html|uri-list)$/.test(type);
      return write.call(this, [...items].map(item => new ClipboardItem(Object.fromEntries(item.types.map(type => [type,
        text(type) ? item.getType(type).then(async blob => new Blob([cleanText(await blob.text())], { type })) : item.getType(type)])))));
    };
  }
  // In WebKit, event.clipboardData.getData() returns "" during a copy event.
  // Intercept DataTransfer.prototype.setData so custom copy handlers (and
  // execCommand('copy') fallbacks) have their URLs cleaned as they write.
  const dataTransfer = window.DataTransfer?.prototype;
  if (dataTransfer?.setData) {
    const { setData } = dataTransfer;
    dataTransfer.setData = function (format, value) {
      const cleanable = /^(text\/(plain|html|uri-list)|text|url)$/i.test(String(format));
      return setData.call(this, format, cleaning && cleanable ? cleanText(String(value)) : value);
    };
  }
  function selected() {
    const field = document.activeElement;
    if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) {
      try { return { text: field.value.slice(field.selectionStart, field.selectionEnd), html: '' }; } catch {}
    }
    const selection = getSelection();
    if (!selection?.rangeCount) return { text: '', html: '' };
    const box = document.createElement('div');
    for (let i = 0; i < selection.rangeCount; i++) {
      const range = selection.getRangeAt(i);
      const frag = range.cloneContents();
      // Selecting text inside an <a> omits the enclosing anchor from cloneContents(),
      // while WebKit still copies the enclosing <a href> into text/html.
      const ancestor = range.commonAncestorContainer;
      const el = ancestor.nodeType === 1 ? ancestor : ancestor.parentElement;
      const anchor = el?.closest('a[href]');
      if (anchor && !frag.querySelector('a[href]')) {
        const clone = anchor.cloneNode(false);
        clone.append(frag);
        box.append(clone);
      } else {
        box.append(frag);
      }
    }
    return { text: selection.toString(), html: box.innerHTML };
  }
  // Bubble to window so the page's own copy handlers have set their data.
  window.addEventListener('copy', event => {
    if (!cleaning || !event.clipboardData) return;
    const data = event.clipboardData;
    const { text, html } = event.defaultPrevented
      ? { text: data.getData('text/plain'), html: data.getData('text/html') }
      : selected();
    const cleanedText = cleanText(text), cleanedHtml = cleanText(html);
    if (cleanedText === text && cleanedHtml === html) return;
    event.preventDefault();
    data.setData('text/plain', cleanedText);
    if (html) data.setData('text/html', cleanedHtml);
  });
  // Clean link hrefs on pointerdown/mousedown as well as contextmenu: on macOS
  // WKWebView, hit-testing for the native Copy Link menu can read href before
  // the JS contextmenu handler runs.
  function cleanLinkElement(event) {
    const link = cleaning && event.target instanceof Element && event.target.closest('a[href]');
    if (link && cleanUrl(link.href) !== link.href) link.href = cleanUrl(link.href);
  }
  for (const type of ['pointerdown', 'mousedown', 'contextmenu']) {
    window.addEventListener(type, cleanLinkElement, { capture: true, passive: true });
  }
  let hidingSidebar = true;
  let rememberingMode = true;
  function cleanLinks(on) { cleaning = on; }
  function hideSidebar(on) { hidingSidebar = on; }
  function rememberMode(on) { rememberingMode = on; }
  Object.defineProperty(window, '__kreide', { value: Object.freeze({ focus, used: () => used, recolorFrame, cleanLinks, hideSidebar, rememberMode }), writable: false, configurable: false });
  function touches(records, selector) {
    for (const r of records) {
      if (r.type === 'attributes') {
        if (r.target instanceof Element && (r.target.matches(selector) || ((r.attributeName === 'hidden' || r.attributeName === 'aria-hidden') && r.target.querySelector(selector)))) return true;
      } else {
        for (const list of [r.addedNodes, r.removedNodes]) {
          for (const node of list) {
            if (node instanceof Element && (node.matches(selector) || node.querySelector(selector))) return true;
          }
        }
      }
    }
    return false;
  }
  // The composer mounts after the page's scripts run: focus it once when it appears.
  document.addEventListener('DOMContentLoaded', () => {
    // Use the provider's own sidebar toggle so the chat expands into the available space.
    // Stop once closed (or already collapsed), allowing manual reopening.
    const sidebarConfig = {
      'chatgpt.com': [
        // Signed-in ChatGPT uses Hide/Show; the signed-out page uses Close/Open.
        'button[aria-label="Close sidebar" i], button[aria-label="Hide sidebar" i], button[data-testid="close-sidebar-button"]',
        'button[aria-label="Open sidebar" i], button[aria-label="Show sidebar" i], button[data-testid="open-sidebar-button"]',
      ],
      'gemini.google.com': [
        'button[aria-label="Close sidebar" i], .close-sidenav-button button',
        'button[aria-label="Open sidebar" i], button[data-test-id="side-nav-sparkle-button"]',
      ],
    }[location.hostname];
    if (sidebarConfig && hidingSidebar) {
      const [closeSelector, openSelector] = sidebarConfig;
      const sidebarSelector = `${closeSelector}, ${openSelector}`;
      // Server-rendered controls can appear before their click handlers work.
      // Confirm the collapsed state instead of treating a click as success.
      let lastClick = -Infinity;
      const sidebarObserver = new MutationObserver(records => { if (touches(records, sidebarSelector)) checkSidebar(); });
      const retry = setInterval(checkSidebar, 250);
      const timeout = setTimeout(stopSidebar, 20000);
      function stopSidebar() {
        sidebarObserver.disconnect();
        clearInterval(retry);
        clearTimeout(timeout);
        window.removeEventListener('pagehide', stopSidebar);
        window.removeEventListener('pointerdown', userToggle, true);
        window.removeEventListener('keydown', userToggle, true);
      }
      function userToggle(event) {
        if (event.target instanceof Element && event.target.closest(sidebarSelector)) stopSidebar();
      }
      function checkSidebar() {
        if (used || !hidingSidebar) { stopSidebar(); return; }
        const close = [...document.querySelectorAll(closeSelector)].find(visible);
        if (!close && [...document.querySelectorAll(openSelector)].some(visible)) {
          stopSidebar();
          if (lastClick > -Infinity) focus();
          return;
        }
        if (close && !close.disabled && Date.now() - lastClick >= 250) {
          lastClick = Date.now();
          close.click();
        }
      }
      sidebarObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label', 'aria-expanded', 'data-testid', 'data-test-id', 'disabled', 'hidden', 'aria-hidden'] });
      window.addEventListener('pagehide', stopSidebar, { once: true });
      window.addEventListener('pointerdown', userToggle, true);
      window.addEventListener('keydown', userToggle, true);
      checkSidebar();
    }
    // Gemini has no URL parameter for Temporary Chat: activate it via its
    // top-right control on load and confirm active state before stopping.
    if (location.hostname === 'gemini.google.com') {
      const tempButtonSelector = 'temp-chat-button button, [data-test-id="temp-chat-button-container"] button, button[aria-label="Turn on temporary chat" i], button[aria-label="Turn off temporary chat" i]';
      const tempWatchSelector = `${tempButtonSelector}, temp-chat-button mat-icon, [data-test-id="temp-chat-button-container"] mat-icon, .temporary-chat-card`;
      let lastTempClick = -Infinity;
      const tempObserver = new MutationObserver(records => { if (touches(records, tempWatchSelector)) checkTempChat(); });
      const tempRetry = setInterval(checkTempChat, 250);
      const tempTimeout = setTimeout(stopTemp, 20000);
      function isTempActive(button) {
        if (document.querySelector('chat-window.is-temporary-chat, .temporary-chat-card')) return true;
        if (!button) return false;
        if (/turn off temporary chat/i.test(button.getAttribute('aria-label') || '')) return true;
        return !!button.querySelector('mat-icon[data-mat-icon-name="close"], mat-icon[fonticon="close"]');
      }
      function isTempInactive(button) {
        if (!button) return false;
        if (/turn on temporary chat/i.test(button.getAttribute('aria-label') || '')) return true;
        return !!button.querySelector('mat-icon[data-mat-icon-name="gemini_chat_temp"], mat-icon[fonticon="gemini_chat_temp"]');
      }
      function stopTemp() {
        tempObserver.disconnect();
        clearInterval(tempRetry);
        clearTimeout(tempTimeout);
        window.removeEventListener('pagehide', stopTemp);
        window.removeEventListener('pointerdown', userTempToggle, true);
        window.removeEventListener('keydown', userTempToggle, true);
      }
      function userTempToggle(event) {
        if (event.target instanceof Element && event.target.closest(tempButtonSelector)) stopTemp();
      }
      function checkTempChat() {
        if (used) { stopTemp(); return; }
        const button = [...document.querySelectorAll(tempButtonSelector)].find(visible);
        if (isTempActive(button)) {
          stopTemp();
          if (lastTempClick > -Infinity) focus();
          return;
        }
        if (button && !button.disabled && isTempInactive(button) && Date.now() - lastTempClick >= 250) {
          lastTempClick = Date.now();
          button.click();
        }
      }
      tempObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label', 'data-mat-icon-name', 'fonticon', 'disabled', 'hidden', 'aria-hidden'] });
      window.addEventListener('pagehide', stopTemp, { once: true });
      window.addEventListener('pointerdown', userTempToggle, true);
      window.addEventListener('keydown', userTempToggle, true);
      checkTempChat();

      // Gemini resets the model and thinking level on every fresh chat. Remember
      // the user's last choices in localStorage and silently re-select them on
      // load, once sidebar collapse and Temporary Chat have settled. The
      // Thinking level submenu can render inside the mode menu or in an overlay
      // of its own, so look for its options in every open menu.
      const modeStorageKey = '__kreide_gemini_mode';
      const legacyThinkingKey = '__kreide_gemini_thinking';
      const modeButtonSelector = 'button[data-test-id="bard-mode-menu-button"]';
      const modeMenuSelector = 'gem-menu[data-test-id="gem-mode-menu"]';
      const radioSelector = 'gem-menu-item[role="menuitemradio"]';
      const thinkingExpandSelector = 'gem-menu-item.expandable[role="menuitem"], gem-menu-item[role="menuitem"][aria-expanded]';
      const modeWatchSelector = `${modeButtonSelector}, gem-menu, gem-menu-item, ${tempButtonSelector}, .temporary-chat-card, button[aria-label="Open sidebar" i], button[data-test-id="side-nav-sparkle-button"]`;
      const isModelOption = item => item.hasAttribute('data-mode-id') || (item.getAttribute('data-test-id') || '').startsWith('bard-mode-option-');
      const isThinkingOption = item => item.matches(radioSelector) && !isModelOption(item);
      const checked = item => item.getAttribute('aria-checked') === 'true';
      const disabled = el => el.disabled || el.getAttribute('aria-disabled') === 'true';
      const sameText = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
      function primaryText(el) {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node.parentElement?.closest('mat-icon, gem-icon, [aria-hidden="true"]')) continue;
          const text = node.textContent.trim();
          if (text) return text;
        }
        return '';
      }
      // Menu items show a .label ("Deeper analysis") above a .sublabel ("4 Neon").
      const labelOf = item => item.querySelector('.label')?.textContent.trim() || primaryText(item);
      const modeButton = () => [...document.querySelectorAll(modeButtonSelector)].find(visible);
      const openMenus = () => [...document.querySelectorAll('gem-menu')].filter(el => visible(el) && el.getAttribute('data-visible') !== 'false');
      const openModeMenu = button => button.getAttribute('aria-expanded') !== 'false' && openMenus().find(el => el.matches(modeMenuSelector));
      const buttonState = button => `${button.getAttribute('aria-label') || ''}|${button.textContent.trim()}`;
      const savedModel = m => m && typeof m === 'object' && ((typeof m.id === 'string' && m.id) || (typeof m.label === 'string' && m.label))
        ? { id: typeof m.id === 'string' ? m.id : '', label: typeof m.label === 'string' ? m.label : '' } : null;
      const savedThinking = t => t && typeof t === 'object' && ((typeof t.label === 'string' && t.label) || (Number.isInteger(t.index) && t.index >= 0))
        ? { index: Number.isInteger(t.index) ? t.index : -1, label: typeof t.label === 'string' ? t.label : '' } : null;
      function readMode() {
        try {
          const raw = localStorage.getItem(modeStorageKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            return { model: savedModel(parsed?.model), thinking: savedThinking(parsed?.thinking) };
          }
          // Earlier builds stored only the thinking level.
          const legacy = localStorage.getItem(legacyThinkingKey);
          if (legacy) return { model: null, thinking: savedThinking(JSON.parse(legacy)) };
        } catch {}
        return { model: null, thinking: null };
      }
      function writeMode(mode) {
        try {
          localStorage.setItem(modeStorageKey, JSON.stringify(mode));
          localStorage.removeItem(legacyThinkingKey);
        } catch {}
      }

      let kreideClicking = false;
      function recordModeChoice(event) {
        if (!rememberingMode || kreideClicking || !(event.target instanceof Element)) return;
        const item = event.target.closest(radioSelector);
        if (!item || disabled(item)) return;
        // A submenu in its own overlay sits outside the mode menu while that menu is open.
        if (!item.closest(modeMenuSelector) && !(item.closest('gem-menu') && modeButton()?.getAttribute('aria-expanded') === 'true')) return;
        const mode = readMode();
        if (isModelOption(item)) {
          mode.model = { id: item.getAttribute('data-mode-id') || '', label: labelOf(item) };
        } else {
          const options = [...(item.closest('gem-menu') || item.parentElement).querySelectorAll(radioSelector)].filter(isThinkingOption);
          mode.thinking = { index: options.indexOf(item), label: labelOf(item) };
        }
        writeMode(mode);
      }
      for (const type of ['pointerdown', 'click']) {
        window.addEventListener(type, recordModeChoice, { capture: true, passive: true });
      }

      const saved = rememberingMode ? readMode() : { model: null, thinking: null };
      if (saved.model || saved.thinking) {
        const silentStyle = document.createElement('style');
        silentStyle.textContent = '.cdk-overlay-pane:has(gem-menu), [data-test-id="bard-mode-popover-menu"], gem-menu { opacity: 0 !important; }';
        const lastClicked = new WeakMap();
        let modeSeenAt = null;
        let menuOpenedAt = null;
        let opens = 0;
        let touched = false;
        let modelDone = !saved.model;
        let thinkingDone = !saved.thinking;
        let modelClicks = 0;
        let thinkingClicks = 0;
        let expandClicks = 0;
        // After clicking an option, a changed button label confirms the choice
        // took without reopening the menu.
        let pending = null;
        let settledAt = null;
        let settledState = '';
        let rechecks = 0;
        const modeObserver = new MutationObserver(records => { if (touches(records, modeWatchSelector)) checkMode(); });
        const modeRetry = setInterval(checkMode, 250);
        const modeTimeout = setTimeout(stopMode, 30000);
        function click(el, force = false) {
          const now = Date.now();
          if (!force && now - (lastClicked.get(el) ?? -Infinity) < 350) return false;
          lastClicked.set(el, now);
          touched = true;
          kreideClicking = true;
          try { el.click(); } finally { kreideClicking = false; }
          return true;
        }
        function stopMode() {
          modeObserver.disconnect();
          clearInterval(modeRetry);
          clearTimeout(modeTimeout);
          window.removeEventListener('pagehide', stopMode);
          window.removeEventListener('pointerdown', userModeToggle, true);
          window.removeEventListener('keydown', userModeToggle, true);
          const button = modeButton();
          if (touched && settledAt === null && button && openModeMenu(button)) click(button, true);
          silentStyle.remove();
        }
        function userModeToggle(event) {
          if (event.target instanceof Element && event.target.closest(`${modeButtonSelector}, gem-menu`)) stopMode();
        }
        function settle(button) {
          if (openModeMenu(button)) click(button, true);
          silentStyle.remove();
          settledAt = Date.now();
          settledState = buttonState(button);
          if (touched) focus();
        }
        function checkMode() {
          if (used || !rememberingMode) { stopMode(); return; }
          const now = Date.now();
          const button = modeButton();
          if (!button || disabled(button)) return;
          if (settledAt !== null) {
            // Gemini can still swap its default back in a moment later, for
            // example when account settings finish loading. Watch briefly and
            // re-select if the button changes on its own.
            if (now - settledAt >= 4000) { stopMode(); return; }
            if (openModeMenu(button)) return;
            if (buttonState(button) === settledState) return;
            if (rechecks >= 2) { stopMode(); return; }
            rechecks++;
            settledAt = null;
            modelDone = !saved.model;
            thinkingDone = !saved.thinking;
            modelClicks = thinkingClicks = expandClicks = opens = 0;
            pending = null;
          }
          if (modeSeenAt === null) modeSeenAt = now;
          const settled = now - modeSeenAt >= 600;
          // Wait until sidebar collapse and Temporary Chat activation finish (or
          // settle when absent) so their clicks don't dismiss the mode menu.
          const closeBtn = [...document.querySelectorAll('button[aria-label="Close sidebar" i], .close-sidenav-button button')].find(visible);
          const openBtn = [...document.querySelectorAll('button[aria-label="Open sidebar" i], button[data-test-id="side-nav-sparkle-button"]')].find(visible);
          const sidebarReady = !hidingSidebar || (!closeBtn && (!!openBtn || settled));
          const tempBtn = [...document.querySelectorAll(tempButtonSelector)].find(visible);
          const tempReady = isTempActive(tempBtn) || ((!tempBtn || !isTempInactive(tempBtn)) && settled);
          if (!touched && (!sidebarReady || !tempReady)) return;

          const menu = openModeMenu(button);
          if (!menu) {
            if (pending) {
              if (buttonState(button) !== pending.state) {
                if (pending.step === 'model') modelDone = true; else thinkingDone = true;
                pending = null;
              } else if (now - pending.at < 1000) {
                return;
              } else {
                pending = null;
              }
            }
            if (modelDone && thinkingDone) { settle(button); return; }
            if (opens >= 6) { stopMode(); return; }
            if (document.head && !silentStyle.isConnected) document.head.append(silentStyle);
            if (click(button)) { opens++; menuOpenedAt = null; }
            return;
          }
          if (menuOpenedAt === null) menuOpenedAt = now;
          const radios = [...menu.querySelectorAll(radioSelector)].filter(visible);
          const expand = [...menu.querySelectorAll(thinkingExpandSelector)].find(visible);
          // Gemini fills the menu after it opens.
          if (!radios.length && !expand) {
            if (now - menuOpenedAt >= 2000) stopMode();
            return;
          }
          if (!modelDone) {
            const models = radios.filter(isModelOption);
            const target = models.find(item => saved.model.id && item.getAttribute('data-mode-id') === saved.model.id)
              || models.find(item => sameText(labelOf(item), saved.model.label));
            if (!target && now - menuOpenedAt < 300) return;
            // Models can stay disabled until the account's options load.
            if (target && disabled(target) && now - menuOpenedAt < 1500) return;
            if (!target || checked(target) || disabled(target) || modelClicks >= 2) {
              modelDone = true;
            } else {
              const state = buttonState(button);
              if (click(target)) { modelClicks++; pending = { step: 'model', state, at: now }; }
              return;
            }
          }
          if (!thinkingDone) {
            const options = openMenus().flatMap(el => [...el.querySelectorAll(radioSelector)]).filter(item => visible(item) && isThinkingOption(item));
            if (options.length) {
              const target = saved.thinking.label
                ? options.find(item => sameText(labelOf(item), saved.thinking.label))
                : options[saved.thinking.index];
              if (!target || checked(target) || disabled(target) || thinkingClicks >= 2) {
                thinkingDone = true;
              } else {
                const state = buttonState(button);
                if (click(target)) { thinkingClicks++; pending = { step: 'thinking', state, at: now }; }
                return;
              }
            } else if (expand) {
              if (expand.getAttribute('aria-expanded') !== 'true' && expandClicks < 3) {
                if (click(expand)) expandClicks++;
                return;
              }
              // Expanded, but no options appeared: give it a moment, then give up.
              if (now - (lastClicked.get(expand) ?? menuOpenedAt) < 1000) return;
              thinkingDone = true;
            } else {
              if (now - menuOpenedAt < 300) return;
              // This model has no Thinking level.
              thinkingDone = true;
            }
          }
          settle(button);
        }
        modeObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label', 'aria-expanded', 'aria-checked', 'aria-disabled', 'data-visible', 'disabled', 'hidden', 'aria-hidden'] });
        window.addEventListener('pagehide', stopMode, { once: true });
        window.addEventListener('pointerdown', userModeToggle, true);
        window.addEventListener('keydown', userModeToggle, true);
        checkMode();
      }
    }
    if (focus()) return;
    const observer = new MutationObserver(records => { if (touches(records, composerSelector) && focus()) stopFocus(); });
    const focusTimeout = setTimeout(stopFocus, 20000);
    function stopFocus() {
      observer.disconnect();
      clearTimeout(focusTimeout);
      window.removeEventListener('pagehide', stopFocus);
    }
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('pagehide', stopFocus, { once: true });
  });
})();
