// Runs at document start in the provider's top-level page only. It puts the
// cursor in the message box, collapses ChatGPT's sidebar on load, and remembers
// whether the user has typed anything
// so Kreide can unload untouched pages when hidden. It also strips tracking
// parameters from copied links. Only the yes/no is reported; no IPC access,
// and nothing on the page is read or sent to Kreide.
(() => {
  if (window.top !== window || !['chatgpt.com', 'claude.ai'].includes(location.hostname)) return;
  const composerSelector = '#prompt-textarea, textarea[name="prompt-textarea"], [contenteditable="true"], textarea[placeholder*="Message"], textarea[placeholder*="Ask"], textarea[placeholder*="Reply"]';
  const visible = el => !!el && !el.closest('[hidden], [aria-hidden="true"]') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  function focus() {
    const el = [...document.querySelectorAll(composerSelector)].find(visible);
    if (!el) return false;
    el.focus();
    if (el.isContentEditable) { const range = document.createRange(); range.selectNodeContents(el); range.collapse(false); const sel = getSelection(); sel?.removeAllRanges(); sel?.addRange(range); }
    return true;
  }
  let used = false;
  for (const type of ['input', 'paste', 'drop']) window.addEventListener(type, () => { used = true; }, { capture: true, passive: true });
  // Claude's Incognito frame is a clear rounded box whose 100px box-shadow
  // spread, in the text colour, paints the border; the header text and close
  // button use inverted colours to sit on it. Kreide can repaint the border in
  // the theme's raised surface; Settings toggles this through recolorFrame().
  const frameStyle = document.createElement('style');
  const close = '.animate-incognito-header-in ~ .draggable-none';
  frameStyle.textContent = `
    [data-testid="incognito-frame"] { box-shadow: 0 0 0 1px color-mix(in srgb, var(--cds-text-primary) 8%, transparent), 0 0 0 100px var(--cds-surface-2) !important; }
    .animate-incognito-header-in, ${close} { color: var(--cds-text-secondary) !important; }
    ${close} * { color: inherit !important; }
    ${close} button > span > span { background-color: transparent !important; }
    ${close} button:hover > span > span { background-color: color-mix(in srgb, currentColor 15%, transparent) !important; }`;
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
      const text = type => /^text\/(plain|html)$/.test(type);
      return write.call(this, [...items].map(item => new ClipboardItem(Object.fromEntries(item.types.map(type => [type,
        text(type) ? item.getType(type).then(async blob => new Blob([cleanText(await blob.text())], { type })) : item.getType(type)])))));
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
    for (let i = 0; i < selection.rangeCount; i++) box.append(selection.getRangeAt(i).cloneContents());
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
  // The native Copy Link menu item reads the link's href.
  window.addEventListener('contextmenu', event => {
    const link = cleaning && event.target instanceof Element && event.target.closest('a[href]');
    if (link && cleanUrl(link.href) !== link.href) link.href = cleanUrl(link.href);
  }, true);
  function cleanLinks(on) { cleaning = on; }
  Object.defineProperty(window, '__kreide', { value: Object.freeze({ focus, used: () => used, recolorFrame, cleanLinks }), writable: false, configurable: false });
  // The composer mounts after the page's scripts run: focus it once when it appears.
  document.addEventListener('DOMContentLoaded', () => {
    // Use ChatGPT's own toggle so the chat expands into the available space.
    // Stop once closed (or already collapsed), allowing manual reopening.
    if (location.hostname === 'chatgpt.com') {
      // Signed-in ChatGPT uses Hide/Show; the signed-out page uses Close/Open.
      const closeSelector = 'button[aria-label="Close sidebar" i], button[aria-label="Hide sidebar" i], button[data-testid="close-sidebar-button"]';
      const openSelector = 'button[aria-label="Open sidebar" i], button[aria-label="Show sidebar" i], button[data-testid="open-sidebar-button"]';
      // Server-rendered controls can appear before their click handlers work.
      // Confirm the collapsed state instead of treating a click as success.
      let lastClick = -Infinity;
      const sidebarObserver = new MutationObserver(checkSidebar);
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
        if (event.target instanceof Element && event.target.closest(`${closeSelector}, ${openSelector}`)) stopSidebar();
      }
      function checkSidebar() {
        const close = [...document.querySelectorAll(closeSelector)].find(visible);
        if (!close && [...document.querySelectorAll(openSelector)].some(visible)) { stopSidebar(); return; }
        if (close && !close.disabled && Date.now() - lastClick >= 250) {
          lastClick = Date.now();
          close.click();
        }
      }
      sidebarObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label', 'aria-expanded', 'data-testid', 'disabled', 'hidden', 'aria-hidden', 'class', 'style'] });
      window.addEventListener('pagehide', stopSidebar, { once: true });
      window.addEventListener('pointerdown', userToggle, true);
      window.addEventListener('keydown', userToggle, true);
      checkSidebar();
    }
    if (focus()) return;
    const observer = new MutationObserver(() => { if (focus()) observer.disconnect(); });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => observer.disconnect(), 20000);
    window.addEventListener('pagehide', () => observer.disconnect(), { once: true });
  });
})();
