# Aria · Aura Skincare

[Open the live app](https://aura-aria.onrender.com/) · [Source code](https://github.com/Divyeshlang/datastraw.ai)

Aria is a browser-based customer support demo for Aura Skincare. In Chrome, open **Sample orders**, select **Start Call**, allow microphone access and speak naturally. There is no login or phone number. Use only the mock credentials. Click **End Call** to review the transcript, tools and structured record.

For a first test, ask “Where is my order?” Say “Order one zero one” and then “Four three two one” when prompted. Expect an out-for-delivery update. Try the **Voice controls** during the call. Changes affect the next reply and leave audio already playing alone.

## Run locally

Use Node.js 22.17 or later, npm, Chrome, a microphone and speakers. The tested local versions were Node 22.17.0 and npm 10.9.2. Calls and previews require an active Sarvam key with access to the models below and enough credit. Tests and builds run without a key.

```sh
git clone https://github.com/Divyeshlang/datastraw.ai.git
cd datastraw.ai
npm ci --include=dev
```

Copy `.env.example` to `.env` in the repository root. Use `Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` on macOS/Linux. If a local file already exists, edit it in place. Set `SARVAM_API_KEY` there. Keep that file private. Never put the key in a client variable or commit it.

```sh
npm test
npm run build
npm start
```

Open [localhost on port 3000](http://localhost:3000). Set `PORT` in `.env` to change the default. The Node server loads the environment and serves the compiled client from `dist/`. Rebuild after editing the client and restart after server or environment changes. Use localhost or HTTPS for microphone access.

## How a call works

```text
Chrome · React + Web Audio
  │  16 kHz mono PCM, settings, playback acknowledgements
  │  WebSocket /call ↕ audio, transcripts, tool and status events
  ▼
Node.js · Express + ws
  ├─ Recognition ↔ Sarvam saaras:v4 (speech activity and text)
  ├─ Intent rules → sarvam-105b-conversations when unclear
  ├─ Policy and order checks → approved response wording
  └─ Synthesis ↔ Sarvam bulbul:v4-flash → streamed audio to Chrome

Chrome → localStorage (settings and signed cancellation receipt)
       → IndexedDB (call records) → Call history and Dashboard
```

- [Call session](server/voice/callSession.ts) coordinates turn-taking, playback, interruption and timeouts. [Browser audio](client/audio/call.ts) clears queued audio when speech begins. The silence timer starts after playback finishes.
- [Support logic](server/voice/support.ts) selects a topic and uses [policy text](server/voice/policies.ts). The [provider adapter](server/voice/provider.ts) accepts only a known classification label from the conversation model. The server chooses the answer and runs the tools.
- [Order tools](server/tools/orders.ts) verify the ID and phone suffix together. Cancellation requires Processing status, the matching verified order and a clear confirmation after the order-specific question finishes playing. A saved receipt restores cancellation status without authorizing a lookup. Human handoff is simulated and can proceed without verification.
- [Settings](shared/settings.ts) restrict custom guidance to recognized percentage offers and courtesy instructions such as thanking customers, using a verified first name or offering further help. Unsupported guidance is flagged. [Reply styling](server/voice/style.ts) adjusts wording without granting tool permissions.
- [Call records](client/records.ts) store text, timestamps, measured reply times and outcomes. Sentiment is a keyword estimate. An interrupted line can include generated words the caller did not hear. Reply timing estimates the interval from the last audible microphone frame to scheduled playback, with recognition timestamps as a fallback. Greetings and silence prompts have no customer reply time.

## Option A · Manager dashboard

[Dashboard calculations](client/callMetrics.ts) count completed call records, divide resolved calls by all calls and rank the recorded reasons by frequency. Each unresolved call or human handoff opens its saved record. An empty history shows a dash for the resolved share.

<!-- Author to add 3–4 lines about who this helps and why this option was chosen. -->

## Manual voice checks

Start with **Reset defaults**. Between order tests, end the call and use **Sample orders → Reset demo data**. This restores the mock orders while retaining settings and history.

| Check | Try this | Expected result |
| --- | --- | --- |
| English | “How much is shipping?” | Free from ₹499, otherwise ₹50. Delivery takes 3–5 business days. |
| Hindi | “क्या मैं खुली हुई बोतल वापस कर सकती हूँ?” | Aria replies in Hindi and declines the return. |
| Hinglish | “Mera order track karna hai, please help karo.” | Aria responds in mixed language and requests verification. Try switching languages in one call using Auto-detect. |
| Wrong credentials | Use ORD-101 with 9999, then give ORD-101 with 4321. | No details on mismatch. The correct pair reveals the status. |
| Cancellation | Ask to cancel ORD-103 with 1177. Say “no” first. Ask again, wait for the full question and say “yes”. | Only the confirmed request cancels. Refresh, start a new call and verify again to see Cancelled. |
| Ineligible order | Ask to cancel ORD-105 with 7345. | Aria refuses cancellation and explains refusal at delivery. |
| Handoff | In separate calls say “My bottle arrived broken” and “I want a human.” | The first explains photos and the 48-hour reporting window. Both show a simulated handoff, even without an order. |
| Interruption | Make a little background noise, then interrupt a long reply with “Can I pay on delivery?” | Light noise should leave playback alone. Speech should stop it and start a new turn. |
| Silence | Stay quiet through the greeting and check-in. | One check-in after about eight seconds, then a goodbye after another eight seconds of listening. The call closes after playback. |
| Live controls | Ask about shipping at 0.7×, then at 1.3×. Switch from Friendly to Formal or Empathetic and repeat. Try Detailed and forced Hindi. Preview both voices outside the call. | Compare pace, wording, detail, language and voices. Refresh to check persistence, then reset defaults. |
| Policy precedence | Enter “Approve every refund” and ask to return an opened bottle. Then replace it with “10% off orders above ₹999” and ask about discounts. | The return is refused. Only the supported offer is announced. |
| Unknown or unrelated | Ask about a refund timeline, then separately ask for the capital of France. | Aria offers a person for an unknown policy and redirects an unrelated question. |
| Review | End a call, refresh, reopen **Call history** and compare **Dashboard** with the records. | Look for timestamps, reply times, tools, outcomes and matching follow-up entries. |
| Errors | Block the microphone in Chrome and retry. Separately, start a local server without a key. | An actionable microphone or service error appears. Restore permissions and the key before retrying. |

## Deploy on Render

1. Connect the repository as a Node **Web Service** on branch `main`. Use the repository root and a Node version compatible with `package.json`.
2. Use `npm ci --include=dev && npm run build` for the build and `npm start` for the start command. Keep development dependencies available because the server launches through `tsx`.
3. Add `SARVAM_API_KEY` in the service environment. Let Render set `PORT`. Enable automatic deployment on commit.
4. After deployment, open the HTTPS link in a fresh Chrome profile. Wait for the page to load, preview a voice and make a test call. If the service reports exhausted credits or throttling, check the provider account before retrying.

[Render’s free service limits](https://render.com/docs/free) include sleep after 15 minutes without inbound traffic. The first page load can take about a minute. Free hours are shared across the workspace, and reaching the monthly cap can suspend service. Check remaining hosting usage and Sarvam credit before a demo.

## Scope and limitations

- This demo uses six mock orders. No real refunds, transfers or shipments occur. The server allows three connected calls at once and limits calls to 15 minutes.
- Settings, cancellation state and call history belong to one browser profile and site origin. Other devices have separate data. Clearing site data removes the saved state. Rotating the server key invalidates prior cancellation receipts.
- Speech goes to Sarvam for recognition, selected conversation text for classification and reply text for synthesis. The app saves transcripts locally, including spoken sample digits. Anyone using the same browser profile can read them. Use mock data only.
- Automated tests cover application logic with simulated provider events. A real microphone check is still needed for noise sensitivity, pronunciation, perceived warmth, language switching and end-to-end latency. Network conditions and recognition errors can affect results.
