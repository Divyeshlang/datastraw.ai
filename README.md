# Aria · Aura Skincare

[Open the live app](https://aura-aria.onrender.com/) · [Design decisions](DECISIONS.md) · [Source code](https://github.com/Divyeshlang/datastraw.ai)

Aria answers calls for a mock skincare shop in English, Hindi and Hinglish. Customers can track an order, ask about returns or request a cancellation. A support manager can change how Aria speaks during a call and review what happened afterwards.

## Try a call in Chrome

1. Open **Sample orders**, click **Start Call** and allow microphone access. No login or phone call is needed. Use only the sample details.
2. Ask “Where is my order?” Say “Order one zero one” when prompted. Aria should still be asking for verification at this point.
3. Say “Four three two one”. You should now hear that the order is out for delivery.
4. While Aria speaks, switch the tone to **Formal** and ask about shipping. Listen for the change in wording on the next reply.
5. Click **End Call**. Compare the transcript with the tools used. The lookup should appear only after you supplied both pieces of information.

## Run locally

Use Node.js 22.17 or later, npm, Chrome, a microphone and speakers. The tested local versions were Node 22.17.0 and npm 10.9.2. Calls and previews require an active Sarvam key with access to the models below and enough credit. Tests and builds run without a key.

```sh
git clone https://github.com/Divyeshlang/datastraw.ai.git
cd datastraw.ai
npm ci --include=dev
```

Copy [`.env.example`](.env.example) to `.env` in the repository root. Use `Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` on macOS/Linux. If a local file already exists, edit it in place.

| Variable | Where it is used |
| --- | --- |
| `SARVAM_API_KEY` | The Node server uses this for speech recognition, intent classification and voice synthesis. Set it in your private `.env` or Render environment. Keep it out of browser code and Git. |
| `PORT` | Optional local HTTP and WebSocket port. Defaults to 3000. Render supplies its own value. |

```sh
npm test
npm run build
npm start
```

Open [localhost on port 3000](http://localhost:3000). The Node server loads the environment and serves the compiled client from `dist/`. Rebuild after editing the client and restart after server or environment changes. Use localhost or HTTPS for microphone access.

## Architecture diagram

Chrome and the Node.js server share one WebSocket at `/call`. Chrome streams microphone audio and voice settings to the server. Aria’s voice, transcript and tool events travel back over the same connection.

```mermaid
flowchart TB
    subgraph browser["Chrome · React and Web Audio"]
        prefs[("localStorage<br/>Settings and cancellation receipt")]
        ui["Voice controls, microphone<br/>and audio playback"]
        history[("IndexedDB<br/>Call records")]
        review["Call history and dashboard"]
        prefs <--> ui
        ui -->|Completed call| history
        history --> review
    end

    subgraph backend["Node.js on Render · Express and ws"]
        session["Call session<br/>Turn-taking and interruptions"]
        support["Intent routing and policy checks"]
        tools["Order lookup, cancellation<br/>and simulated handoff"]
        session -->|Customer transcript| support
        support <-->|Tool calls and results| tools
        support -->|Reply text| session
    end

    subgraph sarvam["Sarvam AI"]
        stt["Speech recognition<br/>saaras:v4"]
        llm["Intent classification<br/>sarvam-105b-conversations"]
        tts["Speech synthesis<br/>bulbul:v4-flash"]
    end

    ui <-->|WebSocket /call| session
    session <-->|Audio and speech events| stt
    support -.->|Only if intent is unclear| llm
    llm -.->|Topic label| support
    session <-->|Reply text and streamed audio| tts
```

The server keeps the API key and decides which actions are allowed. The conversation model can suggest a topic, but only server code can verify a caller or cancel an order. The dashboard reads saved calls from the current browser profile.

### Follow a cancellation through the code

Suppose someone says “Cancel order 103” and then interrupts Aria with “yes”. Should the order be cancelled? The answer depends on whether the caller heard the whole confirmation question.

1. **Capture speech.** The [microphone worklet](public/mic.js) sends 40 milliseconds of raw audio at a time. [Browser audio](client/audio/call.ts) passes each chunk over one open WebSocket. Replies travel back over that same connection.
2. **Understand the request.** [Support logic](server/voice/support.ts) recognizes common requests directly. For unclear wording, the [provider adapter](server/voice/provider.ts) asks the model to pick a topic from a fixed list. The server uses that topic to select [policy wording](server/voice/policies.ts) and decide which checks to run.
3. **Verify the caller.** The server calls `get_order_details` with the order ID and last four phone digits. If the pair matches and the order is still Processing, Aria names the order and asks whether to cancel it.
4. **Wait for the question to finish.** The [call session](server/voice/callSession.ts) sends a `drain` event when the last audio chunk leaves the server. The browser still has audio queued. It sends `played:<id>` only after playback finishes. An interruption changes the reply ID, so a late acknowledgement for the old question cannot authorize cancellation.
5. **Check again before changing the order.** [`cancel_order`](server/tools/orders.ts) checks the verified order, its current status, the pending confirmation and the caller’s answer. An early “yes” fails. A clear “yes” after the full question can succeed once.

To try this yourself, reset the sample orders and use ORD-103 with 1177. Compare the result with the [playback tests](tests/call.test.ts) and [order tests](tests/support.test.ts). After a successful cancellation, the browser stores a signed receipt. A later call can restore the cancelled status, but the caller still has to verify the order again.

### Other useful starting points

- [Call timing](server/voice/turns.ts) starts the silence timer after playback. Aria checks in once and then says goodbye. A caller can also ask for a simulated human handoff without knowing an order ID. In both cases the browser waits for the final audio, receives `ended` and closes the socket with normal status `1000`.
- [Settings](shared/settings.ts) restrict custom guidance to recognized percentage offers and courtesy instructions such as thanking customers, using a verified first name or offering further help. Unsupported guidance is flagged. [Reply styling](server/voice/style.ts) adjusts wording without granting tool permissions.
- [Call records](client/records.ts) store text, timestamps, measured reply times and outcomes. Sentiment is a keyword estimate. An interrupted line can include generated words the caller did not hear. Reply timing estimates the interval from the last audible microphone frame to scheduled playback, with recognition timestamps as a fallback. Greetings and silence prompts have no customer reply time.

## Option A · Manager dashboard

I chose the dashboard because a support manager needs a quick way to answer “Which customers still need help?”
In one test, Aria answered the shipping question correctly, but the caller eventually asked for a person.
That call belongs in follow-up. The manager can open the transcript directly from the list and see how the conversation changed.

The [dashboard](client/callMetrics.ts) counts each saved call once, ranks reasons by frequency and divides resolved calls by all calls. With three calls, one resolved, one unresolved and one handed off, the manager sees **33.3% resolved** and **two follow-ups**. An empty history shows a dash for the percentage.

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
- The six manual Chrome scenarios passed in the tester’s microphone run. In one call, 15 timed replies ranged from 0.50 to 1.66 seconds and averaged 1.15 seconds. These are estimates from one call. Microphone noise, recognition and network conditions can change the result.
- In one interrupted handoff, a second request for a person triggered a second `transfer_to_human` entry. The tool log counts invocations. The dashboard counts that conversation as one call.
