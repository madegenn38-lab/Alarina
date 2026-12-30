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

**What if the buyer never confirms?**
Three days after delivery the seller can claim the money. A dispute stops that, because the deal is no longer in the "delivered" stage.
*Trade-off:* the seller has to click. An automatic release would need a job that runs on a timer, and that can fail quietly.

**Why is the fee saved on the deal?**
If we change our prices, old deals must keep the fee both people agreed to. A refund gives back exactly what was paid.

**Is this secure now?**
No. It still runs in the browser, where anyone can change the code. The server has to run the same rules and work out who you are by itself.

## The database (`supabase/migrations/0001_deals.sql`)

**What stops a double click from paying twice?**
Every deal has a version number that goes up on each change. The second click arrives with the old number and is refused. Even without that, the ledger has a *unique index* that allows only one release or refund per deal.

**How do the deal and the ledger stay in step?**
A *trigger* writes the ledger row in the same *transaction* that moves the deal. If one fails, both are undone.

**Why check the rules in the database if TypeScript already does?**
A bug or a second script could skip the TypeScript. This is called *defence in depth*.
*Trade-off:* the list of stages exists twice, so tests cover both.

**Can someone read the tables from the browser?**
No. The browser's key has no access to any table. Even our server can only write through three functions.

**How do you test SQL?**
The tests run the real file on PGlite, a Postgres that runs in memory.

## Login (`src/lib/auth.ts`)

**How does it work?**
Supabase checks the password and gives the browser a signed token. Our server will check that token on every request. What the screen shows is never proof of who you are.

**Where is the token kept?**
In the browser's local storage.
*Trade-off:* it's simple and can't be sent by another website by accident, but a script injected into our page could read it. Cookies the page can't read would be safer against that, and need more setup.

**What bug did you find while building it?**
If you pressed Log in before the page's JavaScript loaded, the browser would put the password in the web address. The button now stays off until the page is ready.
