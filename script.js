/**
 * K-INTELLIGENCE / CAIRO — PHASE ONE v1.0.0 (OFFLINE PREMIUM)
 * Built by Sibonelo Kheswa · K-Apps Studio
 *
 * Modules:
 *  Config, Utils, Splash, Toast, Modal, NetworkStatus, ErrorHandler,
 *  Storage, SafeMath (no eval), WordMathSolver, DateIntelligence,
 *  ToolRegistry, Preferences, MemoryStore, Conversations,
 *  CairoEngine (intent scoring + follow-up context + provider hook),
 *  Navigation, Views, ToolsController, SettingsController, App.
 */

(function () {
  'use strict';

  /* ------------------------------------------------------------------------
   * 1. Config
   * --------------------------------------------------------------------- */
  const Config = Object.freeze({
    platform: 'K-Intelligence',
    studio: 'K-Apps Studio',
    creator: 'Sibonelo Kheswa',
    assistant: 'Cairo',
    stage: 'v1.0 — Offline Premium',
    version: '1.0.0',
    mode: 'local',
    storageKeys: Object.freeze({
      conversations: 'cairo_v1_conversations',
      preferences: 'cairo_v1_preferences',
      memory: 'cairo_v1_memory',
      calcHistory: 'cairo_v1_calc_history'
    }),
    defaultPreferences: Object.freeze({
      theme: 'dark',
      displayName: '',
      enterToSend: true,
      showTimestamps: false,
      compactMode: false,
      memoryEnabled: true
    }),
    maxMessageLength: 4000,
    maxCalcHistory: 20
  });

  /* ------------------------------------------------------------------------
   * 2. Utils (including no-repeat picker)
   * --------------------------------------------------------------------- */
  const Utils = {
    lastPickMap: {},

    generateId(prefix = 'id') {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `${prefix}_${crypto.randomUUID()}`;
      }
      return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    },

    pick(arr, key = 'default') {
      if (!arr.length) return '';
      if (arr.length === 1) return arr[0];
      const last = this.lastPickMap[key];
      let idx = Math.floor(Math.random() * arr.length);
      if (idx === last) idx = (idx + 1) % arr.length;
      this.lastPickMap[key] = idx;
      return arr[idx];
    },

    formatTime(iso) {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    },

    formatDateTime(iso) {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleString([], {
        day: 'numeric', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
    },

    formatNumber(value, maxDecimals = 6) {
      if (!Number.isFinite(value)) return 'Error';
      const rounded = Number(value.toFixed(maxDecimals));
      return rounded.toLocaleString(undefined, { maximumFractionDigits: maxDecimals });
    },

    truncate(text, len = 46) {
      const clean = String(text || '').trim().replace(/\s+/g, ' ');
      return clean.length > len ? `${clean.slice(0, len - 1)}…` : clean;
    },

    generatePassword(length = 14) {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
      const len = Math.max(8, Math.min(32, length));
      const buf = new Uint32Array(len);
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        crypto.getRandomValues(buf);
      } else {
        for (let i = 0; i < len; i += 1) buf[i] = Math.floor(Math.random() * chars.length);
      }
      return Array.from(buf, (n) => chars[n % chars.length]).join('');
    },

    async copyText(text) {
      if (navigator.clipboard && window.isSecureContext) {
        try { await navigator.clipboard.writeText(text); return true; } catch (_) { /* fallback */ }
      }
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (_) {
        return false;
      }
    }
  };

  /* ------------------------------------------------------------------------
   * 3. Flagship Launch Splash (~3.9s Drop → Ripple → Waveform Emblem)
   * --------------------------------------------------------------------- */
  const Splash = {
    timer: null,

    play() {
      const el = document.getElementById('splash-screen');
      if (!el) return;
      if (this.timer) window.clearTimeout(this.timer);
      el.classList.remove('is-leaving', 'is-playing');
      el.style.display = 'flex';
      el.setAttribute('aria-hidden', 'false');

      // Double rAF guarantees the browser paints initial state so CSS keyframes always fire
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          el.classList.add('is-playing');
        });
      });

      const dismiss = () => {
        if (this.timer) window.clearTimeout(this.timer);
        el.classList.add('is-leaving');
        el.setAttribute('aria-hidden', 'true');
      };

      el.onclick = dismiss;
      this.timer = window.setTimeout(dismiss, 3950);
    }
  };

  /* ------------------------------------------------------------------------
   * 4. Toast, Modal & NetworkStatus
   * --------------------------------------------------------------------- */
  const Toast = {
    show(message, type = 'info', action = null) {
      const region = document.getElementById('toast-region');
      if (!region) return;
      const el = document.createElement('div');
      el.className = `toast${type === 'error' ? ' is-error' : ''}`;
      el.textContent = message;
      if (action && action.label && typeof action.onClick === 'function') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'toast-action-btn';
        btn.textContent = action.label;
        btn.addEventListener('click', () => { action.onClick(); el.remove(); });
        el.appendChild(btn);
      }
      region.appendChild(el);
      window.setTimeout(() => el.remove(), action ? 4800 : 2800);
    }
  };

  const SessionImages = new Map();

  const Lightbox = {
    overlay: null, img: null,
    init() {
      this.overlay = document.getElementById('lightbox-overlay');
      this.img = document.getElementById('lightbox-img');
      document.getElementById('lightbox-close-btn')?.addEventListener('click', () => this.close());
      this.overlay?.addEventListener('click', (e) => { if (e.target === this.overlay) this.close(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.overlay && !this.overlay.hidden) this.close(); });
    },
    open(src, alt = 'Image preview') {
      if (!this.overlay || !this.img || !src) return;
      this.img.src = src;
      this.img.alt = alt;
      this.overlay.hidden = false;
      this.overlay.setAttribute('aria-hidden', 'false');
    },
    close() {
      if (!this.overlay) return;
      this.overlay.hidden = true;
      this.overlay.setAttribute('aria-hidden', 'true');
      if (this.img) this.img.src = '';
    }
  };

  const SpeechOut = {
    activeBtn: null,
    supported() { return typeof window !== 'undefined' && 'speechSynthesis' in window; },
    stop() {
      if (this.supported()) window.speechSynthesis.cancel();
      if (this.activeBtn) {
        this.activeBtn.classList.remove('is-active');
        this.activeBtn.textContent = 'Listen';
        this.activeBtn = null;
      }
    },
    toggle(text, btn) {
      if (!this.supported()) { Toast.show('Read aloud is not supported in this browser.', 'error'); return; }
      if (this.activeBtn === btn) { this.stop(); return; }
      this.stop();
      const plain = String(text || '').replace(/```[\s\S]*?```/g, ' code block ').replace(/[*_`#>]/g, '').trim();
      if (!plain) return;
      const utt = new SpeechSynthesisUtterance(plain);
      utt.rate = 1.02;
      utt.onend = () => this.stop();
      utt.onerror = () => this.stop();
      this.activeBtn = btn;
      btn.classList.add('is-active');
      btn.textContent = 'Stop';
      window.speechSynthesis.speak(utt);
    }
  };

  const Modal = {
    overlay: null, titleEl: null, bodyEl: null, footerEl: null, lastFocus: null,

    init() {
      this.overlay = document.getElementById('modal-overlay');
      this.titleEl = document.getElementById('modal-title');
      this.bodyEl = document.getElementById('modal-body');
      this.footerEl = document.getElementById('modal-footer');
      document.getElementById('modal-close-btn')?.addEventListener('click', () => this.close());
      this.overlay?.addEventListener('click', (e) => { if (e.target === this.overlay) this.close(); });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.overlay && !this.overlay.hidden) this.close();
      });
    },

    open({ title, bodyNode, buttons = [] }) {
      if (!this.overlay) return;
      this.lastFocus = document.activeElement;
      this.titleEl.textContent = title;
      this.bodyEl.innerHTML = '';
      if (typeof bodyNode === 'string') {
        const p = document.createElement('p');
        p.style.margin = '0';
        p.textContent = bodyNode;
        this.bodyEl.appendChild(p);
      } else if (bodyNode) {
        this.bodyEl.appendChild(bodyNode);
      }
      this.footerEl.innerHTML = '';
      buttons.forEach((btnDef) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `btn ${btnDef.className || 'btn-secondary'}`;
        btn.textContent = btnDef.label;
        btn.addEventListener('click', () => {
          const keepOpen = btnDef.onClick ? btnDef.onClick() : false;
          if (!keepOpen) this.close();
        });
        this.footerEl.appendChild(btn);
      });
      this.overlay.hidden = false;
      this.overlay.setAttribute('aria-hidden', 'false');
    },

    confirm({ title, message, confirmLabel = 'Confirm', danger = false, onConfirm }) {
      this.open({
        title, bodyNode: message,
        buttons: [
          { label: 'Cancel', className: 'btn-secondary' },
          { label: confirmLabel, className: danger ? 'btn-danger' : 'btn-primary', onClick: () => { if (onConfirm) onConfirm(); return false; } }
        ]
      });
    },

    prompt({ title, label, initialValue = '', confirmLabel = 'Save', onSubmit }) {
      const wrap = document.createElement('div');
      const lbl = document.createElement('label');
      lbl.textContent = label; lbl.style.display = 'block'; lbl.style.fontWeight = '600';
      const input = document.createElement('input');
      input.type = 'text'; input.value = initialValue; input.maxLength = 80;
      wrap.appendChild(lbl); wrap.appendChild(input);

      const submit = () => {
        const value = input.value.trim();
        if (!value) { Toast.show('Please enter a title.', 'error'); return true; }
        onSubmit(value); return false;
      };
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); if (!submit()) this.close(); }
      });

      this.open({
        title, bodyNode: wrap,
        buttons: [
          { label: 'Cancel', className: 'btn-secondary' },
          { label: confirmLabel, className: 'btn-primary', onClick: submit }
        ]
      });
      window.setTimeout(() => { input.focus(); input.select(); }, 20);
    },

    close() {
      if (!this.overlay) return;
      this.overlay.hidden = true;
      this.overlay.setAttribute('aria-hidden', 'true');
      if (this.lastFocus && typeof this.lastFocus.focus === 'function') this.lastFocus.focus();
    }
  };

  const NetworkStatus = {
    dismissed: false,

    init() {
      document.getElementById('offline-dismiss-btn')?.addEventListener('click', () => {
        this.dismissed = true; this.render();
      });
      window.addEventListener('online', () => { this.dismissed = false; this.render(); });
      window.addEventListener('offline', () => { this.dismissed = false; this.render(); });
      this.render();
    },

    render() {
      const online = typeof navigator.onLine === 'boolean' ? navigator.onLine : true;
      const alertEl = document.getElementById('offline-alert');
      const statusLabel = document.getElementById('sidebar-status');
      const statusText = document.getElementById('sidebar-status-text');
      if (alertEl) alertEl.hidden = online || this.dismissed;
      if (statusLabel) statusLabel.classList.toggle('is-offline', !online);
      if (statusText) statusText.textContent = online ? 'Offline Premium · v1.0' : 'Offline Mode';
    }
  };

  /* ------------------------------------------------------------------------
   * 5. ErrorHandler & Safe LocalStorage
   * --------------------------------------------------------------------- */
  const ErrorHandler = {
    init() {
      window.addEventListener('error', (event) => console.error('[Cairo Error]', event.error || event.message));
      window.addEventListener('unhandledrejection', (event) => console.error('[Cairo Rejection]', event.reason));
    }
  };

  const Storage = {
    available: null,

    isAvailable() {
      if (this.available !== null) return this.available;
      try {
        const key = '__cairo_storage_test__';
        window.localStorage.setItem(key, '1');
        window.localStorage.removeItem(key);
        this.available = true;
      } catch (_) {
        this.available = false;
      }
      return this.available;
    },

    read(key, fallback) {
      if (!this.isAvailable()) return fallback;
      try {
        const raw = window.localStorage.getItem(key);
        if (raw === null) return fallback;
        const parsed = JSON.parse(raw);
        return parsed === null || parsed === undefined ? fallback : parsed;
      } catch (_) {
        try { window.localStorage.removeItem(key); } catch (__) { /* ignore */ }
        return fallback;
      }
    },

    write(key, value) {
      if (!this.isAvailable()) return false;
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (_) {
        if (key === Config.storageKeys.conversations && Array.isArray(value)) {
          let pruned = false;
          for (let i = value.length - 1; i >= 0; i--) {
            const msgs = value[i]?.messages;
            if (!Array.isArray(msgs)) continue;
            for (const m of msgs) {
              if (Array.isArray(m.attachments) && m.attachments.some((a) => a && a.previewUrl)) {
                m.attachments = m.attachments.map((a) => ({ name: a?.name || 'image', mimeType: a?.mimeType || 'image/jpeg' }));
                pruned = true;
              }
            }
            if (pruned) {
              try {
                window.localStorage.setItem(key, JSON.stringify(value));
                return true;
              } catch (__) { /* keep pruning older */ }
            }
          }
        }
        Toast.show('Storage is full or unavailable.', 'error');
        return false;
      }
    },

    remove(key) {
      if (!this.isAvailable()) return;
      try { window.localStorage.removeItem(key); } catch (_) { /* ignore */ }
    },

    getUsageBytes() {
      if (!this.isAvailable()) return 0;
      let total = 0;
      Object.values(Config.storageKeys).forEach((key) => {
        const val = window.localStorage.getItem(key);
        if (val) total += val.length * 2;
      });
      return total;
    }
  };

  /* ------------------------------------------------------------------------
   * 6. SafeMath (Recursive Descent Parser — NO eval())
   * --------------------------------------------------------------------- */
  const SafeMath = {
    tokenize(expr) {
      const cleaned = String(expr || '')
        .replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/,/g, '').trim();
      if (!cleaned) throw new Error('Empty expression');
      if (!/^[0-9+\-*/().%\s]+$/.test(cleaned)) throw new Error('Invalid characters');

      const tokens = [];
      let i = 0;
      while (i < cleaned.length) {
        const ch = cleaned[i];
        if (/\s/.test(ch)) { i += 1; continue; }
        if (/[0-9.]/.test(ch)) {
          let numStr = '', dotCount = 0;
          while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
            if (cleaned[i] === '.') dotCount += 1;
            if (dotCount > 1) throw new Error('Invalid number');
            numStr += cleaned[i]; i += 1;
          }
          if (numStr === '.') throw new Error('Invalid number');
          tokens.push({ type: 'num', value: parseFloat(numStr) });
          continue;
        }
        if ('+-*/()%'.includes(ch)) { tokens.push({ type: 'op', value: ch }); i += 1; continue; }
        throw new Error(`Unexpected "${ch}"`);
      }
      return tokens;
    },

    evaluate(expr) {
      const tokens = this.tokenize(expr);
      let pos = 0;
      const peek = () => tokens[pos];
      const consume = () => tokens[pos++];

      const parseExpr = () => {
        let left = parseTerm();
        while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
          const op = consume().value, right = parseTerm();
          left = op === '+' ? left + right : left - right;
        }
        return left;
      };
      const parseTerm = () => {
        let left = parseUnary();
        while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
          const op = consume().value, right = parseUnary();
          if (op === '/') { if (right === 0) throw new Error('Cannot divide by zero'); left /= right; }
          else left *= right;
        }
        return left;
      };
      const parseUnary = () => {
        if (peek() && peek().type === 'op' && peek().value === '-') { consume(); return -parseUnary(); }
        if (peek() && peek().type === 'op' && peek().value === '+') { consume(); return parseUnary(); }
        return parsePostfix();
      };
      const parsePostfix = () => {
        let val = parsePrimary();
        while (peek() && peek().type === 'op' && peek().value === '%') { consume(); val /= 100; }
        return val;
      };
      const parsePrimary = () => {
        const tok = peek();
        if (!tok) throw new Error('Incomplete expression');
        if (tok.type === 'num') { consume(); return tok.value; }
        if (tok.type === 'op' && tok.value === '(') {
          consume(); const val = parseExpr();
          if (!peek() || peek().value !== ')') throw new Error('Missing )');
          consume(); return val;
        }
        throw new Error('Invalid syntax');
      };

      const result = parseExpr();
      if (pos < tokens.length) throw new Error('Unexpected trailing input');
      if (!Number.isFinite(result)) throw new Error('Result out of range');
      return result;
    }
  };

  /* ------------------------------------------------------------------------
   * 7. WordMathSolver (number words + simple multi-person story solver)
   * --------------------------------------------------------------------- */
  const WordMathSolver = {
    numWords: {
      zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
      ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
      seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
      sixty: 60, seventy: 70, eighty: 80, ninety: 90
    },

    wordsToNumbers(str) {
      let out = str.toLowerCase();
      Object.entries(this.numWords).forEach(([word, val]) => {
        out = out.replace(new RegExp(`\\b${word}\\b`, 'g'), String(val));
      });
      return out;
    },

    people: ['cousin', 'brother', 'sister', 'friend', 'mom', 'mother', 'dad', 'father', 'uncle', 'aunt', 'gran', 'grandma', 'grandpa', 'son', 'daughter', 'boss', 'teacher', 'alex', 'sam', 'john', 'mary', 'sarah'],

    solve(raw) {
      const normalized = this.wordsToNumbers(raw)
        .replace(/,/g, '')
        .replace(/\bhalf\s+of\s+(-?\d+(?:\.\d+)?)/g, (_, n) => `(${n} / 2)`)
        .replace(/\bdouble\s+(-?\d+(?:\.\d+)?)/g, (_, n) => `(${n} * 2)`);

      // A. Percentage off ("15% off 200")
      const pctOff = normalized.match(/(-?\d+(?:\.\d+)?)\s*%\s*off\s+(-?\d+(?:\.\d+)?)/);
      if (pctOff) {
        const pct = parseFloat(pctOff[1]), base = parseFloat(pctOff[2]);
        const discount = (pct / 100) * base;
        const finalVal = base - discount;
        return {
          result: finalVal,
          text: `${Utils.formatNumber(pct)}% off ${Utils.formatNumber(base)} is ${Utils.formatNumber(finalVal)} (saves ${Utils.formatNumber(discount)}).`
        };
      }

      // B. Split ("split 450 by 3" / "450 split between 3")
      const splitMatch = normalized.match(/(?:split\s+(-?\d+(?:\.\d+)?)\s+(?:by|between|among|into)\s+(-?\d+(?:\.\d+)?)|(-?\d+(?:\.\d+)?)\s+split\s+(?:by|between|among|into)\s+(-?\d+(?:\.\d+)?))/);
      if (splitMatch) {
        const a = parseFloat(splitMatch[1] ?? splitMatch[3]);
        const b = parseFloat(splitMatch[2] ?? splitMatch[4]);
        if (b === 0) return { text: "Can't split by zero." };
        const res = a / b;
        return { result: res, text: `${Utils.formatNumber(a)} ÷ ${Utils.formatNumber(b)} = ${Utils.formatNumber(res, 4)} each.` };
      }

      // C. Simple multi-person story solver
      // Example: "If I have 3 apples, my cousin got 5 apples, and my father gave my cousin 7 apples. How many apples does my cousin have? Minus 2 apples"
      const targetMatch = normalized.match(/how\s+many\s+(?:([a-z]+)\s+)?(?:does|did|has|have|is|are)?\s*(?:my\s+|the\s+)?(i|me|cousin|brother|sister|friend|mom|mother|dad|father|uncle|aunt|gran|grandma|grandpa|son|daughter)/);
      if (targetMatch) {
        const itemName = (targetMatch[1] && !['left', 'total', 'now', 'all', 'altogether'].includes(targetMatch[1]))
          ? targetMatch[1]
          : (normalized.match(/\d+(?:\.\d+)?\s+([a-z]{2,})\b/)?.[1] || '');
        const rawTarget = targetMatch[2];
        const target = (rawTarget === 'i' || rawTarget === 'me') ? 'me' : rawTarget;

        // Split into clauses (including trailing "minus 2" / "plus 3")
        const clauses = normalized
          .replace(/\bhow\s+many[^?.!]*[?.!]?/gi, '|ASK|')
          .split(/(?:,|;|\band\b|\bthen\b|\.|!|\?|\|ASK\|)+/i)
          .map((c) => c.trim())
          .filter(Boolean);

        const steps = [];
        let foundAny = false;
        let lastOwner = target;

        for (const clause of clauses) {
          const numMatch = clause.match(/(-?\d+(?:\.\d+)?)/);
          if (!numMatch) continue;
          const num = parseFloat(numMatch[1]);
          if (!Number.isFinite(num)) continue;

          // Case 1: "<giver> gave <receiver> <num>"
          const gaveMatch = clause.match(/(?:my\s+)?([a-z]+)\s+(?:gave|gives|handed|passed|sent|lent)\s+(?:my\s+)?(me|i|him|her|[a-z]+)\s+(-?\d+(?:\.\d+)?)/);
          if (gaveMatch) {
            const giver = (gaveMatch[1] === 'i' || gaveMatch[1] === 'me') ? 'me' : gaveMatch[1];
            const receiverRaw = gaveMatch[2];
            const receiver = (receiverRaw === 'i' || receiverRaw === 'me') ? 'me' : receiverRaw;
            const gNum = parseFloat(gaveMatch[3]);
            if (receiver === target) { steps.push({ op: '+', val: gNum }); foundAny = true; lastOwner = target; }
            else if (giver === target) { steps.push({ op: '-', val: gNum }); foundAny = true; lastOwner = target; }
            continue;
          }

          // Case 2: Trailing/global adjustment ("minus 2 apples", "plus 4", "take away 2")
          const adjMatch = clause.match(/^(minus|subtract|take\s+away|less|remove|eat|ate|lost|lose|plus|add|added)\s+(-?\d+(?:\.\d+)?)/);
          if (adjMatch && (lastOwner === target || clauses.indexOf(clause) === clauses.length - 1)) {
            const isSub = /^(minus|subtract|take|less|remove|eat|ate|lost|lose)/.test(adjMatch[1]);
            steps.push({ op: isSub ? '-' : '+', val: parseFloat(adjMatch[2]) });
            foundAny = true;
            continue;
          }

          // Case 3: Direct ownership ("I have 3 apples", "my cousin got 5 apples")
          const ownMatch = clause.match(/(?:if\s+)?(?:my\s+)?(i|me|cousin|brother|sister|friend|mom|mother|dad|father|uncle|aunt|gran|grandma|grandpa|son|daughter)\s+(?:have|has|had|got|gets|bought|buys|picked|found|received|starts?\s+with)\s+(-?\d+(?:\.\d+)?)/);
          if (ownMatch) {
            const owner = (ownMatch[1] === 'i' || ownMatch[1] === 'me') ? 'me' : ownMatch[1];
            lastOwner = owner;
            if (owner === target) {
              steps.push({ op: '+', val: parseFloat(ownMatch[2]) });
              foundAny = true;
            }
            continue;
          }

          // Case 4: Same-subject loss/gain ("ate 2", "bought 5", "lost 3")
          const deltaMatch = clause.match(/\b(ate|eat|lost|lose|gave\s+away|sold|used|spent|dropped|broke|minus|bought|buy|got|found|added|plus)\s+(-?\d+(?:\.\d+)?)/);
          if (deltaMatch && lastOwner === target) {
            const isSub = /^(ate|eat|lost|lose|gave|sold|used|spent|dropped|broke|minus)/.test(deltaMatch[1]);
            steps.push({ op: isSub ? '-' : '+', val: parseFloat(deltaMatch[2]) });
            foundAny = true;
          }
        }

        if (foundAny && steps.length >= 2) {
          let total = 0;
          const exprParts = steps.map((s, idx) => {
            total = s.op === '+' ? total + s.val : total - s.val;
            if (idx === 0) return s.op === '-' ? `−${Utils.formatNumber(s.val)}` : Utils.formatNumber(s.val);
            return `${s.op === '+' ? '+' : '−'} ${Utils.formatNumber(s.val)}`;
          });
          const label = target === 'me' ? 'You' : `Your ${target}`;
          const unitStr = itemName ? ` ${itemName}` : '';
          return {
            result: total,
            text: `${label}: ${exprParts.join(' ')} = ${Utils.formatNumber(total)}${unitStr}.`
          };
        }
      }

      // D. Verbal arithmetic ("ten plus five minus two", "12 times 4")
      const verbal = normalized
        .replace(/^(?:what(?:'s|s|\s+is)|how\s+much\s+is|calculate|solve|compute)\s+/i, '')
        .replace(/\bplus\b|\badded\s+to\b/g, '+')
        .replace(/\bminus\b|\btake\s+away\b|\bsubtract\b/g, '-')
        .replace(/\btimes\b|\bmultiplied\s+by\b/g, '*')
        .replace(/\bdivided\s+by\b|\bover\b/g, '/')
        .replace(/[?=.,!]+$/g, '')
        .trim();

      if (verbal && /^[0-9(\-+][0-9+\-*/().%\s×÷−]*$/.test(verbal) && /[+\-*/×÷%]/.test(verbal)) {
        try {
          const result = SafeMath.evaluate(verbal);
          return { result, text: `${verbal} = ${Utils.formatNumber(result, 8)}` };
        } catch (_) { return null; }
      }

      return null;
    }
  };

  /* ------------------------------------------------------------------------
   * 8. DateIntelligence (Holidays, Countdowns & Calendar Smarts)
   * --------------------------------------------------------------------- */
  const DateIntelligence = {
    holidays: [
      { key: 'new year', name: "New Year's Day", month: 0, day: 1, about: "New Year's Day is celebrated on 1 January every year — the first day of the Gregorian calendar." },
      { key: 'valentine', name: "Valentine's Day", month: 1, day: 14, about: "Valentine's Day is on 14 February each year." },
      { key: 'human rights', name: 'Human Rights Day (SA)', month: 2, day: 21, about: "Human Rights Day in South Africa is observed on 21 March." },
      { key: 'freedom day', name: 'Freedom Day (SA)', month: 3, day: 27, about: "Freedom Day in South Africa is celebrated on 27 April each year." },
      { key: 'workers day', name: "Workers' Day", month: 4, day: 1, about: "Workers' Day is observed on 1 May." },
      { key: 'youth day', name: 'Youth Day (SA)', month: 5, day: 16, about: "Youth Day in South Africa is observed on 16 June." },
      { key: 'womens day', name: "National Women's Day (SA)", month: 7, day: 9, about: "National Women's Day in South Africa is observed on 9 August." },
      { key: 'heritage day', name: 'Heritage Day (SA)', month: 8, day: 24, about: "Heritage Day in South Africa is celebrated on 24 September." },
      { key: 'halloween', name: 'Halloween', month: 9, day: 31, about: "Halloween is on 31 October every year." },
      { key: 'reconciliation', name: 'Day of Reconciliation (SA)', month: 11, day: 16, about: "Day of Reconciliation in South Africa is observed on 16 December." },
      { key: 'christmas', name: 'Christmas Day', month: 11, day: 25, about: "Christmas Day is celebrated on 25 December every year." },
      { key: 'boxing day', name: 'Day of Goodwill / Boxing Day', month: 11, day: 26, about: "Day of Goodwill (Boxing Day) is on 26 December." },
      { key: 'new years eve', name: "New Year's Eve", month: 11, day: 31, about: "New Year's Eve is on 31 December." }
    ],

    months: {
      january: 0, jan: 0, february: 1, feb: 1, march: 2, mar: 2, april: 3, apr: 3,
      may: 4, june: 5, jun: 5, july: 6, jul: 6, august: 7, aug: 7,
      september: 8, sep: 8, sept: 8, october: 9, oct: 9, november: 10, nov: 10, december: 11, dec: 11
    },

    daysUntil(month, day) {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      let target = new Date(now.getFullYear(), month, day);
      if (target < today) target = new Date(now.getFullYear() + 1, month, day);
      const diffDays = Math.round((target - today) / 86400000);
      return { diffDays, target };
    },

    formatCountdown(label, month, day) {
      const { diffDays, target } = this.daysUntil(month, day);
      const niceDate = target.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      if (diffDays === 0) return `${label} is today (${niceDate})!`;
      if (diffDays === 1) return `${label} is tomorrow (${niceDate})!`;
      return `${label} is on ${niceDate} — that's ${diffDays} days away.`;
    },

    parseExplicitDate(lower) {
      const m1 = lower.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\b/);
      if (m1) return { day: parseInt(m1[1], 10), month: this.months[m1[2]] };
      const m2 = lower.match(/\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s+(\d{1,2})(?:st|nd|rd|th)?\b/);
      if (m2) return { day: parseInt(m2[2], 10), month: this.months[m2[1]] };
      return null;
    }
  };

  /* ------------------------------------------------------------------------
   * 9. ToolRegistry
   * --------------------------------------------------------------------- */
  const ToolRegistry = {
    units: {
      length: { items: { m: { name: 'Meters (m)', factor: 1 }, km: { name: 'Kilometers (km)', factor: 1000 }, cm: { name: 'Centimeters (cm)', factor: 0.01 }, mm: { name: 'Millimeters (mm)', factor: 0.001 }, mi: { name: 'Miles (mi)', factor: 1609.344 }, yd: { name: 'Yards (yd)', factor: 0.9144 }, ft: { name: 'Feet (ft)', factor: 0.3048 }, in: { name: 'Inches (in)', factor: 0.0254 } }, defaults: ['km', 'mi'] },
      weight: { items: { kg: { name: 'Kilograms (kg)', factor: 1 }, g: { name: 'Grams (g)', factor: 0.001 }, mg: { name: 'Milligrams (mg)', factor: 0.000001 }, t: { name: 'Metric Tons (t)', factor: 1000 }, lb: { name: 'Pounds (lb)', factor: 0.45359237 }, oz: { name: 'Ounces (oz)', factor: 0.028349523125 } }, defaults: ['kg', 'lb'] },
      temperature: { items: { c: { name: 'Celsius (°C)' }, f: { name: 'Fahrenheit (°F)' }, k: { name: 'Kelvin (K)' } }, defaults: ['c', 'f'] },
      data: { items: { b: { name: 'Bytes (B)', factor: 1 }, kb: { name: 'Kilobytes (KB)', factor: 1024 }, mb: { name: 'Megabytes (MB)', factor: 1024 ** 2 }, gb: { name: 'Gigabytes (GB)', factor: 1024 ** 3 }, tb: { name: 'Terabytes (TB)', factor: 1024 ** 4 } }, defaults: ['gb', 'mb'] },
      speed: { items: { kmh: { name: 'km/h', factor: 1 / 3.6 }, mph: { name: 'mph', factor: 0.44704 }, ms: { name: 'm/s', factor: 1 }, kt: { name: 'Knots', factor: 0.514444 } }, defaults: ['kmh', 'mph'] },
      time: { items: { s: { name: 'Seconds (s)', factor: 1 }, min: { name: 'Minutes (min)', factor: 60 }, h: { name: 'Hours (h)', factor: 3600 }, d: { name: 'Days (d)', factor: 86400 }, wk: { name: 'Weeks (wk)', factor: 604800 } }, defaults: ['h', 'min'] }
    },
    convertUnit(category, value, from, to) {
      if (!Number.isFinite(value)) return NaN;
      if (category === 'temperature') {
        let c = value;
        if (from === 'f') c = (value - 32) * (5 / 9);
        else if (from === 'k') c = value - 273.15;
        if (to === 'c') return c;
        if (to === 'f') return (c * 9) / 5 + 32;
        if (to === 'k') return c + 273.15;
        return value;
      }
      const g = this.units[category];
      if (!g || !g.items[from] || !g.items[to]) return NaN;
      return (value * g.items[from].factor) / g.items[to].factor;
    },
    resolveUnitAlias(raw) {
      const s = raw.toLowerCase().trim();
      const map = {
        m: ['length', 'm'], meter: ['length', 'm'], meters: ['length', 'm'], km: ['length', 'km'], kilometer: ['length', 'km'], kilometers: ['length', 'km'],
        cm: ['length', 'cm'], mm: ['length', 'mm'], mi: ['length', 'mi'], mile: ['length', 'mi'], miles: ['length', 'mi'],
        yd: ['length', 'yd'], ft: ['length', 'ft'], foot: ['length', 'ft'], feet: ['length', 'ft'], in: ['length', 'in'], inch: ['length', 'in'], inches: ['length', 'in'],
        kg: ['weight', 'kg'], kilo: ['weight', 'kg'], kilos: ['weight', 'kg'], g: ['weight', 'g'], gram: ['weight', 'g'], grams: ['weight', 'g'],
        lb: ['weight', 'lb'], lbs: ['weight', 'lb'], pound: ['weight', 'lb'], pounds: ['weight', 'lb'], oz: ['weight', 'oz'],
        c: ['temperature', 'c'], celsius: ['temperature', 'c'], f: ['temperature', 'f'], fahrenheit: ['temperature', 'f'], k: ['temperature', 'k'], kelvin: ['temperature', 'k'],
        gb: ['data', 'gb'], mb: ['data', 'mb'], kb: ['data', 'kb'], tb: ['data', 'tb'],
        kmh: ['speed', 'kmh'], 'km/h': ['speed', 'kmh'], mph: ['speed', 'mph'],
        s: ['time', 's'], sec: ['time', 's'], seconds: ['time', 's'], min: ['time', 'min'], mins: ['time', 'min'], minutes: ['time', 'min'],
        h: ['time', 'h'], hr: ['time', 'h'], hour: ['time', 'h'], hours: ['time', 'h'], d: ['time', 'd'], day: ['time', 'd'], days: ['time', 'd']
      };
      return map[s] || null;
    }
  };

  /* ------------------------------------------------------------------------
   * 10. Preferences, Memory & Conversations
   * --------------------------------------------------------------------- */
  const Preferences = {
    data: { ...Config.defaultPreferences },
    load() {
      const saved = Storage.read(Config.storageKeys.preferences, {});
      this.data = {
        theme: saved.theme === 'light' ? 'light' : 'dark',
        displayName: typeof saved.displayName === 'string' ? saved.displayName.slice(0, 40) : '',
        enterToSend: saved.enterToSend !== false,
        showTimestamps: saved.showTimestamps === true,
        compactMode: Boolean(saved.compactMode),
        memoryEnabled: saved.memoryEnabled !== false,
        apiEndpoint: typeof saved.apiEndpoint === 'string' ? saved.apiEndpoint.trim().slice(0, 300) : '',
        onlineMode: saved.onlineMode !== false,
        preferredProvider: (saved.preferredProvider === 'groq' || saved.preferredProvider === 'gemini') ? saved.preferredProvider : 'auto'
      };
      this.apply();
    },
    update(patch) {
      this.data = { ...this.data, ...patch };
      Storage.write(Config.storageKeys.preferences, this.data);
      this.apply();
    },
    apply() {
      document.documentElement.setAttribute('data-theme', this.data.theme);
      document.body.classList.toggle('chat-compact', this.data.compactMode);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) themeMeta.setAttribute('content', this.data.theme === 'light' ? '#f5f9f6' : '#06120e');
      document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.themeChoice === this.data.theme);
      });
    }
  };

  const MemoryStore = {
    items: [],
    load() {
      const saved = Storage.read(Config.storageKeys.memory, []);
      this.items = Array.isArray(saved) ? saved.filter((m) => m && typeof m.id === 'string' && typeof m.text === 'string' && m.text.trim()) : [];
    },
    save() { Storage.write(Config.storageKeys.memory, this.items); },
    add(text, category = 'note') {
      const clean = String(text || '').trim().slice(0, 200);
      if (!clean) return null;
      const item = { id: Utils.generateId('mem'), text: clean, category, createdAt: new Date().toISOString() };
      this.items.unshift(item); this.save(); return item;
    },
    update(id, newText) {
      const clean = String(newText || '').trim().slice(0, 200);
      const item = this.items.find((m) => m.id === id);
      if (!item || !clean) return false;
      item.text = clean; item.updatedAt = new Date().toISOString(); this.save(); return true;
    },
    remove(id) { this.items = this.items.filter((m) => m.id !== id); this.save(); },
    removeByIndex(oneBased) {
      if (oneBased < 1 || oneBased > this.items.length) return null;
      const [removed] = this.items.splice(oneBased - 1, 1);
      this.save(); return removed;
    }
  };

  const Conversations = {
    list: [], activeId: null,
    load() {
      const saved = Storage.read(Config.storageKeys.conversations, []);
      if (!Array.isArray(saved)) { this.list = []; return; }
      this.list = saved
        .filter((c) => c && typeof c.id === 'string' && typeof c.title === 'string' && Array.isArray(c.messages))
        .map((c) => ({
          id: c.id, title: c.title || 'New chat',
          createdAt: c.createdAt || new Date().toISOString(),
          updatedAt: c.updatedAt || c.createdAt || new Date().toISOString(),
          titleLocked: Boolean(c.titleLocked),
          autoTitled: Boolean(c.autoTitled),
          pinned: Boolean(c.pinned),
          context: c.context && typeof c.context === 'object' ? c.context : {},
          messages: c.messages.filter((m) => m && typeof m.id === 'string' && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
        }))
        .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || new Date(b.updatedAt) - new Date(a.updatedAt));
    },
    save() { Storage.write(Config.storageKeys.conversations, this.list); },
    generateLocalTitle(rawText = '', hasImages = false) {
      const clean = String(rawText || '').replace(/\s+/g, ' ').trim();
      if (!clean) return hasImages ? 'Image Question' : 'New chat';
      const stripped = clean
        .replace(/^(hey|hi|yo|awe|howzit|hello|bro|bru|my guy|cairo)[\s,!.]*/i, '')
        .replace(/^(i need to|i want to|i wanna|we need to|we should|can you|could you|please|help me|tell me|show me|give me|let's|lets|i'm trying to|im trying to)\s+/i, '')
        .replace(/^(start\s+)?(planning|working on)\s+(to\s+)?/i, '')
        .replace(/[.!?]+$/, '')
        .trim();
      const base = stripped.length >= 3 ? stripped : clean.replace(/[.!?]+$/, '').trim();
      const words = base.split(/\s+/).slice(0, 6);
      const small = new Set(['a', 'an', 'the', 'of', 'for', 'to', 'in', 'on', 'with', 'and', 'or', 'at', 'by']);
      const titled = words.map((w, i) => {
        const lower = w.toLowerCase();
        if (i > 0 && small.has(lower)) return lower;
        if (w.length <= 4 && w === w.toUpperCase() && /^[A-Z0-9]+$/.test(w)) return w;
        return lower.charAt(0).toUpperCase() + lower.slice(1);
      }).join(' ');
      return Utils.truncate(titled || (hasImages ? 'Image Question' : 'New chat'), 42);
    },
    create(firstMessageText = '') {
      const now = new Date().toISOString();
      const convo = { id: Utils.generateId('chat'), title: firstMessageText ? this.generateLocalTitle(firstMessageText) : 'New chat', titleLocked: false, autoTitled: false, createdAt: now, updatedAt: now, context: {}, messages: [] };
      this.list.unshift(convo); this.activeId = convo.id; this.save(); return convo;
    },
    getActive() { return this.list.find((c) => c.id === this.activeId) || null; },
    getById(id) { return this.list.find((c) => c.id === id) || null; },
    addMessage(convoId, role, content, action = null, followUps = null, meta = null) {
      const convo = this.getById(convoId);
      if (!convo) return null;
      const msg = { id: Utils.generateId('msg'), role, content: String(content), timestamp: new Date().toISOString() };
      if (action) msg.action = action;
      if (Array.isArray(followUps) && followUps.length) msg.followUps = followUps;
      if (meta && Array.isArray(meta.attachments) && meta.attachments.length) msg.attachments = meta.attachments;
      if (meta && meta.provider) msg.provider = meta.provider;
      if (meta && meta.grounded) msg.grounded = true;
      if (meta && meta.isError) msg.isError = true;
      convo.messages.push(msg);
      convo.updatedAt = msg.timestamp;
      if (role === 'user' && convo.messages.length === 1 && convo.title === 'New chat') {
        convo.title = this.generateLocalTitle(content, Boolean(meta?.attachments?.length));
      }
      this.list.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || new Date(b.updatedAt) - new Date(a.updatedAt));
      this.save(); return msg;
    },
    rename(id, newTitle) {
      const convo = this.getById(id);
      if (!convo) return false;
      convo.title = Utils.truncate(newTitle, 80); convo.titleLocked = true; convo.updatedAt = new Date().toISOString(); this.save(); return true;
    },
    applyAutoTitle(id, newTitle) {
      const convo = this.getById(id);
      if (!convo || convo.titleLocked) return false;
      const clean = String(newTitle || '').trim();
      if (!clean) return false;
      convo.title = Utils.truncate(clean, 60);
      convo.autoTitled = true;
      this.save();
      return true;
    },
    togglePin(id) {
      const convo = this.getById(id);
      if (!convo) return false;
      convo.pinned = !convo.pinned;
      this.list.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || new Date(b.updatedAt) - new Date(a.updatedAt));
      this.save();
      return convo.pinned;
    },
    removeFrom(convoId, msgId) {
      const convo = this.getById(convoId);
      if (!convo) return false;
      const idx = convo.messages.findIndex((m) => m.id === msgId);
      if (idx === -1) return false;
      convo.messages = convo.messages.slice(0, idx);
      convo.updatedAt = new Date().toISOString();
      this.save();
      return true;
    },
    findRelated(query, activeId) {
      const raw = String(query || '').trim().toLowerCase();
      if (!raw) return [];
      const recallCue = /\b(earlier|before|yesterday|last chat|other chat|previous|we talked|we discussed|remember when|what were we|my .* chat|that chat|same topic)\b/i.test(raw);
      const stop = new Set(['the','and','for','that','this','with','what','when','were','have','from','about','your','just','like','into','want','need','help','tell','know','talked','chat','chats','before','earlier','remember','cairo','bro','bru']);
      const words = raw.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !stop.has(w));
      const others = this.list.filter((c) => c.id !== activeId && c.messages.length > 0);
      if (!others.length) return [];

      const scored = others.map((convo) => {
        const hay = `${convo.title} ${convo.messages.map((m) => m.content).join(' ')}`.toLowerCase();
        let score = 0;
        words.forEach((w) => {
          if (convo.title.toLowerCase().includes(w)) score += 3;
          else if (hay.includes(w)) score += 1;
        });
        return { convo, score };
      }).filter((x) => x.score > 0 || recallCue);

      scored.sort((a, b) => b.score - a.score || new Date(b.convo.updatedAt) - new Date(a.convo.updatedAt));
      return scored.slice(0, 3).map(({ convo }) => {
        const sample = convo.messages.slice(0, 2).map((m) => `${m.role === 'user' ? 'User' : 'Cairo'}: ${m.content.slice(0, 120)}`).join(' | ');
        return { title: convo.title, date: Utils.formatDateTime(convo.updatedAt), snippet: sample };
      });
    },
    remove(id) { this.list = this.list.filter((c) => c.id !== id); if (this.activeId === id) this.activeId = null; this.save(); },
    clearAll() { this.list = []; this.activeId = null; this.save(); }
  };

  /* ------------------------------------------------------------------------
   * 11. CairoEngine — Offline Premium Brain (Intent Scoring + Follow-Up Context)
   * --------------------------------------------------------------------- */
  const CairoEngine = {
    providerAdapter: null,

    registerProvider(adapter) {
      if (adapter && typeof adapter.sendMessage === 'function') this.providerAdapter = adapter;
    },

    normalize(raw) {
      return raw.toLowerCase()
        .replace(/[’‘`]/g, "'")
        .replace(/\bwhats\b/g, "what's")
        .replace(/\bwhos\b/g, "who's")
        .replace(/\bwere\b/g, 'were')
        .replace(/\bwer\b/g, 'where')
        .replace(/\bur\b/g, 'your')
        .replace(/\bu\b/g, 'you')
        .replace(/\bbout\b|\babt\b/g, 'about')
        .replace(/\bsmth\b|\bsth\b/g, 'something')
        .replace(/\bpls\b|\bplz\b/g, 'please')
        .replace(/\btnx\b|\bthx\b|\bty\b/g, 'thanks')
        .replace(/\bhru\b/g, 'how are you')
        .replace(/\bwyd\b/g, 'what are you doing')
        .replace(/\bwsg\b|\bwsup\b/g, 'whats up')
        .replace(/\bidk\b/g, "i don't know")
        .replace(/\bbtw\b|\btbh\b|\bngl\b|\brn\b|\bnvm\b/g, ' ')
        .replace(/[?!.,;:()\[\]{}"“”…]+/g, ' ')
        .replace(/\s+'/g, ' ')
        .replace(/'\s+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    },

    isLocalOnlyCommand(raw, hasImages = false) {
      if (hasImages) return false;
      const n = this.normalize(raw);
      return /\b(battery|charge|charging|power level|how much juice)\b/.test(n) ||
        /^(?:please\s+)?remember(?:\s+that)?\s+/.test(n) ||
        /^(?:delete|remove|forget)\s+note\s+\d+$/.test(n) ||
        /(what do you remember|show my memory|my saved notes|my notes|show notes)/.test(n) ||
        /\b(generate|make|create|give me|new)\b.*\bpassword\b/.test(n) ||
        /\b(flip a coin|coin flip|heads or tails|toss a coin|roll a dice|roll a die|dice roll|roll dice)\b/.test(n);
    },

    getRecentAssistantReply(conversation) {
      const msgs = conversation?.messages || [];
      for (let i = msgs.length - 1; i >= 0; i -= 1) {
        if (msgs[i].role === 'assistant') return msgs[i].content;
      }
      return '';
    },

    recallPastChats(query, currentConvoId) {
      const stop = new Set(['remember', 'about', 'talking', 'talked', 'chat', 'when', 'what', 'did', 'that', 'last', 'time', 'we', 'the', 'a', 'an', 'earlier', 'conversation', 'past']);
      const terms = this.normalize(query).split(' ').filter((w) => w.length >= 2 && !stop.has(w));
      if (!terms.length) return [];
      return Conversations.list
        .filter((c) => c.id !== currentConvoId && c.messages.length)
        .map((c) => {
          const hay = `${c.title} ${c.messages.map((m) => m.content).join(' ')}`.toLowerCase();
          const score = terms.reduce((sum, t) => sum + (hay.includes(t) ? 1 : 0), 0);
          return { convo: c, score };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score || new Date(b.convo.updatedAt) - new Date(a.convo.updatedAt))
        .slice(0, 3);
    },

    async respond(userText, conversation, images = []) {
      const hasImages = Array.isArray(images) && images.length > 0;
      if (this.providerAdapter && !this.isLocalOnlyCommand(userText, hasImages)) {
        try {
          const res = await this.providerAdapter.sendMessage({
            input: userText,
            history: conversation ? conversation.messages : [],
            preferences: Preferences.data,
            memory: Preferences.data.memoryEnabled ? MemoryStore.items : [],
            images
          });
          if (res && (typeof res === 'string' ? res.trim() : (res.text && res.text.trim()))) {
            return typeof res === 'string' ? { text: res.trim() } : res;
          }
          if (hasImages) {
            return { text: "Image analysis isn't available right now — check your AI Connection in Settings and make sure you're online." };
          }
        } catch (err) {
          if (err?.name === 'AbortError') {
            return { text: 'Stopped.', stopped: true };
          }
          console.warn('[Cairo LiveProvider error]', err?.message || err);
          if (Preferences.data?.onlineMode && LiveProvider.cleanUrl(Preferences.data?.apiEndpoint)) {
            return {
              text: err?.message ? `Couldn't reach live Cairo right now (${err.message}).` : "Couldn't reach live Cairo right now — check your connection and try again.",
              isError: true
            };
          }
        }
      } else if (hasImages) {
        return { text: "Image analysis requires an active online AI Connection in Settings." };
      }

      await new Promise((resolve) => window.setTimeout(resolve, 320));
      return this.processLocal(userText, conversation);
    },

    async processLocal(input, conversation) {
      const text = input.trim();
      const norm = this.normalize(text);
      const name = Preferences.data.displayName ? ` ${Preferences.data.displayName}` : '';
      const ctx = conversation ? (conversation.context = conversation.context || {}) : {};

      // Calling Cairo alone ("Cairo", "Cairo?")
      if (/^cairo$/i.test(norm)) {
        return { text: Utils.pick([`Yeah${name}, I'm here — what's up?`, `Yo${name}! Listening.`, `Hey${name}, what do you need?`], 'namecall') };
      }

      // Optional greeting prefix stripped so requests inside aren't swallowed
      const greetPrefixRe = /^(?:hi|hey|hello|yo|howzit|awe|sho|hola|bonjour|salut|ol[aá]|hallo|sawubona|good\s+(?:morning|afternoon|evening))(?:\s+cairo)?[\s,!.]+/i;
      const hadGreeting = greetPrefixRe.test(text);
      const body = text.replace(greetPrefixRe, '').trim() || text;
      const bodyNorm = this.normalize(body);
      const greetLead = hadGreeting ? `Hey${name}! ` : '';

      // 1. Follow-up math ("plus 10", "minus 5", "double that", "half of that", "divide by 2")
      if (typeof ctx.lastResult === 'number') {
        const fuOp = bodyNorm.match(/^(plus|add|\+|minus|subtract|-|times|multiply by|\*|divide by|divided by|\/)\s*(-?\d+(?:\.\d+)?)$/);
        if (fuOp) {
          const op = fuOp[1], n = parseFloat(fuOp[2]);
          let next = ctx.lastResult;
          if (/plus|add|\+/.test(op)) next += n;
          else if (/minus|subtract|-/.test(op)) next -= n;
          else if (/times|multiply|\*/.test(op)) next *= n;
          else { if (n === 0) return { text: "Can't divide by zero." }; next /= n; }
          const prev = ctx.lastResult;
          ctx.lastResult = next;
          return { text: `${Utils.formatNumber(prev)} ${op} ${n} = ${Utils.formatNumber(next, 8)}`, action: { label: 'Calculator', tool: 'calculator' } };
        }
        if (/^(double that|double it|x2|times 2)$/.test(bodyNorm)) {
          const next = ctx.lastResult * 2;
          ctx.lastResult = next;
          return { text: `Double that is ${Utils.formatNumber(next, 8)}.`, action: { label: 'Calculator', tool: 'calculator' } };
        }
        if (/^(half that|half of that|halve it|half it)$/.test(bodyNorm)) {
          const next = ctx.lastResult / 2;
          ctx.lastResult = next;
          return { text: `Half of that is ${Utils.formatNumber(next, 8)}.`, action: { label: 'Calculator', tool: 'calculator' } };
        }
      }

      // 2. Follow-up on studio / creator topic
      if (ctx.lastTopic === 'studio' && /\b(who (made|built|created|owns|founded|runs) it|whose (company|studio|app)|owner|founder|his name|her name|who's behind it|who is behind it|name of the owner|who is the owner)\b/.test(bodyNorm)) {
        ctx.lastTopic = 'creator';
        return {
          text: `${Config.studio} was founded by ${Config.creator}, a self-made web developer who created ${Config.platform} and me (Cairo).`,
          followUps: ['What does he do?', 'About K-Intelligence']
        };
      }
      if (ctx.lastTopic === 'creator' && /\b(what does he do|tell me more|more about him|is he a developer|does he own|his company|what else|tell me about him)\b/.test(bodyNorm)) {
        return {
          text: `${Config.creator} is a self-made web developer focused on building clean, practical web apps and tools — ${Config.studio} is his studio, and ${Config.platform} is the platform he's building, starting with me (Cairo).`,
          followUps: ['About K-Intelligence', 'What can you do?']
        };
      }
      if (ctx.lastTopic === 'holiday' && /^(and\s+)?(what about\s+)?new year'?s?\??$/.test(bodyNorm)) {
        return { text: DateIntelligence.formatCountdown("New Year's Day", 0, 1), action: { label: 'Date & Time', tool: 'datetime' } };
      }

      // 3. Battery status (Chrome/Android Battery Status API)
      if (/\b(battery|charge|charging|power level|how much juice)\b/.test(bodyNorm)) {
        if (typeof navigator.getBattery === 'function') {
          try {
            const battery = await navigator.getBattery();
            const pct = Math.round(battery.level * 100);
            const charging = battery.charging ? 'and currently charging' : 'and not charging';
            const bolt = battery.charging ? '⚡ ' : '';
            return { text: `${greetLead}${bolt}Your battery is at ${pct}% ${charging}.` };
          } catch (_) { /* fall through */ }
        }
        return { text: `${greetLead}This browser doesn't share battery info with web apps, so I can't read your percentage here.` };
      }

      // 4. Local memory save / recall / delete
      const rememberMatch = body.match(/^(?:please\s+)?remember(?:\s+that)?\s+(.+)/i);
      if (rememberMatch) {
        const note = rememberMatch[1].replace(/[.?!]+$/, '').trim();
        if (note.length >= 2) {
          MemoryStore.add(note, 'note'); Views.renderMemory();
          return { text: `${greetLead}Got it — saved "${note}" to your notes.` };
        }
      }
      const forgetMatch = bodyNorm.match(/^(?:delete|remove|forget)\s+note\s+(\d+)$/);
      if (forgetMatch) {
        const removed = MemoryStore.removeByIndex(parseInt(forgetMatch[1], 10));
        Views.renderMemory();
        return { text: removed ? `Removed note: "${removed.text}".` : `I couldn't find note #${forgetMatch[1]}.` };
      }
      if (/(what do you remember|show my memory|my saved notes|my notes|show notes)/.test(bodyNorm)) {
        if (!MemoryStore.items.length) return { text: `Nothing saved yet${name}. Say "remember that ..." anytime.` };
        return { text: MemoryStore.items.map((m, i) => `${i + 1}. ${m.text}`).join('\n') };
      }

      // 5. Mini-powers: Password generator, Coin flip, Dice roll, Random number
      if (/\b(generate|make|create|give me|new)\b.*\bpassword\b|\bpassword\b.*\b(generator|please)\b/.test(bodyNorm)) {
        const lenMatch = bodyNorm.match(/\b(\d{1,2})\s*(?:char|character|digit|letter)/);
        const len = lenMatch ? parseInt(lenMatch[1], 10) : 14;
        return { text: `Here's a strong random password:\n${Utils.generatePassword(len)}` };
      }
      if (/\b(flip a coin|coin flip|heads or tails|toss a coin)\b/.test(bodyNorm)) {
        return { text: `🪙 ${Math.random() < 0.5 ? 'Heads' : 'Tails'}!` };
      }
      if (/\b(roll a dice|roll a die|dice roll|roll dice)\b/.test(bodyNorm)) {
        return { text: `🎲 You rolled a ${Math.floor(Math.random() * 6) + 1}!` };
      }
      const randMatch = bodyNorm.match(/\b(?:random|pick a)\s+number\s+(?:between|from)\s+(-?\d+)\s+(?:to|and)\s+(-?\d+)/);
      if (randMatch) {
        const lo = Math.min(parseInt(randMatch[1], 10), parseInt(randMatch[2], 10));
        const hi = Math.max(parseInt(randMatch[1], 10), parseInt(randMatch[2], 10));
        return { text: `Picking between ${lo} and ${hi}… **${Math.floor(Math.random() * (hi - lo + 1)) + lo}**.` .replace(/\*\*/g, '') };
      }

      // 6. Two-step reveal: K-Apps Studio / K-Intelligence FIRST -> Sibonelo Kheswa ONLY when owner/founder is asked
      if (/\b(sibonelo|kheswa)\b/.test(bodyNorm) && !/\b(hi|hey)\b/.test(bodyNorm.replace(/\b(sibonelo|kheswa)\b/g, ''))) {
        ctx.lastTopic = 'creator';
        return {
          text: `${Config.creator} is a self-made web developer who founded ${Config.studio} and created ${Config.platform} — with me, Cairo, as his first personal assistant on the platform.`,
          followUps: ['What does he do?', 'About K-Intelligence']
        };
      }
      if (/\b(who (owns|founded|started|runs|made|built|created|is behind|s behind) (k-apps|k apps|kapps|the studio|the company|your company|this company)|owner of|founder of|who'?s the (owner|founder|ceo|boss)|who is the (owner|founder|ceo|boss)|name of the (owner|founder|creator|developer)|the person behind|real person behind|human behind)\b/.test(bodyNorm)) {
        ctx.lastTopic = 'creator';
        return {
          text: Utils.pick([
            `${Config.studio} was founded by ${Config.creator}, a self-made web developer who also created ${Config.platform} and me (Cairo).`,
            `The owner behind ${Config.studio} and ${Config.platform} is ${Config.creator} — a self-made web developer.`
          ], 'owner'),
          followUps: ['What does he do?', 'About K-Intelligence']
        };
      }
      if (/\b(who (made|built|created|coded|developed|owns|designed)|your (creator|maker|founder|developer|boss|owner)|behind (you|cairo)|whose (app|ai|bot)|made you|built you|created you)\b/.test(bodyNorm)) {
        ctx.lastTopic = 'studio';
        return {
          text: Utils.pick([
            `I was built by ${Config.studio}, on the ${Config.platform} platform.`,
            `I'm created by ${Config.studio} as part of ${Config.platform} — built to feel natural, fast, and genuinely useful.`
          ], 'studio'),
          followUps: ['Who owns K-Apps Studio?', 'About K-Intelligence']
        };
      }
      if (/\b(k-apps|k apps|kapps)\b/.test(bodyNorm)) {
        ctx.lastTopic = 'studio';
        return {
          text: `${Config.studio} is the studio behind ${Config.platform} and Cairo, building clean, fast, and genuinely useful AI experiences.`,
          followUps: ['Who owns K-Apps Studio?', 'What can you do?']
        };
      }
      if (/\b(k-intelligence|k intelligence|what is cairo|why (did he|were you) (build|built|made))\b/.test(bodyNorm)) {
        ctx.lastTopic = 'studio';
        return {
          text: `${Config.platform} is the AI platform built by ${Config.studio}. I'm Cairo — its first assistant, designed to feel natural and stay fast.`,
          followUps: ['Who owns K-Apps Studio?', 'What can you do?']
        };
      }
      if (/\b(is (this|cairo) free|does it cost|track my data|privacy|safe to use|store my data)\b/.test(bodyNorm)) {
        return {
          text: `Cairo v1.0 is completely free and private — your chats, notes, and settings stay right in your browser. Nothing is sent anywhere.`
        };
      }
      if (/\b(will you get smarter|go online|connect to internet|phase two|future updates)\b/.test(bodyNorm)) {
        return {
          text: `I'm constantly growing and improving with new features and capabilities from ${Config.studio}.`
        };
      }

      // 7. Capabilities ("What can you do?", "Cool, what can you currently do?")
      if (/\b(what can you (currently )?do|what u got|what do you do|your features|capabilities|help me|how can you help)\b/.test(bodyNorm)) {
        return {
          text: `Right now in Offline Premium, I can solve quick & word math, convert units, calculate percentages, split bills, check your battery & device time, track holidays/countdowns, generate passwords, flip coins, save notes, and chat casually. Open the menu for the full Tools panel anytime!`,
          followUps: ['Who made you?', "What's my battery?", 'Generate a password']
        };
      }

      // 8. Live-only requests (honest, crisp one-liners)
      if (/\b(weather|forecast|temperature outside|raining|rain today)\b/.test(bodyNorm)) {
        return { text: `${greetLead}I can't check live weather while offline — try again once online features are active.` };
      }
      if (/\b(latest news|news today|score of|who won|stock price|bitcoin price|exchange rate)\b/.test(bodyNorm)) {
        return { text: `${greetLead}I can't fetch live updates like news or prices while offline.` };
      }

      // 9. Date, holiday info & countdowns ("When is 1 January", "What is new year", "Plans on Christmas?")
      if (/\b(plans (on|for) christmas|what are you doing for christmas|merry christmas)\b/.test(bodyNorm)) {
        ctx.lastTopic = 'holiday';
        return { text: Utils.pick([`Probably just chilling inside your browser waiting to help out 😄 How about you?`, `Keeping things smooth here at K-Intelligence! Got any good plans?`], 'xmas') };
      }
      const explicitDate = DateIntelligence.parseExplicitDate(bodyNorm);
      if (explicitDate && /\b(when is|how many days|days until|countdown|till|until)\b/.test(bodyNorm)) {
        ctx.lastTopic = 'holiday';
        const pretty = new Date(new Date().getFullYear(), explicitDate.month, explicitDate.day).toLocaleDateString([], { day: 'numeric', month: 'long' });
        return { text: DateIntelligence.formatCountdown(pretty, explicitDate.month, explicitDate.day), action: { label: 'Date & Time', tool: 'datetime' } };
      }
      for (const h of DateIntelligence.holidays) {
        if (bodyNorm.includes(h.key)) {
          ctx.lastTopic = 'holiday';
          if (/\b(when|days|countdown|till|until|how long)\b/.test(bodyNorm)) {
            return { text: DateIntelligence.formatCountdown(h.name, h.month, h.day), action: { label: 'Date & Time', tool: 'datetime' } };
          }
          return { text: `${h.about} ${DateIntelligence.formatCountdown(h.name, h.month, h.day)}`, action: { label: 'Date & Time', tool: 'datetime' } };
        }
      }

      // 10. Percentage ("15% of 2,450")
      const pctOfMatch = body.match(/(-?\d+(?:[.,]\d+)?)\s*%\s*of\s*(-?\d+(?:[.,]\d+)?)/i);
      if (pctOfMatch) {
        const pct = parseFloat(pctOfMatch[1].replace(/,/g, '')), val = parseFloat(pctOfMatch[2].replace(/,/g, ''));
        const res = (pct / 100) * val;
        ctx.lastResult = res;
        return { text: `${greetLead}${Utils.formatNumber(pct)}% of ${Utils.formatNumber(val)} is ${Utils.formatNumber(res)}.`, action: { label: 'Percentage tool', tool: 'percentage' } };
      }

      // 11. Unit conversion ("convert 25km to miles", "25 c to f")
      const unitMatch = body.match(/(?:convert\s+)?(-?\d+(?:\.\d+)?)\s*([a-z/]+)\s+(?:to|in|into)\s+([a-z/]+)/i);
      if (unitMatch) {
        const val = parseFloat(unitMatch[1]);
        const fromAlias = ToolRegistry.resolveUnitAlias(unitMatch[2]);
        const toAlias = ToolRegistry.resolveUnitAlias(unitMatch[3]);
        if (fromAlias && toAlias && fromAlias[0] === toAlias[0]) {
          const out = ToolRegistry.convertUnit(fromAlias[0], val, fromAlias[1], toAlias[1]);
          if (Number.isFinite(out)) {
            ctx.lastResult = out;
            return { text: `${greetLead}${Utils.formatNumber(val)} ${unitMatch[2]} = ${Utils.formatNumber(out, 4)} ${unitMatch[3]}.`, action: { label: 'Unit converter', tool: 'units' } };
          }
        }
      }

      // 12. WordMathSolver (story problems, verbal math, % off, split)
      const wordResult = WordMathSolver.solve(body);
      if (wordResult) {
        if (typeof wordResult.result === 'number') ctx.lastResult = wordResult.result;
        return { text: `${greetLead}${wordResult.text}`, action: { label: 'Calculator', tool: 'calculator' } };
      }

      // 13. Inline arithmetic ("1+1", "whats 2+1", "Hi Cairo, whats 1+1")
      const unwrapped = body
        .replace(/^(?:can\s+you\s+|could\s+you\s+|please\s+|tell\s+me\s+)?/i, '')
        .replace(/^(?:what(?:'s|s|\s+is|\s+are)|how\s+much\s+is|calculate|compute|solve|evaluate|work\s+out|calc)\s+/i, '')
        .replace(/[?=.,!]+$/g, '')
        .trim();
      const mathCandidate = (unwrapped && /^[0-9(\-+][0-9+\-*/().%\s,×÷−]*$/.test(unwrapped) && /[+\-*/×÷%]/.test(unwrapped))
        ? unwrapped
        : (body.match(/(\(?-?\d+(?:[.,]\d+)?(?:\s*[+\-*/×÷%]\s*\(?\s*-?\d+(?:[.,]\d+)?\)?)+)/)?.[1] || '');
      if (mathCandidate && /[0-9]/.test(mathCandidate) && /[+\-*/×÷%]/.test(mathCandidate)) {
        try {
          const expr = mathCandidate.trim();
          const result = SafeMath.evaluate(expr);
          ctx.lastResult = result;
          return { text: `${greetLead}${expr} = ${Utils.formatNumber(result, 8)}`, action: { label: 'Calculator', tool: 'calculator' } };
        } catch (err) {
          return { text: `${greetLead}Couldn't calculate that: ${err.message}.` };
        }
      }

      // 14. Device Time & Date
      if (/\b(what(?:'s| is) the time|current time|what time is it|time please)\b/.test(bodyNorm)) {
        const now = new Date();
        return { text: `${greetLead}It's ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`, action: { label: 'Date & Time', tool: 'datetime' } };
      }
      if (/\b(what(?:'s| is) (?:the |today's |todays )?date|today's date|todays date|what day is it)\b/.test(bodyNorm)) {
        const now = new Date();
        return { text: `${greetLead}Today is ${now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.`, action: { label: 'Date & Time', tool: 'datetime' } };
      }

      // 15. Slang & Multi-Language Casual Replies
      if (/\b(gwan|wagwan|whagwan)\b/.test(norm)) {
        return { text: Utils.pick([`All good${name}! What's going on with you?`, `Blessed${name}, chilling right here. What's good?`, `Yo! Calm this side — what are we getting into?`], 'gwan') };
      }
      if (/\b(howzit|awe|heita|sharp|sho)\b/.test(norm)) {
        return { text: Utils.pick([`Howzit${name}! All good this side, what's up?`, `Awe${name}! Sharp sharp — how's your day going?`, `Hey${name}! Good to hear from you.`], 'sa') };
      }
      if (/\b(sawubona|sanibonani|molo|dumela)\b/.test(norm)) {
        return { text: Utils.pick([`Yebo${name}! How's it going today?`, `Sawubona${name}! Good to see you here.`], 'zu') };
      }
      if (/\b(hola|que tal|qué tal|como estas|cómo estás|buenos dias|buenos días|buenas)\b/.test(norm)) {
        return { text: Utils.pick([`¡Hola${name}! Todo bien por aquí — ¿y tú qué tal?`, `¡Hey${name}! ¿En qué te ayudo hoy?`, `¡Qué tal${name}! Listo cuando necesites.`], 'es') };
      }
      if (/\b(gracias|muchas gracias)\b/.test(norm)) return { text: Utils.pick(['¡De nada!', 'Con gusto 😊'], 'es-thx') };
      if (/\b(adi[oó]s|hasta luego|chao)\b/.test(norm)) return { text: Utils.pick(['¡Nos vemos!', '¡Cuídate!'], 'es-bye') };
      if (/\b(bonjour|salut|ça va|ca va|bonsoir)\b/.test(norm)) {
        return { text: Utils.pick([`Salut${name} ! Ça va bien, et toi ?`, `Bonjour${name} ! Comment puis-je t'aider ?`], 'fr') };
      }
      if (/\b(merci)\b/.test(norm)) return { text: Utils.pick(['Avec plaisir !', 'De rien !'], 'fr-thx') };
      if (/\b(ol[aá]|oi|tudo bem|bom dia|boa tarde)\b/.test(norm)) {
        return { text: Utils.pick([`Olá${name}! Tudo ótimo por aqui, e você?`, `Oi${name}! Como posso ajudar?`], 'pt') };
      }
      if (/\b(hallo|guten tag|wie geht)\b/.test(norm)) {
        return { text: Utils.pick([`Hallo${name}! Alles gut hier — wie läuft's bei dir?`, `Hey${name}! Womit kann ich helfen?`], 'de') };
      }
      if (/\b(danke)\b/.test(norm)) return { text: 'Gerne!' };

      // 16. Everyday English banter, mood replies, help prompts, identity & jokes
      if (/\b(what(?:'s| is)?\s+up|wassup|what's good|whats good|sup)\b/.test(norm)) {
        return { text: Utils.pick([`Not much${name}, just hanging out. What's up with you?`, `All good here${name}! What's going on today?`, `Pretty chill this side. How's your day looking?`], 'sup') };
      }
      if (/\b(how are you|how's it going|hows it going|how you doing)\b/.test(norm)) {
        return { text: Utils.pick([`Doing great${name}, thanks for asking! How about you?`, `Running smoothly over here. How's everything on your end?`], 'how') };
      }
      if (/^(?:are\s+)?(?:you|ya)\s+(?:good|alright|ok|okay|fine|cool|well|straight)(?:\s+(?:man|bro|dude|cairo|fam))?[?.!]*$/.test(bodyNorm)) {
        return { text: Utils.pick([`Yeah, all good${name}! What about you?`, `Solid this side${name} — how are you doing?`, `All good here! Anything you need help with?`], 'ugood') };
      }
      if (/\b(i have a question|got a question|quick question|can i ask(?: you)?(?: something)?|may i ask|want to ask you)\b/.test(bodyNorm)) {
        return { text: Utils.pick([`Go ahead${name}, I'm listening!`, `Sure — hit me with it.`, `Ask away! I'll do my best offline.`], 'question') };
      }
      if (/^(?:help|i need help|need help|can you help(?: me)?|could you help(?: me)?|help me out)[?.!]*$/.test(bodyNorm)) {
        return {
          text: `I'm here${name}! Right now I can solve quick & word math, convert units, calculate percentages, check your battery & device time, track holidays, generate passwords, flip coins, save notes, and chat.`,
          followUps: ['What can you do?', "What's my battery?", 'Generate a password']
        };
      }
      if (/^(?:i'?m|i am|im|doing|feeling)\s+(?:very\s+|pretty\s+|really\s+)?(?:good|great|fine|well|okay|ok|alright|awesome|amazing|blessed|fantastic|solid|sharp|cool)(?:\s+(?:man|bro|dude|fam|thanks|thank you|cairo|too|myself))?[?.!]*$/.test(bodyNorm) ||
          /^(?:all good|pretty good|not bad|good thanks|great thanks|same here|still good)(?:\s+(?:man|bro|dude|fam|thanks|cairo))?[?.!]*$/.test(bodyNorm)) {
        return { text: Utils.pick([`Glad to hear it${name}! What's on your mind?`, `Love to hear that${name}. Anything I can help you with today?`, `Nice! Let me know if you need quick math, notes, or anything else.`], 'mood-good') };
      }
      if (/^(?:i'?m|i am|im|feeling)\s+(?:really\s+|so\s+|a bit\s+)?(?:tired|exhausted|sleepy|stressed|sad|down|overwhelmed|busy|sick)(?:\s+(?:man|bro|dude|fam|today|right now))?[?.!]*$/.test(bodyNorm) ||
          /^(?:not great|not too good|long day|rough day)[?.!]*$/.test(bodyNorm)) {
        return { text: Utils.pick([`Sounds like a lot${name} — take a breather if you can. Need me to take something quick off your plate?`, `Hope things ease up soon${name}. I'm right here if you need a hand or a distraction.`], 'mood-low') };
      }
      if (/^(?:cool|nice|awesome|dope|fire|sick|bet|got it|makes sense|okay|ok|alright|fair|true|facts|real|for real|fr|lol|haha+|lmao|hehe+)[?.!]*$/.test(bodyNorm)) {
        return { text: Utils.pick([`Gotcha!`, `For sure.`, `Sounds good${name}.`, `Anytime you're ready.`], 'ack') };
      }
      if (/^(hi|hey|hello|yo|heyy+|good morning|good afternoon|good evening)\b/.test(norm)) {
        return { text: Utils.pick([`Hey${name}! What's on your mind?`, `Yo${name}, good to see you.`, `Hi${name}! How's it going?`], 'greet') };
      }
      if (/\b(thank you|thanks|appreciate it)\b/.test(norm)) return { text: Utils.pick(['Anytime!', 'No problem at all.', 'Glad to help.'], 'thx') };
      if (/\b(bye|goodbye|see ya|cya|later|good night|goodnight|gn)\b/.test(norm)) return { text: Utils.pick([`Catch you later${name}!`, `Take care${name}.`, 'See you soon!'], 'bye') };
      if (/\b(who are you|who'?s cairo|who is cairo|what's your name|your name)\b/.test(norm)) {
        ctx.lastTopic = 'studio';
        return {
          text: `I'm Cairo, built by ${Config.studio} on the ${Config.platform} platform. Still growing, already handy for quick math, conversions, battery checks, dates, notes, and chat.`,
          followUps: ['Who owns K-Apps Studio?', 'What can you do?']
        };
      }
      if (/\b(tell me a joke|make me laugh|joke)\b/.test(norm)) {
        return { text: Utils.pick([
          `Why do programmers prefer dark mode? Because light attracts bugs.`,
          `I told my laptop I needed a break, and it immediately froze.`,
          `Why did the math book look so sad? Too many problems.`,
          `What do you call fake spaghetti? An impasta.`
        ], 'joke') };
      }
      if (/\b(riddle|brain teaser)\b/.test(norm)) {
        return { text: Utils.pick([
          `What has keys that can't open locks? — A keyboard.`,
          `What gets wetter the more it dries? — A towel.`,
          `What has hands, but can't clap? — A clock.`
        ], 'riddle') };
      }
      if (/\b(bored|nothing much|chilling|just vibing)\b/.test(norm)) {
        return { text: Utils.pick([`Fair enough — want a quick joke, a riddle, or a coin flip?`, `Sometimes a chill day is the best kind.`], 'bored'), followUps: ['Tell me a joke', 'Give me a riddle'] };
      }

      // 16b. Last-reply & cross-chat offline recall
      if (/\b(what did you (just )?say|translate that|in english|what does that mean)\b/.test(bodyNorm)) {
        const prev = this.getRecentAssistantReply(conversation);
        return {
          text: prev
            ? `Last thing I said was: "${Utils.truncate(prev, 260)}"`
            : `I don't see an earlier reply in this chat yet.`
        };
      }
      if (/\b(remember (when|the time)|we talked about|past chat|earlier conversation)\b/.test(bodyNorm)) {
        const hits = this.recallPastChats(body, conversation?.id);
        if (hits.length) {
          const lines = hits.map(({ convo }) => {
            const snippet = Utils.truncate(convo.messages[convo.messages.length - 1]?.content || '', 80);
            return `• ${convo.title} (${Utils.formatDateTime(convo.updatedAt)}): ${snippet}`;
          });
          return { text: `Found these saved chats:\n${lines.join('\n')}` };
        }
      }

      // 17. Clean, non-repeating honest fallback
      return {
        text: Utils.pick([
          `I'm not sure on that one offline — anything quick I can calculate, check, or save?`,
          `Can't answer that one without internet yet, sorry.`,
          `That's outside my offline brain for now — I'm sharpest with math, dates, conversions, battery checks, and notes.`
        ], 'fallback')
      };
    }
  };

  /* ------------------------------------------------------------------------
   * 12. Navigation
   * --------------------------------------------------------------------- */
  const Navigation = {
    currentView: 'home', sidebar: null, backdrop: null,
    init() {
      this.sidebar = document.getElementById('sidebar');
      this.backdrop = document.getElementById('sidebar-backdrop');
      document.getElementById('menu-btn')?.addEventListener('click', () => this.openSidebar());
      document.getElementById('sidebar-close-btn')?.addEventListener('click', () => this.closeSidebar());
      this.backdrop?.addEventListener('click', () => this.closeSidebar());
      document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
        btn.addEventListener('click', () => { this.go(btn.dataset.view); this.closeSidebar(); });
      });
      document.querySelectorAll('[data-view-trigger]').forEach((btn) => {
        btn.addEventListener('click', () => { this.go(btn.dataset.viewTrigger); this.closeSidebar(); });
      });
      document.getElementById('brand-home-btn')?.addEventListener('click', () => { this.go('home'); this.closeSidebar(); });
      document.getElementById('topbar-title-btn')?.addEventListener('click', () => { if (this.currentView !== 'chat') this.go('home'); });
    },
    openSidebar() { this.sidebar?.classList.add('is-open'); this.backdrop?.classList.add('is-open'); },
    closeSidebar() { this.sidebar?.classList.remove('is-open'); this.backdrop?.classList.remove('is-open'); },
    go(viewName) {
      this.currentView = viewName;
      document.querySelectorAll('.view').forEach((v) => v.classList.remove('is-active'));
      document.getElementById(`view-${viewName}`)?.classList.add('is-active');
      document.querySelectorAll('.nav-item[data-view]').forEach((btn) => btn.classList.toggle('is-active', btn.dataset.view === viewName));
      const titleEl = document.getElementById('topbar-title');
      const renameBtn = document.getElementById('topbar-rename-btn');
      if (renameBtn) renameBtn.hidden = viewName !== 'chat' || !Conversations.getActive();
      if (viewName === 'home') { if (titleEl) titleEl.textContent = 'Cairo'; Views.renderHomeGreeting(); }
      else if (viewName === 'chat') { const a = Conversations.getActive(); if (titleEl) titleEl.textContent = a ? a.title : 'Cairo'; Views.renderChat(); }
      else if (viewName === 'history') { if (titleEl) titleEl.textContent = 'Chat History'; Views.renderHistory(); }
      else if (viewName === 'tools') { if (titleEl) titleEl.textContent = 'Tools'; }
      else if (viewName === 'settings') { if (titleEl) titleEl.textContent = 'Settings'; Views.renderSettings(); }
      else if (viewName === 'about') { if (titleEl) titleEl.textContent = 'About'; }
    }
  };

  /* ------------------------------------------------------------------------
   * 13. Views
   * --------------------------------------------------------------------- */
  const Views = {
    isSending: false,

    renderSidebar() {
      const badge = document.getElementById('history-count-badge');
      if (badge) badge.textContent = String(Conversations.list.length);
      const container = document.getElementById('sidebar-recent-list');
      if (!container) return;
      container.innerHTML = '';
      if (!Conversations.list.length) {
        const p = document.createElement('p'); p.className = 'recent-empty'; p.textContent = 'No chats yet.'; container.appendChild(p); return;
      }
      Conversations.list.slice(0, 10).forEach((convo) => {
        const btn = document.createElement('button'); btn.type = 'button';
        const row = document.createElement('div'); row.className = 'recent-item-row';
        btn.className = `recent-item${Conversations.activeId === convo.id && Navigation.currentView === 'chat' ? ' is-active' : ''}`;
        btn.textContent = (convo.pinned ? '📌 ' : '') + convo.title; btn.title = convo.title;
        btn.addEventListener('click', () => { Conversations.activeId = convo.id; Navigation.go('chat'); Navigation.closeSidebar(); this.renderSidebar(); });
        const pinBtn = document.createElement('button');
        pinBtn.type = 'button'; pinBtn.className = `icon-btn pin-btn${convo.pinned ? ' is-pinned' : ''}`;
        pinBtn.title = convo.pinned ? 'Unpin chat' : 'Pin chat';
        pinBtn.setAttribute('aria-label', pinBtn.title);
        pinBtn.textContent = convo.pinned ? '★' : '☆';
        pinBtn.addEventListener('click', (e) => { e.stopPropagation(); Conversations.togglePin(convo.id); this.renderSidebar(); if (Navigation.currentView === 'history') this.renderHistory(); });
        row.appendChild(btn); row.appendChild(pinBtn);
        container.appendChild(row);
      });
    },

    renderHomeGreeting() {
      const el = document.getElementById('home-greeting-title');
      if (!el) return;
      const hour = new Date().getHours();
      const name = Preferences.data.displayName;
      if (name) {
        el.textContent = `${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}, ${name}.`;
      } else {
        el.textContent = hour < 12 ? 'Morning — what can I help with?' : hour < 18 ? 'What can I help with?' : 'Good evening — what’s on your mind?';
      }
    },

    renderChat() {
      const listEl = document.getElementById('messages-list');
      const scrollEl = document.getElementById('messages-scroll');
      if (!listEl) return;
      listEl.innerHTML = '';
      const convo = Conversations.getActive();
      if (!convo || !convo.messages.length) return;

      convo.messages.forEach((msg) => {
        const row = document.createElement('div');
        row.className = `msg-row is-${msg.role}`;
        if (msg.role === 'assistant') {
          const avatar = document.createElement('span');
          avatar.className = 'avatar-cairo'; avatar.setAttribute('aria-hidden', 'true');
          avatar.innerHTML = '<svg viewBox="0 0 36 28" width="16" height="12" fill="none"><rect x="2" y="10" width="4" height="8" rx="2" fill="currentColor"/><rect x="9" y="5" width="4" height="18" rx="2" fill="currentColor"/><rect x="16" y="2" width="4" height="24" rx="2" fill="currentColor"/><rect x="23" y="6" width="4" height="16" rx="2" fill="currentColor"/><rect x="30" y="10" width="4" height="8" rx="2" fill="currentColor"/></svg>';
          row.appendChild(avatar);
        }

        const wrap = document.createElement('div'); wrap.className = 'msg-bubble-wrap';
        if (msg.role === 'user' && Array.isArray(msg.attachments) && msg.attachments.length) {
          const attGrid = document.createElement('div'); attGrid.className = 'msg-attachments';
          msg.attachments.forEach((att) => {
            if (!att || !att.previewUrl) return;
            const img = document.createElement('img');
            img.className = 'msg-attach-img';
            img.src = att.previewUrl;
            img.alt = att.name || 'Attached image';
            img.classList.add('msg-thumb');
            img.addEventListener('click', () => Lightbox.open((att.id && SessionImages.get(att.id)) || att.previewUrl, img.alt));
            attGrid.appendChild(img);
          });
          if (attGrid.childNodes.length) wrap.appendChild(attGrid);
        }
        const hasText = Boolean(String(msg.content || '').trim());
        if (hasText || msg.role === 'assistant') {
          const bubble = document.createElement('div');
          bubble.className = msg.role === 'assistant' ? 'msg-bubble is-md' : 'msg-bubble';
          if (msg.role === 'assistant') {
            if (msg.isError) {
              const errWrap = document.createElement('div'); errWrap.className = 'msg-error-card';
              const errText = document.createElement('div'); errText.textContent = msg.content;
              const retryBtn = document.createElement('button'); retryBtn.type = 'button'; retryBtn.className = 'msg-retry-btn'; retryBtn.textContent = 'Retry';
              retryBtn.addEventListener('click', () => this.regenerateMessage(convo.id, msg.id));
              errWrap.appendChild(errText); errWrap.appendChild(retryBtn);
              bubble.appendChild(errWrap);
            } else {
              MarkdownRenderer.render(bubble, msg.content);
            }
          } else {
            bubble.textContent = msg.content;
          }
          wrap.appendChild(bubble);
        }

        const actions = document.createElement('div'); actions.className = 'msg-actions';
        if (Preferences.data.showTimestamps) {
          const t = document.createElement('span'); t.textContent = Utils.formatTime(msg.timestamp); actions.appendChild(t);
        }
        if (msg.role === 'user' && hasText && !(Array.isArray(msg.attachments) && msg.attachments.length)) {
          const editBtn = document.createElement('button'); editBtn.type = 'button'; editBtn.className = 'msg-meta-btn'; editBtn.textContent = 'Edit';
          editBtn.addEventListener('click', () => this.editAndResend(convo.id, msg));
          actions.appendChild(editBtn);
        }
        if (msg.role === 'assistant') {
          if (msg.grounded) {
            const webBadge = document.createElement('span'); webBadge.className = 'web-badge'; webBadge.textContent = '🌐 Web';
            actions.appendChild(webBadge);
          }
          const copyBtn = document.createElement('button'); copyBtn.type = 'button'; copyBtn.className = 'msg-action-btn'; copyBtn.textContent = 'Copy';
          copyBtn.addEventListener('click', async () => {
            const ok = await Utils.copyText(msg.content);
            Toast.show(ok ? 'Copied.' : 'Could not copy.', ok ? 'info' : 'error');
          });
          actions.appendChild(copyBtn);

          if (!msg.isError && msg.content) {
            const listenBtn = document.createElement('button'); listenBtn.type = 'button'; listenBtn.className = 'msg-meta-btn'; listenBtn.textContent = 'Listen';
            listenBtn.addEventListener('click', () => SpeechOut.toggle(msg.content, listenBtn));
            actions.appendChild(listenBtn);
          }

          const regenBtn = document.createElement('button'); regenBtn.type = 'button'; regenBtn.className = 'msg-meta-btn'; regenBtn.textContent = 'Regenerate';
          regenBtn.addEventListener('click', () => this.regenerateMessage(convo.id, msg.id));
          actions.appendChild(regenBtn);

          if (msg.action && msg.action.tool) {
            const toolBtn = document.createElement('button'); toolBtn.type = 'button'; toolBtn.className = 'msg-action-btn msg-action-pill';
            toolBtn.textContent = `Open ${msg.action.label}`;
            toolBtn.addEventListener('click', () => { Navigation.go('tools'); ToolsController.openTab(msg.action.tool); });
            actions.appendChild(toolBtn);
          }

          if (Array.isArray(msg.followUps)) {
            msg.followUps.forEach((fu) => {
              const fuBtn = document.createElement('button'); fuBtn.type = 'button';
              fuBtn.className = 'msg-action-btn msg-action-pill'; fuBtn.textContent = fu;
              fuBtn.addEventListener('click', () => this.handleSend(fu, 'chat'));
              actions.appendChild(fuBtn);
            });
          }
        }
        if (actions.childNodes.length) wrap.appendChild(actions);
        row.appendChild(wrap);
        listEl.appendChild(row);
      });

      if (scrollEl) scrollEl.scrollTop = scrollEl.scrollHeight;
      const jumpBtn = document.getElementById('scroll-bottom-btn');
      if (jumpBtn) jumpBtn.hidden = true;
    },

    renderHistory() {
      const listEl = document.getElementById('history-list');
      const query = (document.getElementById('history-search-input')?.value || '').trim().toLowerCase();
      if (!listEl) return;
      listEl.innerHTML = '';
      const filtered = Conversations.list.filter((c) => !query || c.title.toLowerCase().includes(query) || c.messages.some((m) => m.content.toLowerCase().includes(query)));
      if (!filtered.length) {
        const empty = document.createElement('div'); empty.className = 'empty-state';
        const h3 = document.createElement('h3'); h3.textContent = query ? 'No matches' : 'No chats yet';
        const p = document.createElement('p'); p.textContent = query ? 'Try a different search term.' : 'Your conversations will appear here.';
        empty.appendChild(h3); empty.appendChild(p);
        if (!query) {
          const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn btn-primary'; btn.textContent = 'Start a chat';
          btn.addEventListener('click', () => this.startNewChat()); empty.appendChild(btn);
        }
        listEl.appendChild(empty); return;
      }
      filtered.forEach((convo) => {
        const item = document.createElement('div'); item.className = 'history-item';
        const main = document.createElement('button'); main.type = 'button'; main.className = 'history-main';
        const title = document.createElement('div'); title.className = 'history-title'; title.textContent = convo.title;
        const meta = document.createElement('div'); meta.className = 'history-meta';
        meta.textContent = `${convo.messages.length} msg${convo.messages.length === 1 ? '' : 's'} · ${Utils.formatDateTime(convo.updatedAt)}`;
        main.appendChild(title); main.appendChild(meta);
        main.addEventListener('click', () => { Conversations.activeId = convo.id; Navigation.go('chat'); this.renderSidebar(); });
        const actions = document.createElement('div'); actions.className = 'history-actions';
        const pinBtn = document.createElement('button'); pinBtn.type = 'button';
        pinBtn.className = `icon-btn pin-btn${convo.pinned ? ' is-pinned' : ''}`;
        pinBtn.title = convo.pinned ? 'Unpin chat' : 'Pin chat';
        pinBtn.setAttribute('aria-label', pinBtn.title);
        pinBtn.textContent = convo.pinned ? '★' : '☆';
        pinBtn.addEventListener('click', () => { Conversations.togglePin(convo.id); this.renderHistory(); this.renderSidebar(); });
        actions.appendChild(pinBtn);
        const renameBtn = document.createElement('button'); renameBtn.type = 'button'; renameBtn.className = 'icon-btn'; renameBtn.setAttribute('aria-label', `Rename ${convo.title}`);
        renameBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4z"/></svg>';
        renameBtn.addEventListener('click', () => this.promptRename(convo.id));
        const delBtn = document.createElement('button'); delBtn.type = 'button'; delBtn.className = 'icon-btn'; delBtn.setAttribute('aria-label', `Delete ${convo.title}`);
        delBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>';
        delBtn.addEventListener('click', () => {
          Modal.confirm({ title: 'Delete chat?', message: `"${convo.title}" will be permanently removed.`, confirmLabel: 'Delete', danger: true, onConfirm: () => {
            Conversations.remove(convo.id); this.renderHistory(); this.renderSidebar(); Toast.show('Chat deleted.');
          }});
        });
        actions.appendChild(renameBtn); actions.appendChild(delBtn);
        item.appendChild(main); item.appendChild(actions);
        listEl.appendChild(item);
      });
    },

    renderMemory() {
      const container = document.getElementById('memory-list');
      if (!container) return;
      container.innerHTML = '';
      if (!MemoryStore.items.length) {
        const p = document.createElement('p'); p.className = 'muted-note'; p.textContent = 'No saved notes yet.'; container.appendChild(p); return;
      }
      MemoryStore.items.forEach((mem) => {
        const row = document.createElement('div'); row.className = 'memory-item';
        const span = document.createElement('span'); span.textContent = mem.text;
        const memActions = document.createElement('div'); memActions.className = 'memory-item-actions';
        const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'text-link-btn'; edit.textContent = 'Edit';
        edit.addEventListener('click', () => {
          Modal.prompt({ title: 'Edit memory', label: 'Note', initialValue: mem.text, confirmLabel: 'Save', onSubmit: (val) => {
            if (MemoryStore.update(mem.id, val)) { this.renderMemory(); Toast.show('Memory updated.'); }
          }});
        });
        const del = document.createElement('button'); del.type = 'button'; del.className = 'text-link-btn'; del.style.color = 'var(--danger)'; del.textContent = 'Remove';
        del.addEventListener('click', () => { MemoryStore.remove(mem.id); this.renderMemory(); Toast.show('Removed.'); });
        memActions.append(edit, del);
        row.appendChild(span); row.appendChild(memActions); container.appendChild(row);
      });
    },

    renderSettings() {
      document.getElementById('setting-display-name').value = Preferences.data.displayName;
      document.getElementById('pref-enter-send').checked = Preferences.data.enterToSend;
      document.getElementById('pref-timestamps').checked = Preferences.data.showTimestamps;
      document.getElementById('pref-compact').checked = Preferences.data.compactMode;
      document.getElementById('pref-memory-enabled').checked = Preferences.data.memoryEnabled;
      const onlineEl = document.getElementById('pref-online-mode');
      if (onlineEl) onlineEl.checked = Preferences.data.onlineMode !== false;
      const endpointEl = document.getElementById('setting-api-endpoint');
      if (endpointEl) endpointEl.value = Preferences.data.apiEndpoint || '';
      const providerEl = document.getElementById('setting-preferred-provider');
      if (providerEl) providerEl.value = Preferences.data.preferredProvider || 'auto';
      const statusEl = document.getElementById('api-status-label');
      if (statusEl) {
        statusEl.textContent = Preferences.data.apiEndpoint
          ? (Preferences.data.onlineMode ? 'Endpoint saved — ready for live responses.' : 'Paused — using offline mode.')
          : 'Not connected — using offline mode.';
      }
      this.renderMemory();
      const s = document.getElementById('storage-usage-label');
      if (s) s.textContent = Storage.isAvailable() ? `${(Storage.getUsageBytes() / 1024).toFixed(1)} KB` : 'Unavailable';
    },

    startNewChat() {
      Conversations.activeId = null; Navigation.go('home'); this.renderSidebar(); document.getElementById('home-input')?.focus();
    },

    promptRename(convoId) {
      const convo = Conversations.getById(convoId);
      if (!convo) return;
      Modal.prompt({ title: 'Rename chat', label: 'Title', initialValue: convo.title, confirmLabel: 'Save', onSubmit: (val) => {
        Conversations.rename(convoId, val); this.renderSidebar();
        if (Navigation.currentView === 'history') this.renderHistory();
        if (Navigation.currentView === 'chat' && Conversations.activeId === convoId) document.getElementById('topbar-title').textContent = val;
        Toast.show('Renamed.');
      }});
    },

    activeController: null,

    setSendButtonStop(isStop) {
      const btn = document.getElementById('chat-send-btn');
      if (!btn) return;
      btn.classList.toggle('is-stop', isStop);
      btn.setAttribute('aria-label', isStop ? 'Stop generating' : 'Send message');
      btn.title = isStop ? 'Stop generating' : 'Send';
      btn.innerHTML = isStop
        ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>'
        : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>';
    },

    stopGenerating() {
      if (this.activeController) {
        this.activeController.abort();
        this.activeController = null;
      }
    },

    async editAndResend(convoId, msg) {
      if (this.isSending) return;
      Modal.prompt({
        title: 'Edit message',
        label: 'Message',
        initialValue: msg.content,
        confirmLabel: 'Resend',
        onSubmit: (val) => {
          Conversations.removeFrom(convoId, msg.id);
          this.renderChat();
          this.handleSend(val, 'chat');
        }
      });
    },

    async regenerateMessage(convoId, assistantMsgId) {
      if (this.isSending) return;
      const convo = Conversations.getById(convoId);
      if (!convo) return;
      const idx = convo.messages.findIndex((m) => m.id === assistantMsgId);
      if (idx <= 0) return;
      const prevUser = convo.messages[idx - 1];
      if (!prevUser || prevUser.role !== 'user') return;
      if (!prevUser.content.trim() && Array.isArray(prevUser.attachments) && prevUser.attachments.length) {
        Toast.show('Re-attach the image to regenerate an image-only message.', 'error');
        return;
      }
      const text = prevUser.content;
      Conversations.removeFrom(convoId, prevUser.id);
      this.renderChat();
      this.handleSend(text, 'chat');
    },

    async maybeAutoMemory(text) {
      const clean = String(text || '').trim();
      if (clean.length < 12 || clean.endsWith('?') || /^(what|when|where|who|why|how|can|could|is|are|do|does|did|will)\b/i.test(clean)) return;
      if (!Preferences.data?.memoryEnabled) return;
      if (!Preferences.data?.onlineMode || !LiveProvider.cleanUrl(Preferences.data?.apiEndpoint)) return;
      const note = await LiveProvider.extractMemory(clean);
      if (!note) return;
      const exists = MemoryStore.items.some((m) => m.text.toLowerCase() === note.toLowerCase());
      if (exists) return;
      const added = MemoryStore.add(note);
      if (added) {
        Toast.show(`Saved to memory: ${note}`, 'info', {
          label: 'Undo',
          onClick: () => { MemoryStore.remove(added.id); if (Navigation.currentView === 'settings') this.renderSettings(); }
        });
      }
    },

    async handleSend(rawText, source = 'chat') {
      if (this.isSending) { this.stopGenerating(); return; }
      const errorEl = document.getElementById(source === 'home' ? 'home-input-error' : 'chat-input-error');
      const attachments = AttachmentManager.take(source);
      const raw = String(rawText || '').trim();
      if (!raw && !attachments.length) {
        if (errorEl) { errorEl.textContent = 'Type a message or attach an image first.'; errorEl.hidden = false; }
        return;
      }
      if (raw.length > Config.maxMessageLength) {
        if (errorEl) { errorEl.textContent = `Max ${Config.maxMessageLength} characters.`; errorEl.hidden = false; }
        return;
      }
      if (errorEl) errorEl.hidden = true;

      const text = raw;
      this.isSending = true;
      this.setSendButtonStop(true);
      this.activeController = new AbortController();

      let convo = source === 'home' ? null : Conversations.getActive();
      if (!convo) convo = Conversations.create(raw || (attachments.length ? 'Image chat' : ''));
      const storedAtts = attachments.filter((a) => a.kind !== 'file').map((a) => ({ id: a.id, name: a.name, mimeType: a.mimeType, previewUrl: a.thumbUrl }));
      Conversations.addMessage(convo.id, 'user', text, null, null, storedAtts.length ? { attachments: storedAtts } : null);

      if (source === 'home') {
        const hi = document.getElementById('home-input');
        if (hi) { hi.value = ''; this.autoResize(hi); }
        Navigation.go('chat');
      } else {
        const ci = document.getElementById('chat-input');
        if (ci) { ci.value = ''; this.autoResize(ci); }
        this.renderChat();
      }
      this.renderSidebar();

      const indicator = document.getElementById('typing-indicator');
      const scrollEl = document.getElementById('messages-scroll');
      if (indicator) indicator.hidden = false;
      if (scrollEl) scrollEl.scrollTop = scrollEl.scrollHeight;

      let streamRow = null;
      let streamBubble = null;
      try {
        const sendImages = attachments.filter((a) => a.kind !== 'file').map((a) => ({ mimeType: a.mimeType, data: a.base64 }));
        const sendFiles = attachments.filter((a) => a.kind === 'file').map((a) => ({ name: a.name, content: a.content }));
        const useStream = Boolean(Preferences.data?.onlineMode && LiveProvider.cleanUrl(Preferences.data?.apiEndpoint) && navigator.onLine !== false && !CairoEngine.isLocalOnlyCommand(text, sendImages.length > 0));
        let reply = null;

        if (useStream) {
          const relatedChats = Conversations.findRelated(text, convo.id);
          let streamedText = '';
          let meta = {};
          reply = await LiveProvider.streamMessage({
            input: text,
            history: convo.messages,
            memory: Preferences.data.memoryEnabled ? MemoryStore.items : [],
            relatedChats,
            preferences: Preferences.data,
            images: sendImages,
            files: sendFiles,
            signal: this.activeController.signal,
            onDelta: (chunk) => {
              if (!streamRow) {
                if (indicator) indicator.hidden = true;
                streamRow = document.createElement('div');
                streamRow.className = 'msg-row is-assistant';
                const av = document.createElement('span'); av.className = 'avatar-cairo'; av.setAttribute('aria-hidden', 'true');
                av.innerHTML = '<svg viewBox="0 0 36 28" width="16" height="12" fill="none"><rect x="2" y="10" width="4" height="8" rx="2" fill="currentColor"/><rect x="9" y="5" width="4" height="18" rx="2" fill="currentColor"/><rect x="16" y="2" width="4" height="24" rx="2" fill="currentColor"/><rect x="23" y="6" width="4" height="16" rx="2" fill="currentColor"/><rect x="30" y="10" width="4" height="8" rx="2" fill="currentColor"/></svg>';
                const w = document.createElement('div'); w.className = 'msg-bubble-wrap';
                streamBubble = document.createElement('div'); streamBubble.className = 'msg-bubble is-md';
                w.appendChild(streamBubble); streamRow.appendChild(av); streamRow.appendChild(w);
                document.getElementById('messages-list')?.appendChild(streamRow);
              }
              streamedText += chunk;
              MarkdownRenderer.render(streamBubble, streamedText);
              if (scrollEl) scrollEl.scrollTop = scrollEl.scrollHeight;
            },
            onMeta: (m) => { meta = m || {}; }
          });
          if (reply && !reply.grounded && meta.grounded) reply.grounded = true;
        } else {
          reply = await CairoEngine.respond(text, convo, sendImages);
        }

        if (reply && reply.text) {
          Conversations.addMessage(convo.id, 'assistant', reply.text, reply.action || null, reply.followUps || null, {
            provider: reply.provider || null,
            grounded: Boolean(reply.grounded),
            isError: Boolean(reply.isError)
          });
        }
      } catch (err) {
        if (err?.name === 'AbortError') {
          Toast.show('Generation stopped.');
        } else {
          console.error('[CairoEngine]', err);
          Conversations.addMessage(convo.id, 'assistant', err?.message ? `Couldn't reach live Cairo (${err.message}).` : 'Hit a connection snag — tap Retry to try again.', null, null, { isError: true });
        }
      } finally {
        if (streamRow) streamRow.remove();
        if (indicator) indicator.hidden = true;
        this.activeController = null;
        this.isSending = false;
        this.setSendButtonStop(false);
        this.renderChat();
        this.renderSidebar();
        this.maybeAutoTitle(convo);
        if (raw) this.maybeAutoMemory(raw);
      }
    },

    async maybeAutoTitle(convo) {
      if (!convo || convo.titleLocked) return;
      const userMsgs = convo.messages.filter((m) => m.role === 'user');
      if (!userMsgs.length) return;
      const firstUser = userMsgs[0].content.trim();
      const isGreetingOnly = /^(yo|hi|hey|hello|awe|howzit|sup|wassup|what'?s up)[!.\s]*$/i.test(firstUser);
      const shouldRun = (!convo.autoTitled && userMsgs.length === 1 && !isGreetingOnly) ||
                        (!convo.autoTitled && userMsgs.length === 2 && isGreetingOnly);
      if (!shouldRun) return;
      if (!Preferences.data?.onlineMode || !LiveProvider.cleanUrl(Preferences.data?.apiEndpoint)) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

      const smart = await LiveProvider.generateTitle(convo.messages);
      if (smart && Conversations.applyAutoTitle(convo.id, smart)) {
        this.renderSidebar();
        if (Navigation.currentView === 'chat' && Conversations.activeId === convo.id) {
          const titleEl = document.getElementById('topbar-title');
          if (titleEl) titleEl.textContent = convo.title;
        } else if (Navigation.currentView === 'history') {
          this.renderHistory();
        }
      }
    },

    autoResize(ta) {
      if (!ta) return;
      ta.style.height = 'auto';
      ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`;
    }
  };

  /* ------------------------------------------------------------------------
   * 14. ToolsController & SettingsController
   * --------------------------------------------------------------------- */
  const ToolsController = {
    calcExpr: '', calcHistory: [], clockInterval: null,
    init() {
      this.calcHistory = Storage.read(Config.storageKeys.calcHistory, []);
      if (!Array.isArray(this.calcHistory)) this.calcHistory = [];
      document.querySelectorAll('[data-tool-tab]').forEach((tab) => tab.addEventListener('click', () => this.openTab(tab.dataset.toolTab)));
      document.querySelectorAll('[data-open-tool]').forEach((btn) => btn.addEventListener('click', () => { Navigation.go('tools'); this.openTab(btn.dataset.openTool); }));
      this.initCalculator(); this.initPercentage(); this.initUnits(); this.initDateTime(); this.initTextTool();
    },
    openTab(name) {
      document.querySelectorAll('[data-tool-tab]').forEach((tab) => { const a = tab.dataset.toolTab === name; tab.classList.toggle('is-active', a); tab.setAttribute('aria-selected', String(a)); });
      document.querySelectorAll('.tool-panel').forEach((p) => p.classList.toggle('is-active', p.id === `tool-panel-${name}`));
    },
    initCalculator() {
      const exprEl = document.getElementById('calc-expression'), resEl = document.getElementById('calc-result'), errEl = document.getElementById('calc-error');
      const press = (val) => {
        if (errEl) errEl.hidden = true;
        if (val === 'C') { this.calcExpr = ''; exprEl.textContent = '0'; resEl.textContent = '0'; return; }
        if (val === 'BS') { this.calcExpr = this.calcExpr.slice(0, -1); exprEl.textContent = this.calcExpr || '0'; return; }
        if (val === '=') {
          if (!this.calcExpr) return;
          try {
            const result = SafeMath.evaluate(this.calcExpr);
            this.calcHistory.unshift({ expr: this.calcExpr, result });
            this.calcHistory = this.calcHistory.slice(0, Config.maxCalcHistory);
            Storage.write(Config.storageKeys.calcHistory, this.calcHistory);
            this.renderCalcHistory();
            this.calcExpr = String(Number(result.toFixed(8)));
            exprEl.textContent = this.calcExpr; resEl.textContent = Utils.formatNumber(result, 8);
          } catch (err) { if (errEl) { errEl.textContent = err.message; errEl.hidden = false; } }
          return;
        }
        this.calcExpr += val; exprEl.textContent = this.calcExpr;
      };
      document.getElementById('calc-keypad')?.addEventListener('click', (e) => { const k = e.target.closest('[data-calc]'); if (k) press(k.dataset.calc); });
      document.getElementById('calc-clear-history')?.addEventListener('click', () => { this.calcHistory = []; Storage.write(Config.storageKeys.calcHistory, []); this.renderCalcHistory(); });
      this.renderCalcHistory();
    },
    renderCalcHistory() {
      const el = document.getElementById('calc-history-list'); if (!el) return; el.innerHTML = '';
      if (!this.calcHistory.length) { const p = document.createElement('p'); p.className = 'muted-note'; p.textContent = 'No calculations yet.'; el.appendChild(p); return; }
      this.calcHistory.forEach((entry) => {
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'calc-history-item';
        const l = document.createElement('span'); l.textContent = entry.expr;
        const r = document.createElement('strong'); r.textContent = `= ${Utils.formatNumber(entry.result, 8)}`;
        btn.appendChild(l); btn.appendChild(r);
        btn.addEventListener('click', () => { this.calcExpr = String(entry.result); document.getElementById('calc-expression').textContent = this.calcExpr; document.getElementById('calc-result').textContent = Utils.formatNumber(entry.result, 8); });
        el.appendChild(btn);
      });
    },
    initPercentage() {
      const compute = () => {
        const p1 = parseFloat(document.getElementById('pct1-percent').value), v1 = parseFloat(document.getElementById('pct1-value').value);
        document.getElementById('pct1-result').textContent = Number.isFinite(p1) && Number.isFinite(v1) ? Utils.formatNumber((p1 / 100) * v1, 4) : '—';
        const part = parseFloat(document.getElementById('pct2-part').value), whole = parseFloat(document.getElementById('pct2-whole').value);
        document.getElementById('pct2-result').textContent = Number.isFinite(part) && Number.isFinite(whole) && whole !== 0 ? `${Utils.formatNumber((part / whole) * 100, 2)}%` : '—';
        const from = parseFloat(document.getElementById('pct3-from').value), to = parseFloat(document.getElementById('pct3-to').value);
        if (Number.isFinite(from) && Number.isFinite(to) && from !== 0) {
          const diff = ((to - from) / Math.abs(from)) * 100;
          document.getElementById('pct3-result').textContent = `${diff > 0 ? '+' : ''}${Utils.formatNumber(diff, 2)}%`;
        } else document.getElementById('pct3-result').textContent = '—';
      };
      ['pct1-percent', 'pct1-value', 'pct2-part', 'pct2-whole', 'pct3-from', 'pct3-to'].forEach((id) => document.getElementById(id)?.addEventListener('input', compute));
      document.getElementById('pct-send-chat-btn')?.addEventListener('click', () => Views.handleSend(`${document.getElementById('pct1-percent').value}% of ${document.getElementById('pct1-value').value}`, 'home'));
      compute();
    },
    initUnits() {
      const catEl = document.getElementById('unit-category'), fromEl = document.getElementById('unit-from'), toEl = document.getElementById('unit-to'), inputEl = document.getElementById('unit-input'), resEl = document.getElementById('unit-result');
      const populate = () => {
        const g = ToolRegistry.units[catEl.value]; fromEl.innerHTML = ''; toEl.innerHTML = '';
        Object.entries(g.items).forEach(([k, def]) => { const o = document.createElement('option'); o.value = k; o.textContent = def.name; fromEl.appendChild(o); toEl.appendChild(o.cloneNode(true)); });
        fromEl.value = g.defaults[0]; toEl.value = g.defaults[1]; compute();
      };
      const compute = () => {
        const val = parseFloat(inputEl.value);
        if (!Number.isFinite(val)) { resEl.textContent = '—'; return; }
        const out = ToolRegistry.convertUnit(catEl.value, val, fromEl.value, toEl.value);
        resEl.textContent = Number.isFinite(out) ? `${Utils.formatNumber(out, 4)} ${toEl.value}` : '—';
      };
      catEl?.addEventListener('change', populate); fromEl?.addEventListener('change', compute); toEl?.addEventListener('change', compute); inputEl?.addEventListener('input', compute);
      document.getElementById('unit-swap-btn')?.addEventListener('click', () => { const t = fromEl.value; fromEl.value = toEl.value; toEl.value = t; compute(); });
      document.getElementById('unit-copy-btn')?.addEventListener('click', async () => { const ok = await Utils.copyText(resEl.textContent); Toast.show(ok ? 'Copied.' : 'Copy failed.', ok ? 'info' : 'error'); });
      document.getElementById('unit-send-chat-btn')?.addEventListener('click', () => Views.handleSend(`Convert ${inputEl.value} ${fromEl.value} to ${toEl.value}`, 'home'));
      populate();
    },
    initDateTime() {
      const clockEl = document.getElementById('live-clock'), dateEl = document.getElementById('live-date'), tzEl = document.getElementById('live-tz');
      const tick = () => {
        const now = new Date();
        if (clockEl) clockEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        if (dateEl) dateEl.textContent = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        if (tzEl) { try { tzEl.textContent = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (_) { tzEl.textContent = 'Local time'; } }
      };
      if (this.clockInterval) window.clearInterval(this.clockInterval);
      tick(); this.clockInterval = window.setInterval(tick, 1000);
      const isoToday = new Date().toISOString().slice(0, 10), nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
      const startEl = document.getElementById('dt-start'), endEl = document.getElementById('dt-end'), baseEl = document.getElementById('dt-base'), offsetEl = document.getElementById('dt-offset');
      if (startEl) startEl.value = isoToday; if (endEl) endEl.value = nextMonth; if (baseEl) baseEl.value = isoToday;
      const calcDiff = () => {
        const d1 = new Date(`${startEl.value}T00:00:00`), d2 = new Date(`${endEl.value}T00:00:00`), out = document.getElementById('dt-diff-result');
        if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) { out.textContent = '—'; return; }
        const days = Math.round((d2 - d1) / 86400000);
        out.textContent = `${days} day${Math.abs(days) === 1 ? '' : 's'} (${(Math.abs(days) / 7).toFixed(1)} wk)`;
      };
      const calcOffset = () => {
        const base = new Date(`${baseEl.value}T00:00:00`), offset = parseInt(offsetEl.value, 10), out = document.getElementById('dt-offset-result');
        if (Number.isNaN(base.getTime()) || !Number.isFinite(offset)) { out.textContent = '—'; return; }
        base.setDate(base.getDate() + offset);
        out.textContent = base.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
      };
      startEl?.addEventListener('change', calcDiff); endEl?.addEventListener('change', calcDiff); baseEl?.addEventListener('change', calcOffset); offsetEl?.addEventListener('input', calcOffset);
      calcDiff(); calcOffset();
    },
    initTextTool() {
      const input = document.getElementById('text-tool-input'); if (!input) return;
      const countEl = document.getElementById('draft-check-count');
      const listEl = document.getElementById('draft-check-list');
      const fixAllBtn = document.getElementById('draft-fix-all');

      const TYPOS = {
        teh: 'the', hte: 'the', adn: 'and', nad: 'and', taht: 'that', waht: 'what',
        recieve: 'receive', recived: 'received', beleive: 'believe', acheive: 'achieve',
        definately: 'definitely', definetly: 'definitely', becuase: 'because', beacuse: 'because',
        seperate: 'separate', occured: 'occurred', occurence: 'occurrence', untill: 'until',
        wierd: 'weird', alot: 'a lot', goverment: 'government', enviroment: 'environment',
        langauge: 'language', begining: 'beginning', calender: 'calendar', collegue: 'colleague',
        commitee: 'committee', concious: 'conscious', embarass: 'embarrass', existance: 'existence',
        foriegn: 'foreign', freind: 'friend', gratefull: 'grateful', guarentee: 'guarantee',
        happend: 'happened', immediatly: 'immediately', independant: 'independent',
        interupt: 'interrupt', knowlege: 'knowledge', mispell: 'misspell', neccessary: 'necessary',
        necesary: 'necessary', noticable: 'noticeable', occassion: 'occasion',
        paralell: 'parallel', particulary: 'particularly', posession: 'possession',
        prefered: 'preferred', priviledge: 'privilege', proffesional: 'professional',
        pronounciation: 'pronunciation', publically: 'publicly', realy: 'really',
        refered: 'referred', relevent: 'relevant', rememberd: 'remembered',
        responsiblity: 'responsibility', scedule: 'schedule', sentance: 'sentence',
        shoud: 'should', woud: 'would', coul: 'could', similiar: 'similar',
        speach: 'speech', strenght: 'strength', succesful: 'successful', suprise: 'surprise',
        temperture: 'temperature', thier: 'their', tommorow: 'tomorrow', tommorrow: 'tomorrow',
        tounge: 'tongue', truely: 'truly', unfortunatly: 'unfortunately', usefull: 'useful',
        vehical: 'vehicle', wether: 'whether', wich: 'which', writting: 'writing',
        dont: "don't", cant: "can't", wont: "won't", didnt: "didn't", doesnt: "doesn't",
        isnt: "isn't", arent: "aren't", wasnt: "wasn't", werent: "weren't",
        hasnt: "hasn't", havent: "haven't", couldnt: "couldn't", wouldnt: "wouldn't",
        shouldnt: "shouldn't", ive: "I've", youve: "you've", youre: "you're",
        theyre: "they're", theres: "there's", thats: "that's", heres: "here's"
      };

      const preserveCase = (original, replacement) => {
        if (replacement.includes("'")) {
          if (original === original.toUpperCase() && original.length > 1) return replacement.toUpperCase();
          if (original[0] === original[0].toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1);
          return replacement;
        }
        if (original === original.toUpperCase() && original.length > 1) return replacement.toUpperCase();
        if (original[0] === original[0].toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1);
        return replacement;
      };

      const analyzeDraft = (text) => {
        const issues = [];
        if (!text.trim()) return issues;
        const lines = text.split(/\r\n|\r|\n/);

        lines.forEach((line, idx) => {
          const lineNum = idx + 1;
          let m;

          // 1. Common typos & missing apostrophes
          const wordRe = /\b([A-Za-z]+)\b/g;
          while ((m = wordRe.exec(line)) !== null) {
            const raw = m[1];
            const lower = raw.toLowerCase();
            if (TYPOS[lower]) {
              const fix = preserveCase(raw, TYPOS[lower]);
              issues.push({
                line: lineNum, type: 'Typo',
                start: m.index, end: m.index + raw.length,
                fixText: fix,
                msg: `"${raw}" looks like a typo — try "${fix}".`
              });
            } else if (raw === 'i') {
              issues.push({
                line: lineNum, type: 'Caps',
                start: m.index, end: m.index + 1,
                fixText: 'I',
                msg: `Standalone "i" should be capitalized as "I".`
              });
            }
          }

          // 2. Repeated consecutive words ("the the")
          const dupRe = /\b([A-Za-z]+)\s+\1\b/gi;
          while ((m = dupRe.exec(line)) !== null) {
            issues.push({
              line: lineNum, type: 'Repeat',
              start: m.index, end: m.index + m[0].length,
              fixText: m[1],
              msg: `Repeated word "${m[0]}" — replace with "${m[1]}".`
            });
          }

          // 3. Double spaces inside a line (skip leading indentation)
          const dblRe = /(\S)( {2,})(\S)/g;
          while ((m = dblRe.exec(line)) !== null) {
            issues.push({
              line: lineNum, type: 'Spacing',
              start: m.index + 1, end: m.index + 1 + m[2].length,
              fixText: ' ',
              msg: `Extra spaces between "${m[1]}" and "${m[3]}".`
            });
          }

          // 4. Space before punctuation ("hello ,")
          const spBeforeRe = /(\S)( +)([,.!?;:])/g;
          while ((m = spBeforeRe.exec(line)) !== null) {
            issues.push({
              line: lineNum, type: 'Spacing',
              start: m.index + 1, end: m.index + 1 + m[2].length,
              fixText: '',
              msg: `Extra space before "${m[3]}".`
            });
          }

          // 5. Missing space after punctuation ("hello.world", skip decimals & URLs)
          const noSpAfterRe = /([a-zA-Z])([,;:!?])([a-zA-Z])/g;
          while ((m = noSpAfterRe.exec(line)) !== null) {
            issues.push({
              line: lineNum, type: 'Punctuation',
              start: m.index, end: m.index + m[0].length,
              fixText: `${m[1]}${m[2]} ${m[3]}`,
              msg: `Missing space after "${m[2]}" in "${m[0]}".`
            });
          }

          // 6. Lowercase start after sentence-ending punctuation
          const capRe = /([.!?]\s+)([a-z])/g;
          while ((m = capRe.exec(line)) !== null) {
            issues.push({
              line: lineNum, type: 'Caps',
              start: m.index + m[1].length, end: m.index + m[0].length,
              fixText: m[2].toUpperCase(),
              msg: `New sentence starts with lowercase "${m[2]}" — capitalize to "${m[2].toUpperCase()}".`
            });
          }
        });

        // 7. Unmatched brackets & double quotes (with line numbers)
        const pairs = { '(': ')', '[': ']', '{': '}' };
        const closers = { ')': '(', ']': '[', '}': '{' };
        const stack = [];
        let quoteLine = null;
        let quoteCount = 0;

        lines.forEach((line, idx) => {
          const lineNum = idx + 1;
          for (const ch of line) {
            if (pairs[ch]) stack.push({ ch, line: lineNum });
            else if (closers[ch]) {
              const last = stack[stack.length - 1];
              if (last && last.ch === closers[ch]) stack.pop();
              else issues.push({ line: lineNum, type: 'Brackets', fixText: null, msg: `Unexpected closing "${ch}" with no matching "${closers[ch]}".` });
            } else if (ch === '"') {
              quoteCount += 1;
              if (quoteCount % 2 === 1) quoteLine = lineNum;
            }
          }
        });
        stack.forEach((item) => {
          issues.push({ line: item.line, type: 'Brackets', fixText: null, msg: `Unclosed "${item.ch}" — missing "${pairs[item.ch]}".` });
        });
        if (quoteCount % 2 === 1 && quoteLine !== null) {
          issues.push({ line: quoteLine, type: 'Brackets', fixText: null, msg: `Unclosed double quote (").` });
        }

        return issues.sort((a, b) => a.line - b.line);
      };

      const applySingleFix = (issue) => {
        if (issue.fixText === null || issue.fixText === undefined) return;
        const lines = input.value.split(/\r\n|\r|\n/);
        const li = issue.line - 1;
        if (lines[li] === undefined) return;
        lines[li] = lines[li].slice(0, issue.start) + issue.fixText + lines[li].slice(issue.end);
        input.value = lines.join('\n');
        updateStats();
        Toast.show(`Fixed line ${issue.line}.`);
      };

      const applyAllFixes = () => {
        const lines = input.value.split(/\r\n|\r|\n/);
        const issues = analyzeDraft(input.value).filter((i) => i.fixText !== null && i.fixText !== undefined);
        if (!issues.length) return;
        const byLine = new Map();
        issues.forEach((iss) => {
          if (!byLine.has(iss.line - 1)) byLine.set(iss.line - 1, []);
          byLine.get(iss.line - 1).push(iss);
        });
        let applied = 0;
        byLine.forEach((lineIssues, li) => {
          // Sort from right to left so indices stay valid; skip overlaps
          lineIssues.sort((a, b) => b.start - a.start);
          let minStart = Infinity;
          let textLine = lines[li];
          lineIssues.forEach((iss) => {
            if (iss.end <= minStart) {
              textLine = textLine.slice(0, iss.start) + iss.fixText + textLine.slice(iss.end);
              minStart = iss.start;
              applied += 1;
            }
          });
          lines[li] = textLine;
        });
        input.value = lines.join('\n');
        updateStats();
        Toast.show(`Fixed ${applied} issue${applied === 1 ? '' : 's'}.`);
      };

      const renderIssues = (val) => {
        if (!countEl || !listEl || !fixAllBtn) return;
        if (!val.trim()) {
          countEl.textContent = 'Paste text to scan';
          countEl.className = 'draft-check-count';
          fixAllBtn.hidden = true;
          listEl.innerHTML = '<p class="draft-check-empty">Offline scan catches common typos, repeated words, spacing, capitalization, and unclosed brackets with exact line numbers.</p>';
          return;
        }
        const issues = analyzeDraft(val);
        const fixableCount = issues.filter((i) => i.fixText !== null && i.fixText !== undefined).length;
        fixAllBtn.hidden = fixableCount === 0;
        if (fixableCount > 0) fixAllBtn.textContent = `Fix All (${fixableCount})`;

        if (!issues.length) {
          countEl.textContent = 'No issues found';
          countEl.className = 'draft-check-count is-clean';
          listEl.innerHTML = '<p class="draft-check-empty is-clean">Looks clean — no common typos, repeats, spacing slips, or unclosed brackets detected.</p>';
          return;
        }

        countEl.textContent = `${issues.length} issue${issues.length === 1 ? '' : 's'} found`;
        countEl.className = 'draft-check-count has-issues';
        listEl.innerHTML = '';

        issues.slice(0, 60).forEach((iss) => {
          const row = document.createElement('div');
          row.className = 'draft-issue';

          const body = document.createElement('div');
          body.className = 'draft-issue-body';

          const meta = document.createElement('div');
          meta.className = 'draft-issue-meta';
          const lineBadge = document.createElement('span');
          lineBadge.className = 'issue-line';
          lineBadge.textContent = `Line ${iss.line}`;
          const typeBadge = document.createElement('span');
          typeBadge.className = 'issue-type';
          typeBadge.textContent = iss.type;
          meta.append(lineBadge, typeBadge);

          const msg = document.createElement('div');
          msg.className = 'issue-msg';
          msg.textContent = iss.msg;

          body.append(meta, msg);
          row.appendChild(body);

          if (iss.fixText !== null && iss.fixText !== undefined) {
            const fixBtn = document.createElement('button');
            fixBtn.type = 'button';
            fixBtn.className = 'issue-fix-btn';
            fixBtn.textContent = 'Fix';
            fixBtn.addEventListener('click', () => applySingleFix(iss));
            row.appendChild(fixBtn);
          }

          listEl.appendChild(row);
        });
      };

      const updateStats = () => {
        const val = input.value, words = val.trim() ? val.trim().split(/\s+/).length : 0;
        document.getElementById('stat-words').textContent = String(words);
        document.getElementById('stat-chars').textContent = String(val.length);
        document.getElementById('stat-chars-no-space').textContent = String(val.replace(/\s+/g, '').length);
        document.getElementById('stat-sentences').textContent = String(val.trim() ? (val.match(/[^.!?]+[.!?]+/g) || [val.trim()]).length : 0);
        document.getElementById('stat-lines').textContent = String(val ? val.split(/\r\n|\r|\n/).length : 0);
        document.getElementById('stat-read').textContent = `${Math.ceil(words / 200)} min`;
        renderIssues(val);
      };

      fixAllBtn?.addEventListener('click', applyAllFixes);
      input.addEventListener('input', updateStats);
      document.querySelectorAll('[data-text-op]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const op = btn.dataset.textOp;
          if (op === 'upper') input.value = input.value.toUpperCase();
          else if (op === 'lower') input.value = input.value.toLowerCase();
          else if (op === 'title') input.value = input.value.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
          else if (op === 'sentence') input.value = input.value.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, (c) => c.toUpperCase());
          else if (op === 'trim') input.value = input.value.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
          else if (op === 'reverse') input.value = Array.from(input.value).reverse().join('');
          else if (op === 'copy') { const ok = await Utils.copyText(input.value); Toast.show(ok ? 'Copied.' : 'Copy failed.', ok ? 'info' : 'error'); }
          else if (op === 'clear') input.value = '';
          updateStats();
        });
      });
      updateStats();
    }
  };

  const SettingsController = {
    init() {
      document.getElementById('quick-theme-btn')?.addEventListener('click', () => {
        const next = Preferences.data.theme === 'dark' ? 'light' : 'dark';
        Preferences.update({ theme: next }); Toast.show(`${next === 'dark' ? 'Dark' : 'Light'} mode`);
      });
      document.querySelectorAll('[data-theme-choice]').forEach((btn) => btn.addEventListener('click', () => Preferences.update({ theme: btn.dataset.themeChoice })));
      document.getElementById('profile-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = (document.getElementById('setting-display-name')?.value || '').trim().slice(0, 40);
        Preferences.update({ displayName: name }); Views.renderHomeGreeting(); Toast.show(name ? `Saved as ${name}.` : 'Name cleared.');
      });
      document.getElementById('setting-preferred-provider')?.addEventListener('change', (e) => Preferences.update({ preferredProvider: e.target.value }));
      document.getElementById('pref-online-mode')?.addEventListener('change', (e) => {
        Preferences.update({ onlineMode: e.target.checked });
        Views.renderSettings();
      });
      document.getElementById('api-connection-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const inputEl = document.getElementById('setting-api-endpoint');
        const statusEl = document.getElementById('api-status-label');
        const cleaned = LiveProvider.cleanUrl(inputEl?.value || '');
        if (!cleaned) {
          if (statusEl) statusEl.textContent = 'Enter your endpoint URL first.';
          return;
        }
        Preferences.update({ apiEndpoint: cleaned, onlineMode: true });
        if (inputEl) inputEl.value = cleaned;
        if (statusEl) statusEl.textContent = 'Testing connection...';
        const result = await LiveProvider.test(cleaned);
        if (statusEl) statusEl.textContent = result.message;
        Toast.show(result.ok ? 'Connected!' : result.message, result.ok ? 'info' : 'error');
      });
      document.getElementById('api-clear-btn')?.addEventListener('click', () => {
        Preferences.update({ apiEndpoint: '' });
        Views.renderSettings();
        Toast.show('Endpoint cleared.');
      });
      document.getElementById('pref-enter-send')?.addEventListener('change', (e) => Preferences.update({ enterToSend: e.target.checked }));
      document.getElementById('pref-timestamps')?.addEventListener('change', (e) => Preferences.update({ showTimestamps: e.target.checked }));
      document.getElementById('pref-compact')?.addEventListener('change', (e) => Preferences.update({ compactMode: e.target.checked }));
      document.getElementById('pref-memory-enabled')?.addEventListener('change', (e) => Preferences.update({ memoryEnabled: e.target.checked }));
      document.getElementById('memory-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('memory-input'), val = (input?.value || '').trim();
        if (!val) { Toast.show('Enter a note first.', 'error'); return; }
        MemoryStore.add(val, 'manual'); if (input) input.value = ''; Views.renderMemory(); Views.renderSettings(); Toast.show('Saved to memory.');
      });
      document.getElementById('export-data-btn')?.addEventListener('click', () => {
        const payload = { platform: Config.platform, studio: Config.studio, creator: Config.creator, assistant: Config.assistant, version: Config.version, exportedAt: new Date().toISOString(), preferences: Preferences.data, memory: MemoryStore.items, conversations: Conversations.list };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `cairo-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url); Toast.show('Backup exported.');
      });
      document.getElementById('import-data-input')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0]; if (!file) return;
        try {
          const data = JSON.parse(await file.text());
          if (!data || typeof data !== 'object') throw new Error('Invalid');
          if (data.preferences && typeof data.preferences === 'object') Preferences.update(data.preferences);
          if (Array.isArray(data.memory)) { Storage.write(Config.storageKeys.memory, data.memory); MemoryStore.load(); }
          if (Array.isArray(data.conversations)) { Storage.write(Config.storageKeys.conversations, data.conversations); Conversations.load(); }
          Views.renderSidebar(); Views.renderSettings(); Views.renderHomeGreeting(); Toast.show('Backup restored.');
        } catch (_) { Toast.show('Invalid backup file.', 'error'); } finally { e.target.value = ''; }
      });

      const confirmClearHistory = () => {
        if (!Conversations.list.length) { Toast.show('History is already empty.'); return; }
        Modal.confirm({ title: 'Clear all chats?', message: 'All saved conversations in this browser will be deleted.', confirmLabel: 'Clear', danger: true, onConfirm: () => {
          Conversations.clearAll(); Views.renderSidebar();
          if (Navigation.currentView === 'history') Views.renderHistory();
          if (Navigation.currentView === 'chat') Navigation.go('home');
          Views.renderSettings(); Toast.show('History cleared.');
        }});
      };
      document.getElementById('history-clear-all-btn')?.addEventListener('click', confirmClearHistory);
      document.getElementById('settings-clear-history-btn')?.addEventListener('click', confirmClearHistory);

      document.getElementById('settings-reset-all-btn')?.addEventListener('click', () => {
        Modal.confirm({ title: 'Reset all data?', message: 'This clears chats, notes, calculator history, and preferences from this browser.', confirmLabel: 'Reset', danger: true, onConfirm: () => {
          Object.values(Config.storageKeys).forEach((k) => Storage.remove(k));
          Preferences.load(); MemoryStore.load(); Conversations.load(); Conversations.activeId = null;
          ToolsController.calcHistory = []; ToolsController.renderCalcHistory();
          Views.renderSidebar(); Views.renderSettings(); Views.renderHomeGreeting(); Navigation.go('home'); Toast.show('All data reset.');
        }});
      });

      document.getElementById('home-logo-mark')?.addEventListener('click', () => Splash.play());
      document.getElementById('replay-splash-btn')?.addEventListener('click', () => Splash.play());
      document.getElementById('replay-splash-link')?.addEventListener('click', () => Splash.play());
    }
  };

  /* ------------------------------------------------------------------------
   * 15. App Init
   * --------------------------------------------------------------------- */
  const VoiceInput = {
    recognition: null,
    activeBtn: null,
    activeInput: null,
    origPlaceholder: '',
    baseText: '',

    isSupported() {
      return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    },

    init() {
      const buttons = document.querySelectorAll('.mic-btn[data-voice-target]');
      if (!buttons.length) return;
      if (!this.isSupported()) {
        buttons.forEach((btn) => {
          btn.classList.add('is-unsupported');
          btn.title = 'Voice input requires Chrome, Edge, or Safari';
        });
      }
      buttons.forEach((btn) => {
        btn.addEventListener('click', () => this.toggle(btn));
      });
    },

    toggle(btn) {
      if (this.activeBtn === btn && this.recognition) {
        this.stop();
        return;
      }
      if (this.recognition) this.stop();
      if (!this.isSupported()) {
        Toast.show("Voice input isn't supported in this browser — try Chrome, Edge, or Safari.", 'error');
        return;
      }
      const input = document.getElementById(btn.dataset.voiceTarget);
      if (!input) return;

      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      const rec = new SpeechRec();
      rec.lang = navigator.language || 'en-US';
      rec.interimResults = true;
      rec.continuous = false;

      this.recognition = rec;
      this.activeBtn = btn;
      this.activeInput = input;
      this.origPlaceholder = input.placeholder;
      this.baseText = input.value ? input.value.trimEnd() + ' ' : '';

      btn.classList.add('is-listening');
      btn.setAttribute('aria-pressed', 'true');
      btn.title = 'Stop listening';
      input.placeholder = 'Listening...';
      input.focus();

      rec.onresult = (event) => {
        let finalText = '';
        let interimText = '';
        for (let i = 0; i < event.results.length; i++) {
          const chunk = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) finalText += chunk;
          else interimText += chunk;
        }
        input.value = (this.baseText + finalText + interimText).trimStart();
        Views.autoResize(input);
      };

      rec.onerror = (event) => {
        const err = event?.error || '';
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          Toast.show('Microphone access denied — allow mic permission in browser settings.', 'error');
        } else if (err === 'network') {
          Toast.show('Voice transcription needs an internet connection on this browser.', 'error');
        } else if (err === 'no-speech') {
          Toast.show("Didn't catch anything — try speaking a bit closer.", 'info');
        } else if (err !== 'aborted') {
          Toast.show('Voice input stopped — please try again.', 'error');
        }
        this.reset();
      };

      rec.onend = () => {
        this.reset();
      };

      try {
        rec.start();
      } catch (_) {
        this.reset();
      }
    },

    stop() {
      if (this.recognition) {
        try { this.recognition.stop(); } catch (_) { /* ignore */ }
      }
      this.reset();
    },

    reset() {
      if (this.activeBtn) {
        this.activeBtn.classList.remove('is-listening');
        this.activeBtn.setAttribute('aria-pressed', 'false');
        this.activeBtn.title = 'Voice input';
      }
      if (this.activeInput) {
        this.activeInput.placeholder = this.origPlaceholder || 'Message Cairo...';
        Views.autoResize(this.activeInput);
      }
      this.recognition = null;
      this.activeBtn = null;
      this.activeInput = null;
      this.origPlaceholder = '';
      this.baseText = '';
    }
  };

  /* ------------------------------------------------------------------------
   * MarkdownRenderer — Safe DOM-only Markdown parser (Zero innerHTML XSS)
   * --------------------------------------------------------------------- */
  const MarkdownRenderer = {
    appendInline(parent, text) {
      const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|_[^_\n]+_|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;
      let lastIndex = 0;
      let m;
      while ((m = tokenRe.exec(text)) !== null) {
        if (m.index > lastIndex) {
          parent.appendChild(document.createTextNode(text.slice(lastIndex, m.index)));
        }
        const tok = m[0];
        if (tok.startsWith('`') && tok.endsWith('`')) {
          const code = document.createElement('code');
          code.textContent = tok.slice(1, -1);
          parent.appendChild(code);
        } else if ((tok.startsWith('**') && tok.endsWith('**')) || (tok.startsWith('__') && tok.endsWith('__'))) {
          const strong = document.createElement('strong');
          strong.textContent = tok.slice(2, -2);
          parent.appendChild(strong);
        } else if ((tok.startsWith('*') && tok.endsWith('*')) || (tok.startsWith('_') && tok.endsWith('_'))) {
          const em = document.createElement('em');
          em.textContent = tok.slice(1, -1);
          parent.appendChild(em);
        } else if (m[2] && m[3]) {
          const a = document.createElement('a');
          a.textContent = m[2];
          a.href = m[3];
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          parent.appendChild(a);
        }
        lastIndex = tokenRe.lastIndex;
      }
      if (lastIndex < text.length) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex)));
      }
    },

    render(container, rawText) {
      container.innerHTML = '';
      const text = String(rawText || '').replace(/\r\n/g, '\n');
      const lines = text.split('\n');
      let i = 0;

      while (i < lines.length) {
        const line = lines[i];

        // Fenced code block ```lang
        if (/^```/.test(line.trim())) {
          const lang = line.trim().slice(3).trim() || 'code';
          const codeLines = [];
          i += 1;
          while (i < lines.length && !/^```/.test(lines[i].trim())) {
            codeLines.push(lines[i]);
            i += 1;
          }
          i += 1;
          const wrap = document.createElement('div'); wrap.className = 'md-code-block';
          const head = document.createElement('div'); head.className = 'md-code-head';
          const langEl = document.createElement('span'); langEl.textContent = lang;
          const copyBtn = document.createElement('button'); copyBtn.type = 'button'; copyBtn.className = 'md-code-copy'; copyBtn.textContent = 'Copy';
          const codeContent = codeLines.join('\n');
          copyBtn.addEventListener('click', async () => {
            const ok = await Utils.copyText(codeContent);
            Toast.show(ok ? 'Code copied.' : 'Copy failed.', ok ? 'info' : 'error');
          });
          head.append(langEl, copyBtn);
          const pre = document.createElement('pre');
          const codeEl = document.createElement('code'); codeEl.textContent = codeContent;
          pre.appendChild(codeEl);
          wrap.append(head, pre);
          container.appendChild(wrap);
          continue;
        }

        // Horizontal rule
        if (/^\s*([-*_]){3,}\s*$/.test(line)) {
          container.appendChild(document.createElement('hr'));
          i += 1;
          continue;
        }

        // Heading
        const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
        if (hMatch) {
          const h = document.createElement(`h${hMatch[1].length}`);
          this.appendInline(h, hMatch[2].trim());
          container.appendChild(h);
          i += 1;
          continue;
        }

        // Blockquote
        if (/^>\s?/.test(line)) {
          const bq = document.createElement('blockquote');
          const qLines = [];
          while (i < lines.length && /^>\s?/.test(lines[i])) {
            qLines.push(lines[i].replace(/^>\s?/, ''));
            i += 1;
          }
          qLines.forEach((ql, idx) => {
            if (idx > 0) bq.appendChild(document.createElement('br'));
            this.appendInline(bq, ql);
          });
          container.appendChild(bq);
          continue;
        }

        // Unordered list
        if (/^\s*[-*•]\s+/.test(line)) {
          const ul = document.createElement('ul');
          while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
            const li = document.createElement('li');
            this.appendInline(li, lines[i].replace(/^\s*[-*•]\s+/, ''));
            ul.appendChild(li);
            i += 1;
          }
          container.appendChild(ul);
          continue;
        }

        // Ordered list
        if (/^\s*\d+\.\s+/.test(line)) {
          const ol = document.createElement('ol');
          while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
            const li = document.createElement('li');
            this.appendInline(li, lines[i].replace(/^\s*\d+\.\s+/, ''));
            ol.appendChild(li);
            i += 1;
          }
          container.appendChild(ol);
          continue;
        }

        // Blank line
        if (!line.trim()) {
          i += 1;
          continue;
        }

        // Paragraph
        const p = document.createElement('p');
        const pLines = [];
        while (i < lines.length && lines[i].trim() && !/^```/.test(lines[i].trim()) && !/^(#{1,3})\s+/.test(lines[i]) && !/^\s*[-*•]\s+/.test(lines[i]) && !/^\s*\d+\.\s+/.test(lines[i]) && !/^>\s?/.test(lines[i])) {
          pLines.push(lines[i]);
          i += 1;
        }
        pLines.forEach((pl, idx) => {
          if (idx > 0) p.appendChild(document.createElement('br'));
          this.appendInline(p, pl);
        });
        container.appendChild(p);
      }
    }
  };

  /* ------------------------------------------------------------------------
   * AttachmentManager — Image validation, resize & compression for Vision
   * --------------------------------------------------------------------- */
  const AttachmentManager = {
    ALLOWED: new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
    MAX_COUNT: 3,
    MAX_RAW_BYTES: 12 * 1024 * 1024,
    MAX_EDGE: 1600,
    THUMB_EDGE: 480,
    queues: { home: [], chat: [] },

    init() {
      [
        ['home', 'home-attach-btn', 'home-file-input'],
        ['chat', 'chat-attach-btn', 'chat-file-input']
      ].forEach(([source, btnId, inputId]) => {
        const btn = document.getElementById(btnId);
        const fileInput = document.getElementById(inputId);
        btn?.addEventListener('click', () => fileInput?.click());
        fileInput?.addEventListener('change', async (e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = '';
          if (!files.length) return;
          await this.addFiles(source, files);
        });
      });
    },

    async compressImage(file, maxEdge, quality) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Invalid image file.'));
          img.onload = () => {
            let { width, height } = img;
            if (width > maxEdge || height > maxEdge) {
              if (width >= height) { height = Math.round((height * maxEdge) / width); width = maxEdge; }
              else { width = Math.round((width * maxEdge) / height); height = maxEdge; }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width; canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            const dataUrl = canvas.toDataURL('image/jpeg', quality);
            resolve(dataUrl);
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    },

    async addFiles(source, files) {
      const q = this.queues[source];
      for (const file of files) {
        if (q.length >= this.MAX_COUNT) {
          Toast.show(`Maximum ${this.MAX_COUNT} images per message.`, 'error');
          break;
        }
        const isTextFile = /\.(html|css|js|json|py|md|txt)$/i.test(file.name);
        if (isTextFile) {
          if (file.size > 400_000) { Toast.show(`"${file.name}" is too large (max 400 KB text/code).`, 'error'); continue; }
          try {
            const content = await file.text();
            q.push({ id: Utils.generateId('file'), kind: 'file', name: file.name, content });
          } catch (_) { Toast.show(`Could not read "${file.name}".`, 'error'); }
          continue;
        }
        if (!this.ALLOWED.has(file.type)) {
          Toast.show(`Unsupported format (${file.name}). Use images or .html/.css/.js/.json/.py/.md/.txt.`, 'error');
          continue;
        }
        if (file.size > this.MAX_RAW_BYTES) {
          Toast.show(`"${file.name}" is too large (max 12 MB).`, 'error');
          continue;
        }
        try {
          const fullDataUrl = await this.compressImage(file, this.MAX_EDGE, 0.88);
          const thumbUrl = await this.compressImage(file, this.THUMB_EDGE, 0.70);
          const base64 = fullDataUrl.split(',')[1] || '';
          const attId = Utils.generateId('att');
          SessionImages.set(attId, fullDataUrl);
          q.push({
            id: attId,
            kind: 'image',
            name: file.name,
            mimeType: 'image/jpeg',
            base64,
            thumbUrl
          });
        } catch (err) {
          Toast.show(err.message || 'Could not attach image.', 'error');
        }
      }
      this.render(source);
    },

    render(source) {
      const strip = document.getElementById(`${source}-attach-preview`);
      if (!strip) return;
      const q = this.queues[source];
      strip.innerHTML = '';
      strip.hidden = q.length === 0;
      q.forEach((att) => {
        const card = document.createElement('div'); card.className = 'attach-thumb';
        let previewNode;
        if (att.kind === 'file') {
          previewNode = document.createElement('span');
          previewNode.className = 'file-chip';
          previewNode.textContent = `📄 ${att.name}`;
        } else {
          previewNode = document.createElement('img');
          previewNode.src = att.thumbUrl;
          previewNode.alt = att.name;
        }
        const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'attach-remove-btn';
        rm.setAttribute('aria-label', `Remove ${att.name}`); rm.textContent = '×';
        rm.addEventListener('click', () => {
          this.queues[source] = this.queues[source].filter((x) => x.id !== att.id);
          this.render(source);
        });
        card.append(previewNode, rm);
        strip.appendChild(card);
      });
    },

    take(source) {
      const items = [...(this.queues[source] || [])];
      this.queues[source] = [];
      this.render(source);
      return items;
    }
  };

  const LiveProvider = {
    cleanUrl(raw) {
      const val = String(raw || '').trim().replace(/\/+$/, '');
      if (!val) return '';
      if (!/^https?:\/\//i.test(val)) return 'https://' + val;
      return val;
    },
    inferResponseStyle(input) {
      const s = String(input || '').trim().toLowerCase();
      const structured = /\b(tactic|tactics|formation|strategy|build|setup|code|debug|fix|compare|plan|guide|explain|step|steps|how to|sql|js|javascript|html|css|react|python|research|analyze|analyse)\b/.test(s);
      if (structured || s.length > 180) return 'structured';
      return 'concise';
    },
    async test(url) {
      const target = this.cleanUrl(url);
      if (!target) return { ok: false, message: 'Enter your endpoint URL first.' };
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      try {
        const res = await fetch(target, { method: 'GET', signal: ctrl.signal });
        clearTimeout(timer);
        if (!res.ok) return { ok: false, message: `Server returned HTTP ${res.status}.` };
        const data = await res.json().catch(() => ({}));
        if (data && data.ok) {
          const active = [];
          if (data.providers?.groq) active.push('Groq');
          if (data.providers?.gemini) active.push('Gemini');
          return { ok: true, message: active.length ? `Connected (${active.join(' + ')}) — live responses ready.` : 'Connected, but no provider keys are active.' };
        }
        return { ok: false, message: 'Endpoint responded, but health check did not match.' };
      } catch (err) {
        clearTimeout(timer);
        return { ok: false, message: 'Could not reach that URL. Check the link and your internet.' };
      }
    },
    async extractMemory(input) {
      const endpoint = this.cleanUrl(Preferences.data?.apiEndpoint);
      if (!endpoint) return '';
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'memory', input })
        });
        if (!res.ok) return '';
        const data = await res.json().catch(() => ({}));
        return data?.ok && typeof data.memory === 'string' ? data.memory.trim() : '';
      } catch (_) { return ''; }
    },
    async streamMessage({ input, history, memory, relatedChats, preferences, images, files, signal, onDelta, onMeta }) {
      const endpoint = this.cleanUrl(preferences?.apiEndpoint);
      if (!endpoint) throw new Error('No endpoint configured.');
      const payload = {
        stream: true,
        input,
        responseStyle: this.inferResponseStyle(input),
        preferredProvider: preferences.preferredProvider || 'auto',
        history: (Array.isArray(history) ? history : []).slice(-16).map((m) => ({ role: m.role, content: String(m.content || m.text || '') })),
        memory: (Array.isArray(memory) ? memory : []).slice(0, 30).map((m) => (typeof m === 'string' ? m : m?.text)).filter(Boolean),
        relatedChats: Array.isArray(relatedChats) ? relatedChats : [],
        preferences: { displayName: preferences.displayName || '' },
        images: Array.isArray(images) ? images : [],
        files: Array.isArray(files) ? files : []
      };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || `HTTP ${res.status}`);
      }
      const ctype = res.headers.get('content-type') || '';
      if (!ctype.includes('text/event-stream') || !res.body) {
        const data = await res.json().catch(() => ({}));
        if (!data?.text) throw new Error(data?.error || 'Empty response');
        return { text: data.text, provider: data.provider || null, grounded: Boolean(data.grounded) };
      }

      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      let full = '';
      let meta = {};
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const raw = trimmed.slice(5).trim();
          if (!raw) continue;
          let evt;
          try { evt = JSON.parse(raw); } catch (_) { continue; }
          if (evt.type === 'meta') { meta = evt; if (typeof onMeta === 'function') onMeta(evt); }
          else if (evt.type === 'delta' && evt.text) { full += evt.text; if (typeof onDelta === 'function') onDelta(evt.text); }
          else if (evt.type === 'done') { return { text: evt.text || full, provider: evt.provider || meta.provider || null, grounded: Boolean(evt.grounded || meta.grounded) }; }
          else if (evt.type === 'error') { throw new Error(evt.error || 'Stream error'); }
        }
      }
      if (!full.trim()) throw new Error('Empty response');
      return { text: full.trim(), provider: meta.provider || null, grounded: Boolean(meta.grounded) };
    },
    async generateTitle(history) {
      const endpoint = this.cleanUrl(Preferences.data?.apiEndpoint);
      if (!endpoint) return '';
      const cleanHistory = (Array.isArray(history) ? history : [])
        .slice(0, 4)
        .map((m) => ({ role: m.role, content: String(m.content || m.text || '').slice(0, 260) }));
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 10000);
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'title', history: cleanHistory }),
          signal: ctrl.signal
        });
        clearTimeout(timer);
        if (!res.ok) return '';
        const data = await res.json().catch(() => ({}));
        return data?.ok && typeof data.title === 'string' ? data.title.trim() : '';
      } catch (_) {
        clearTimeout(timer);
        return '';
      }
    },
    createAdapter() {
      return {
        async sendMessage({ input, history, memory, preferences, images }) {
          if (!preferences?.onlineMode) return null;
          const endpoint = LiveProvider.cleanUrl(preferences.apiEndpoint);
          if (!endpoint) return null;
          if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

          const cleanHistory = Array.isArray(history)
            ? history.slice(-16).map((m) => ({ role: m.role, content: String(m.content || m.text || '') }))
            : [];
          const cleanMemory = Array.isArray(memory)
            ? memory.slice(0, 30).map((m) => (typeof m === 'string' ? m : m?.text)).filter(Boolean)
            : [];
          const payload = {
            input,
            responseStyle: LiveProvider.inferResponseStyle(input),
            preferredProvider: preferences.preferredProvider || 'auto',
            history: cleanHistory,
            memory: cleanMemory,
            preferences: { displayName: preferences.displayName || '' },
            images: Array.isArray(images) ? images : []
          };

          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), images?.length ? 28000 : 18000);
          try {
            const res = await fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
              signal: ctrl.signal
            });
            clearTimeout(timer);
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
            if (!data?.text) throw new Error('Empty response');
            return { text: data.text, provider: data.provider || null };
          } catch (err) {
            clearTimeout(timer);
            throw err;
          }
        }
      };
    }
  };

  const App = {
    init() {
      ErrorHandler.init(); Modal.init(); Lightbox.init(); Preferences.load(); MemoryStore.load(); Conversations.load();
      Navigation.init(); NetworkStatus.init(); ToolsController.init(); SettingsController.init(); VoiceInput.init(); AttachmentManager.init();

      document.getElementById('sidebar-new-chat-btn')?.addEventListener('click', () => { Views.startNewChat(); Navigation.closeSidebar(); });
      document.getElementById('topbar-new-chat-btn')?.addEventListener('click', () => Views.startNewChat());
      document.getElementById('topbar-rename-btn')?.addEventListener('click', () => { if (Conversations.activeId) Views.promptRename(Conversations.activeId); });

      const homeInput = document.getElementById('home-input');
      homeInput?.addEventListener('input', () => Views.autoResize(homeInput));
      homeInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && Preferences.data.enterToSend) { e.preventDefault(); Views.handleSend(homeInput.value, 'home'); } });
      document.getElementById('home-composer')?.addEventListener('submit', (e) => { e.preventDefault(); VoiceInput.stop(); Views.handleSend(homeInput?.value, 'home'); });

      const chatInput = document.getElementById('chat-input');
      chatInput?.addEventListener('input', () => Views.autoResize(chatInput));
      chatInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && Preferences.data.enterToSend) { e.preventDefault(); Views.handleSend(chatInput.value, 'chat'); } });
      document.getElementById('chat-composer')?.addEventListener('submit', (e) => { e.preventDefault(); VoiceInput.stop(); Views.handleSend(chatInput?.value, 'chat'); });

      document.querySelectorAll('.chip-btn[data-prompt]').forEach((chip) => chip.addEventListener('click', () => Views.handleSend(chip.dataset.prompt, 'home')));
      document.getElementById('history-search-input')?.addEventListener('input', () => Views.renderHistory());

      Views.renderSidebar(); Views.renderHomeGreeting(); Views.renderSettings();

      // Trigger flagship Drop → Ripple → Waveform Emblem launch animation
      Splash.play();

      CairoEngine.registerProvider(LiveProvider.createAdapter());
      const scrollEl = document.getElementById('messages-scroll');
      const jumpBtn = document.getElementById('scroll-bottom-btn');
      if (scrollEl && jumpBtn) {
        scrollEl.addEventListener('scroll', () => {
          const dist = scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight;
          jumpBtn.hidden = dist < 180;
        });
        jumpBtn.addEventListener('click', () => {
          scrollEl.scrollTo({ top: scrollEl.scrollHeight, behavior: 'smooth' });
        });
      }

      window.CairoPlatform = Object.freeze({
        name: Config.platform, studio: Config.studio, creator: Config.creator,
        assistant: Config.assistant, version: Config.version, stage: Config.stage, mode: Config.mode,
        registerProvider: (adapter) => CairoEngine.registerProvider(adapter)
      });
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => App.init());
  else App.init();
})();
