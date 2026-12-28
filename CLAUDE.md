# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

FLAZER AI Sales Manager: a text and voice assistant for a corrugated packaging manufacturer's site (flazer.az), answering in RU/AZ/EN/TR. Node.js 20+, ES modules, plain `node:http`, no framework, no build step, no linter. The only dependencies are `@elevenlabs/elevenlabs-js` and `pg`.

This is its own git repo. It is usually checked out as `assistant/` inside the Flazer site project, whose root is not a git repo and has its own `CLAUDE.md`. Docs, code comments and commit messages are mostly Russian; write user-facing docs in Russian.

**Pushing to `dev` deploys**: Render publishes https://ai.bahram.site from `dev` once GitHub Actions passes.

## Commands

```sh
cp .env.example .env && npm install
npm start                              # http://127.0.0.1:3030; without DATABASE_URL state is in memory
npm test                               # ElevenLabs and the LLM are mocked; no keys needed
node --test test/order-flow.test.mjs   # one file
node --test --test-name-pattern="SlidingWindowLimiter" test/assistant.test.mjs   # one test/describe
TEST_DATABASE_URL=postgres://… npm test   # also runs PgStore tests (skipped otherwise); use a separate empty DB
npm run crawl -- <url>                 # re-crawl the site into data/knowledge.json
npm run migrate                        # migrations/*.sql → DATABASE_URL (also applied on server start)
npm run usage -- --day YYYY-MM-DD      # token spend; --conversation <uuid> prints a transcript
npm run deploy:test                    # Docker Compose with .env.test (deploy:prod: .env.production); separate DBs
```

CI also runs `node --check` on `public/*.js` and `integrations/php/ai-widget.js`, tests on Node 20 and 22 with PostgreSQL 17, and a Docker build with a `/api/health` smoke test.

### Eval (answer quality)

**LLM runs spend the owner's OpenAI balance (about $15 on 23.12.2026, mostly the judge): name the expected cost and get consent first.** `--retrieval` and `--engine templates` do not call the model. **Before any paid run read `prompts/paid-eval-rules.md` and follow it**: one set at a time; the runner stops itself (exit code 1, report saved) on template answers, API or judge errors and Ctrl+C.

Runs against a running server, except `--retrieval`. Reports go to `evals/reports/`.

```sh
npm run eval -- --engine templates --label x    # without the LLM (one run per phrase)
npm run eval                                    # with the LLM: 3 runs per phrase, majority wins, second model judges; costs money
npm run eval -- --set evals/dialogues.json      # multi-turn dialogues
npm run eval -- --only d01,d02                  # selected ids; also --lang, --category, --runs, --base-url
npm run eval -- --retrieval                     # offline: does retrieval find the needed fact
```

`phrases.json` and `dialogues.json` are the working sets; `phrases-factory.json` (RU/AZ/EN/TR) covers the factory's answers in `FACTORY_FACTS`. `--max-cost <usd>` stops a run at a spend cap. Two LLM evals at once exceed the server's `LLM_REQUESTS_PER_MINUTE` (60) and get template answers: raise it for the run. `phrases-blind.json` is model-written (`npm run eval:blind-set`); regenerate it after fixing anything it revealed. `phrases-control.json` and `dialogues-holdout.json` measure unseen wording: do not tune answers against them. `--engine` and `--model` work only for an admin (`ADMIN_TOKEN`, or loopback outside production).

### Voice agent sync

`npm run sync-agent -- --site https://flazer.az` pushes the prompt, limits, knowledge base and pronunciation dictionary to ElevenLabs. One ConvAI agent is **shared by all environments, including the live one**, so a sync from a laptop takes effect everywhere at once. Changes to the voice prompt or `CONVAI_*` limits have no effect until a sync.

## Text chat flow

`server.mjs#handleChat` → `ChatService.handle` (`chat-service.mjs`):

1. **Limits and history.** `usage-limits.mjs` enforces daily limits per visitor and subnet (days are counted in Baku time). History lives on the server by `conversation_id` (`store.mjs`: `PgStore` and `MemoryStore` share one API, so change both). The browser never sends history.
2. **Screening without the LLM.** `chat-guard.mjs#screenMessage` answers greetings, thanks, gibberish, repeats, off-topic messages and prompt injection. It is deliberately narrow and also runs when no LLM is configured.
   `overview.mjs` runs before it: “tell me everything” gets a fixed short overview, then “yes” / “continue” walks through four parts; the server picks the part from the visitor's messages, the model only words it.
3. **Engine.** Complaints, messages with contact details and answers to “what is your name?” always go to templates (a lead needs a name plus phone or e-mail; `order-flow.mjs#readContact`). `directReply` answers “who is the director” and “mm or cm?” without the LLM. Otherwise the LLM answers if it is configured and within budget.
   - **LLM:** `rag.mjs` (BM25/FEFCO over chunks from `chunker.mjs`) → `prompt.mjs` (fixed system prompt first for provider caching, then history, then `<site_data>`) → `llm.mjs` (OpenAI-compatible streaming, OpenAI `gpt-6-luna` by default; the `strong` tier handles navigation requests). `ReplyFilter` releases whole sentences and replaces any price, spec, lead time, payment or delivery promise, working hours, staff name, phone, link and so on that is not in the sources; a sentence with words of another language is held back with everything after it and rewritten once by the model. `open_page` is allowed only when the visitor asked for a page (`mayOpenPage`; otherwise `tool_choice: none`) and only if `kb.resolvePage()` knows the URL. Every attempt is journaled in `llm_requests`.
   - **No LLM** (no key, failure before any text, budget exhausted): `site-answers.mjs#findNavigationPage` opens pages; `sales-dialogue.mjs#generateSalesReply` gives rule-based replies, using `order-flow.mjs` (order memory: product → dimensions → quantity → name + phone or e-mail) and verbatim site sentences from `site-answers.mjs#findSiteAnswer`. The live service may run without an LLM key, so this path is not just a fallback: keep it good.
4. **Output.** SSE events `meta`/`delta`/`action`/`done`/`error`, or a single JSON without `stream`.

The LLM gets the order state and the next question to ask as `<order_state>` (`sales-dialogue.mjs#getOrderState`), so both engines run the same order flow. For questions about terms (payment, delivery, defects, contacts) `aside` tells it to answer without a follow-up question.

Page buttons under a reply come from `rag.mjs#sourcesFor`, separately from the fragments given to the model.

Order state is not stored: `readOrder` rebuilds it from the visitor's messages every turn.

## Voice

Off by default (`VOICE_ENABLED=false`): stage 1 is text only. The server returns 403 on `/api/session`, `/api/tts`, `/api/transcribe`, and both clients show voice controls only when `/api/config` has `features.voice`.

`elevenlabs-service.mjs` wraps STT (Scribe v2), streaming TTS and signed ConvAI URLs, and builds the agent (`buildAgentPayload`, including its `open_page` client tool; clients verify URLs via `GET /api/resolve-page`). `voice-profile.mjs` holds voice IDs, emotion profiles, pronunciation rules and `normalizeTextForTts()`.

## Rules that span files

- `sales-knowledge.mjs` holds the verified facts and contacts and wins over the crawled site when they disagree. Text and voice prompts are both built in `prompt.mjs` from it. `cleanSiteText` strips superseded phones, e-mails, staff and capacity from crawled pages at index time. `FACTORY_FACTS` holds facts only; how to answer goes into `FACT_RULES`. The factory's answers (`FACTORY_FACTS`) are repeated as four-language templates in `fact-answers.mjs`: change both. Glue composition and staff names other than the director and sales manager are internal: keep them out of the prompt.
- Visitor-facing system messages live in `messages.mjs` in all four languages. SDK and provider error text must not reach the browser.
- `/api/tts` speaks only text signed by the server (`ttsToken`, `greetingTtsToken`; `tts-guard.mjs`). Any new place that speaks text needs a token from the server. Likewise `POST /api/leads` needs a server-issued `leadToken` (`lead-guard.mjs`).
- Leads are stored in `data/leads.json`, not PostgreSQL. `leads.mjs` delivers them to a webhook, Telegram (`telegram.mjs`) and e-mail via Resend (`email.mjs`) with shared retries; all are off until configured, and replies promise a manager's call only when at least one is on. Lead writes, lead limits and budget reservations are coordinated in memory: run a **single process**.
- With `APP_ENV=production` the server refuses to start on unsafe config (missing or weak secrets, no database, no daily spend cap, `ALLOWED_ORIGINS=*`, half-configured Telegram/Resend): see `configProblems` in `config.mjs`. New settings go into `config.mjs` and `.env.example`, plus `render.yaml` and the `.env.*.example` files where relevant. Keep secrets out of `getPublicConfig()`.
- A crawl that finds no pages, or less than half the previous count, does not replace the knowledge base (`/api/crawl?force=1` overrides).

## Clients

- `public/` is the standalone UI and the iframe variant (`index.html` + `widget.js`); navigation goes through `postMessage`.
- `integrations/php/` holds the canonical Shadow DOM widget (`ai-widget.js`) and same-origin PHP proxy (`ai-assistant.php`, which blocks admin routes). The site uses copies in `../local-site/assets/apps/`. Копии в `../local-site/` обновляет владелец проекта; без его просьбы ничего вне `assistant/` не менять. When the widget changes, tell them to copy both files and bump `?v=` in `../local-site/assets/apps/js/scripts.js`.
- A chat or voice behaviour change usually has to be made in both clients.

## Docs

- `prompts/paid-eval-rules.md`: rules for paid eval runs: costs, server settings, order, past mistakes.
- `README.md`: setup, limits table, HTTP API, updating site content.
- `DEMO.md`: stage 1 demo script: questions with expected answers, lead scenario.
- `STAGE1.md`: stage 1 status, eval results, known misses. `TZ_STATUS.md`: status against the full spec.
- `DEPLOY_RENDER.md`: Render, client IP handling, CI/CD, normal and temporary visitor limits (section 9). `CONNECT_LIVE_SITE.md`: embedding on flazer.az and on the test copy https://flazer-site.onrender.com (repo `BZBaXraM/frazer`).
- `CUSTOMER_QUESTIONS.md`: open contradictions in the customer's materials; check it before changing a business fact.
- Codes such as `H1` or `M5` in comments and tests refer to `CODE_REVIEW.md` and `CODE_REVIEW_STAGE1.md` in the parent project.
