# Aria · Design decisions

## 1. Who uses Aria?

Aura Skincare customers call Aria to track an order, ask about returns or cancel an order. They can switch between English, Hindi and Hinglish during the same call. The support manager can adjust how Aria speaks and open a call from the dashboard to see why a customer still needs help.

## 2. What three choices did I make, and what did I reject?

### A. Streaming audio over a WebSocket

I ruled out uploading a recording after each turn because Aria needs to hear a caller interrupt mid-sentence. The [browser](client/audio/call.ts) streams audio in 40 ms chunks. When the caller interrupts, it clears queued audio. The [server](server/voice/callSession.ts) tracks each reply by ID so it can ignore a late playback notification from the interrupted reply.

### B. Checking cancellations on the server

I rejected relying on a prompt alone. What if the caller says “yes” before Aria finishes naming the order? The [cancellation tool](server/tools/orders.ts) requires a verified order in Processing and a clear confirmation for that specific order. The server accepts confirmation only after the browser reports that the question finished playing.

### C. Keeping call history in the browser

I chose [IndexedDB](client/history.ts) for this no-login demo. I ruled out a shared database because I’d need a way to control who could read each transcript. History survives a refresh, but anyone using the same browser profile can see it. A manager on another device can’t.

## 3. What did the AI get wrong, and how did I catch it?

During a voice test, the transcript read “Namaste, aap meri kya madad kar sakti hain?” Aria replied in English. The words looked right, but the language label said English. That pointed to a gap in the AI-assisted [language detection code](server/voice/turns.ts). It missed Hindi written in Latin letters.

I added checks for common Hindi words and mixed English vocabulary, then saved the failing phrase as a [regression test](tests/call.test.ts). When I repeated the call, Aria answered in Hindi.

## 4. What would break first with 50 calls at once?

The first bottleneck would be the [three-call limit](server/index.ts) on a single server. If all three slots stayed occupied, the other 47 callers would hear no greeting and see a busy message. That estimate comes from the code. I haven’t run a 50-call load test.

Before raising the limit, I’d check how many simultaneous audio streams the provider allows and measure how long callers wait for the first reply as traffic increases.
