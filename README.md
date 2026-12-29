# Cairo v1.0 — K-Intelligence (Offline Premium)

**Cairo** is a personal assistant web application built by **Sibonelo Kheswa** (self-made web developer) under **K-Apps Studio**, powered by **K-Intelligence** (*"Intelligence that feels natural."*).

This **Phase One — Offline Premium** release runs completely locally in any modern browser using pure **HTML5, CSS3, and Vanilla JavaScript (ES6+)** with zero frameworks, no build step, no `eval()`, and no external API dependencies.

## Features

- **Flagship Launch Animation (~3.9s):** Raindrop → concentric ripple burst → circular emblem ring → 5-bar Cairo waveform assembly → ambient bloom and wordmark reveal. Uses double `requestAnimationFrame` for reliable playback on load, tap anywhere to skip, and replay buttons on the Home logo and About screen.
- **Offline Intelligence Engine (`CairoEngine`):**
  - Slang and typo normalization (`whats`, `whos`, `ur`, `u`, `bout`, `pls`, `thx`, `hru`, `wyd`, `wsg`, `wsup`).
  - No-repeat response rotation so Cairo feels natural across repeated prompts.
  - Follow-up conversation context (`lastTopic`, `lastResult`) for natural multi-turn prompts like *"Who made you?" → "What does he do?"*, *"And New Year's?"*, *"plus 10"*, *"double that"*, and *"half of that"*.
  - Creator, studio, and platform knowledge covering **Sibonelo Kheswa**, **K-Apps Studio**, **K-Intelligence**, privacy, free status, and future Phase Two plans, with optional follow-up suggestion chips.
  - Honest offline boundaries for live-only queries (weather, news, stock prices).
- **Word & Story Math (`WordMathSolver`):** Handles number words, percentages (`% off`), bill splits (`split X by Y`), verbal arithmetic, and multi-person story problems (e.g., apples given/taken).
- **Date & Holiday Intelligence (`DateIntelligence`):** Answers explicit dates (*"When is 1 January?"*), South African and global holidays, countdowns, and seasonal replies.
- **Battery Awareness:** Uses the Battery Status API (`navigator.getBattery()`) where supported with a graceful fallback.
- **Mini-Powers & Multilingual Chat:** Password generator, coin flip, dice roll, random number picker, local memory save/recall/delete, South African and global greetings/slang (*howzit, awe, heita, sawubona, molo, dumela, wagwan*), Spanish/French/Portuguese/German basics, jokes, and riddles.
- **5 Built-in Tools:** Calculator (`SafeMath` recursive-descent parser), Percentage, Unit Converter, Date & Time, and Text Utilities.
- **Workspace Persistence:** Full conversation history CRUD, local memory notes, dark/light theme toggle, JSON export/import backup, and live offline status indicator.
- **Phase Two Ready:** Exposes `window.CairoPlatform.registerProvider(...)` for plugging in live AI providers later without rewriting the UI.

## Files

- `index.html` — App markup and splash screen structure
- `style.css` — Theme variables, responsive Gemini-style layout, and launch animation keyframes
- `script.js` — `CairoEngine`, `WordMathSolver`, `DateIntelligence`, `SafeMath`, tools, storage, and UI controller
- `README.md` — Project overview and usage notes

## Running Locally

Open `index.html` directly in any modern browser (Chrome, Edge, Safari, Firefox), or open the single-file bundle `cairo-v1.html`. No server or installation is required.
