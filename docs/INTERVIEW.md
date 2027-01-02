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

**Isn't it unsafe to have the rules in the browser?**
Only the demo account uses them there. For real accounts the server runs the same file, and works out who you are by itself.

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

## The API (`src/app/api`, `src/server`)

**What happens when someone clicks Pay?**
The browser sends the move and the deal's version, with the login token. The server asks Supabase whose token it is, loads the deal, works out which side that person is on, runs the rule, then saves through one database function.

**What if the browser lies about its role or the amount?**
Nothing. The server never reads those fields for a move. The side comes from the database and the amount from the deal. A test sends false ones and checks they are ignored.

**What happens if two clicks arrive at the same moment?**
Both read the same version, but the database locks the row while it saves the first. The second then has an old version and gets a 409. A test sends both together.

**Why does a stranger get "not found" instead of "not allowed"?**
"Not allowed" would confirm that the deal exists.

**How do invite links work?**
The code is an *HMAC*: a value calculated from the deal's id and our secret key. The database keeps only its hash, and wipes it when the link is used. We can show the creator the same link again without storing it.
*Trade-off:* if we change the secret key, links nobody has used yet stop working.

**How do you test it?**
The tests send real requests to the real routes, with the real SQL running on PGlite. Only the small file that talks to Supabase is replaced.

## The screens (`src/lib/deals.ts`)

**How can the demo and real accounts share the same screens?**
The screens ask one file for deals and send it moves. That file uses the browser's storage for the demo and the API for real accounts.

**How does the buyer see that the seller answered?**
The page asks the server again every 10 seconds, and when you come back to the tab. A small library called SWR does this.
*Trade-off:* a change can take 10 seconds to show. A live connection is faster but needs more parts, and nobody loses money by waiting.

**What if someone acts on an old screen?**
The move carries the version they were looking at. If the deal changed since then, the server refuses, and the page says so and shows the new state.

## Login (`src/lib/auth.ts`)

**How does it work?**
Supabase checks the password and gives the browser a signed token. Our server checks that token on every request. What the screen shows is never proof of who you are.

**Where is the token kept?**
In the browser's local storage.
*Trade-off:* it's simple and can't be sent by another website by accident, but a script injected into our page could read it. Cookies the page can't read would be safer against that, and need more setup.

**What bug did you find while building it?**
If you pressed Log in before the page's JavaScript loaded, the browser would put the password in the web address. The button now stays off until the page is ready.

## Automatic checks (`.github/workflows/ci.yml`)

**What is CI?**
*Continuous integration*: on every push, GitHub starts a clean computer, installs the project, then runs lint, the tests and the build. A red mark means something broke.

**Why, if you already run the tests yourself?**
I can forget, or something can work only on my computer. GitHub starts from nothing, on Linux, so it catches missing files and wrong letter case in file names.

**Does it need your secret keys?**
No. The tests bring their own database, and the app must build without keys. Then no key can leak from there.
*Trade-off:* CI doesn't check that the real Supabase project is set up correctly.
