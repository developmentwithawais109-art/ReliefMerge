# ReliefMerge AI

**[Open the live demo](https://reliefmerge.awaiscoding-6990.chatgpt.site)** · Private preview; sign in with an authorized ChatGPT account.

A local, single-coordinator hackathon MVP for turning fictional relief notes into verified demand. Based on the approved ReliefMerge Figma design: an operator inbox, an original-note panel, side-by-side duplicate review, and a demand summary.

## Run locally

Requirements: Node.js 22.13+ (Node 24 LTS recommended). There are no third-party packages and no credentials.

```sh
npm start
```

Open http://127.0.0.1:4173 in Chrome or another recent browser. Run `npm test` to check extraction, both duplicate outcomes, input validation, and persistence. Set `PORT` if 4173 is in use. The SQLite file is created at `data/reliefmerge.sqlite` by default; set `RELIEFMERGE_DB` to use another path.

## Two-minute demo

1. Open the inbox. Four fictional reports are preloaded. R01 and R02 describe Group A's 50 ration packs, R03 is Group B's separate 30 packs in the same village, and R04 asks about distribution timing.
2. Open R02 and choose **Compare original notes**. **Confirm duplicate** preserves both originals, links R02 to R01, and shows **80 ration packs**. The timing question remains available in the inbox and is not counted.
3. **Reset demo** restores the samples. Choose **Keep separate** instead to see **130 packs** after verifying a separate request.
4. Choose **Add report**, select Field desk, and paste `Chak 52 needs 20 water kits at the community centre.` Refresh, reopen the saved row, check the suggested fields, and verify it. The demand summary keeps water kits and ration packs separate.

## Scope and next steps

- Operator-entered notes are intentional in this first build. There is no live WhatsApp, Meta, or n8n integration.
- Suggestions use local rules for common English and Roman Urdu examples. Unsupported or ambiguous cases remain unverified. A coordinator must review a request or explicitly confirm a duplicate. There is no external AI service.
- This version binds to localhost by default and has no authentication or tenant isolation. Use sample notes only. Do not expose this build to the internet or enter real relief reports.
- The hosted demo uses a persistent D1 database for fictional sample sessions. This repository contains the local Node.js/SQLite build. No external messaging channel or NGO is connected.
- Keep the initial verified baseline on `main`; use feature branches such as `feat/whatsapp-intake` for later work.
