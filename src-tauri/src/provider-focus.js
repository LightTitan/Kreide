// Runs at document start in the provider's top-level page only. It puts the
// cursor in the message box, collapses ChatGPT's sidebar on load, and remembers
// whether the user has typed anything
// so Kreide can unload untouched pages when hidden. Only that yes/no is
// reported; no IPC access, and nothing on the page is read or sent to Kreide.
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
  Object.defineProperty(window, '__kreide', { value: Object.freeze({ focus, used: () => used, recolorFrame }), writable: false, configurable: false });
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
