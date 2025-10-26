// ==UserScript==
// @name         Auto-filter DTC custom orders on barcode scan
// @version      2025-10-23
// @description  Detects barcode scanner input, fills in Monday board search field and expands the found item
// @match        https://*.monday.com/*
// @run-at       document-end
// @updateURL    https://raw.githubusercontent.com/melloman/monday-barcode-scan/main/script.user.js
// @downloadURL  https://raw.githubusercontent.com/melloman/monday-barcode-scan/main/script.user.js
// ==/UserScript==

(() => {
  'use strict';

  const searchSelector = '.board-filter-input-container input';
  const itemSelector = 'div[data-testid^="item-" i] [data-testid="clickable"]';
  const urlPattern = /\/boards\/\d+\/items/;

  let buffer = '', last = 0, timer, scanning = false, handling = false, lastXHR = 0;

  // ---- XHR watcher ---------------------------------------------------------
  const open = XMLHttpRequest.prototype.open, send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) { this._url = url; return open.call(this, method, url, ...rest); };
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener('load', () => {
      if (this._url && urlPattern.test(this._url) && this.status === 200) {
        lastXHR = Date.now();
      }
    });
    return send.apply(this, args);
  };

  // ---- Wait for XHR + click first item ------------------------------------
  async function waitAndClick(timeout = 10000) {
    const start = Date.now(), initial = lastXHR;
    while (Date.now() - start < timeout) {
      if (lastXHR > initial) {
        await new Promise(r => setTimeout(r, 800));
        const first = document.querySelector(itemSelector);
        if (first) { first.click(); }
        return;
      }
      await new Promise(r => setTimeout(r, 100));
    }
  }

  // ---- Handle barcode -----------------------------------------------------
  async function handleScan(code) {
    if (handling) return; handling = true;
    const el = document.querySelector(searchSelector);
    if (!el) return (handling = false);

    const setVal = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setVal.call(el, code);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));

    await waitAndClick();

    setTimeout(() => { handling = scanning = false; el.blur(); }, 1500);
  }

  // ---- Clear on Escape ----------------------------------------------------
  function clearSearch() {
    const el = document.querySelector(searchSelector);
    if (!el) return;
    const setVal = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setVal.call(el, '');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // ---- Keyboard listener / Scanner detector -------------------------------
  document.addEventListener('keydown', e => {
    const now = Date.now(), diff = now - last; last = now;

    if (e.key === 'Escape') return (e.preventDefault(), clearSearch());
    if (e.key.length !== 1 && e.key !== 'Enter') return;

    if (diff < 100) scanning = true;
    if (scanning) e.preventDefault();

    if (diff > 100) buffer = '';

    if (e.key === 'Enter') {
      if (buffer.length >= 4) handleScan(buffer.trim());
      buffer = ''; scanning = false; return;
    }

    buffer += e.key;
    clearTimeout(timer);
    timer = setTimeout(() => { if (scanning && buffer.length >= 4) handleScan(buffer.trim()); buffer = ''; scanning = false; }, 100);
  }, true);
})();
