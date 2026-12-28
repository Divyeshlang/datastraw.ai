# Aria · Design decisions

## Who uses Aria?

A customer wants to know where an order is or whether it can still be cancelled. They can ask in English, Hindi or Hinglish and switch languages halfway through the call. A support manager can change how Aria speaks and open the transcript when a customer still needs help.

## Three choices and their trade-offs

### 1. Stream audio over a WebSocket

Uploading a recording after each turn would be simple, but Aria needs to notice when someone starts talking over her.

The [browser](client/audio/call.ts) streams 40 ms of audio at a time and clears queued speech on interruption. The extra work is in the [server](server/voice/callSession.ts). It tracks each reply by ID so a late playback message from an interrupted reply can be ignored.

### 2. Keep order changes in server code

What if someone says “yes” before Aria finishes naming the order? A model following a prompt might accept that early answer.

Aria uses the model to classify unclear requests. The [cancellation tool](server/tools/orders.ts) checks the verified order, Processing status and a one-use confirmation tied to that order. Confirmation becomes available only after the browser reports that the question finished playing. The trade-off is that an unusual way of saying yes may require another attempt.

### 3. Save demo history in the browser

A shared database would need access controls to keep visitors’ transcripts separate. This demo has no login, so [IndexedDB](client/history.ts) stores calls in the current browser profile. History survives a refresh. Anyone sharing that profile can read it, and a manager on another device can't see it.

## A mistake caught during testing

The AI-assisted language detection code missed Hindi written in Latin letters. During a live test with synthetic speech, the recognizer returned “Namaste, aap meri kya madad kar sakti hain?” The transcript looked right, but Aria answered in English.

Comparing the transcript with the detected language narrowed the bug down to [language selection](server/voice/turns.ts). The fix checks for Hindi words written in Latin letters and looks for English words mixed in. The [regression tests](tests/call.test.ts) include the actual failing phrase. Repeating the call produced a Hindi reply.

## What happens if 50 people call at once?

[One server](server/index.ts) accepts three active calls. If those slots stay occupied, the other 47 callers get a busy message. That estimate comes from the code. I haven't run a 50-call load test. Before raising the limit, I'd check how many simultaneous streams the provider allows and measure reply times as traffic increases.
