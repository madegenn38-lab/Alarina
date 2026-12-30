# Interview notes

Short answers to questions I may get about this code.

## The deal rules (`src/lib/deal-rules.ts`)

**Why are the rules in their own file?**
They used to be mixed with the code that saves to the browser. Now each rule takes a deal and returns a new deal or a refusal, and touches nothing else. That makes it a *pure function*: easy to test, and the server can use the same file.
*Trade-off:* the store needs a small wrapper that runs a rule and saves the result.

**What was wrong before?**
Answering an offer didn't check the deal's stage. A finished deal could be reopened, paid again and released again. A dispute could also be released and then refunded.

**Why pass in the time and the ids?**
A function that reads the clock gives a different answer each time. Passing them in keeps the result predictable, so tests don't break at random.

**Why return an error instead of throwing one?**
A refused move is normal, not a crash. TypeScript makes the caller check `ok` before it can use the deal.
*Trade-off:* a caller can still ignore the result, so the screens must show the error.

**How do you know the tests are good?**
They try every action, at every stage, as both the buyer and the seller. Only the moves on one short list may pass. I also removed each check on purpose to see if a test failed. One didn't, so that case got its own test.

**Is this secure now?**
No. It still runs in the browser, where anyone can change the code. The server has to run the same rules and work out who you are by itself.
