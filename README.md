# Alarina

[![CI](https://github.com/madegenn38-lab/Alarina/actions/workflows/ci.yml/badge.svg)](https://github.com/madegenn38-lab/Alarina/actions/workflows/ci.yml)

Alarina is an escrow app. It holds the buyer's payment until the seller delivers, so two people who don't know each other can make a deal and neither has to go first.

> **Payments are simulated.** Clicking Pay records a payment in the database, but no real money moves. Please don't use this for a real sale.

![A deal page. The seller has delivered, and the buyer can confirm and release ₦250,000 or report a problem.](docs/deal-page.png)

## The problem

Someone in Lagos finds a designer online. If they pay first, the designer can disappear. If the designer works first, the client can disappear. With escrow, a third party holds the money and pays it out only when the buyer confirms the work or a reviewer settles the argument.

## What it does

- **Agree on terms.** Create a deal and send the other person an invite link that works once. Either side can counter until both agree. After that, the terms are locked.
- **Hold the payment.** The buyer pays the price plus a 1.5% fee (minimum ₦500, maximum ₦25,000).
- **Release it.** The buyer confirms delivery. If they say nothing for 3 days, the seller can claim the money.
- **Settle disputes.** Either side can open one and add messages and links. A reviewer then pays the seller or refunds the buyer in full, including the fee.

```mermaid
stateDiagram-v2
    state "Awaiting payment" as Awaiting
    state "In progress" as Progress
    [*] --> Negotiating
    Negotiating --> Awaiting: offer accepted
    Negotiating --> Cancelled: either side
    Awaiting --> Progress: buyer pays
    Awaiting --> Cancelled: either side
    Progress --> Delivered: seller delivers
    Progress --> Disputed: either side
    Delivered --> Completed: buyer confirms, or seller claims after 3 days
    Delivered --> Disputed: either side
    Disputed --> Completed: reviewer pays the seller
    Disputed --> Cancelled: reviewer refunds the buyer
```

## How the money is kept safe

- **The server decides everything.** It takes your identity from your login token and your side from the database. A role, amount or status sent by the browser is ignored.
- **The rules are checked twice.** TypeScript decides who may do what, then Postgres refuses any impossible move.
- **The deal and the ledger change together.** Both are saved in one transaction, or neither is. Ledger rows can't be edited or deleted.
- **A deal pays out once.** Every save carries a version number, so a second click is refused. A unique index in the database also blocks a second payout.
- **The browser can't touch the tables.** Its key is only good for logging in.

## Try it

You need Node.js 24 or 26.

```bash
git clone https://github.com/madegenn38-lab/Alarina.git
cd Alarina
npm install
npm run dev
```

Open http://localhost:3000/login and choose **Continue with the demo account**. It needs no setup, saves only in your browser, and lets you play both sides of a deal.

### With real accounts

1. Create a free project on [Supabase](https://supabase.com).
2. Paste all of [`0001_deals.sql`](supabase/migrations/0001_deals.sql) into its SQL editor and run it.
3. Copy `.env.example` to `.env.local` and fill in the three values from the project's API settings.
4. Restart `npm run dev` and sign up.

To review disputes, sign up with a separate account and run this in the SQL editor:

```sql
insert into admins (user_id) select id from auth.users where email = 'you@example.com';
```

## Tests

```bash
npm run lint
npm test
npm run build
```

The tests try every action, at every stage, as each side of the deal. They also send real requests to the API routes, with the real SQL running on an in-memory Postgres, so they need no keys. GitHub runs all three commands on every push and pull request.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/lib/deal-rules.ts` | Every rule about who can do what, and when |
| `supabase/migrations/0001_deals.sql` | The tables, the second check and the ledger |
| `src/app/api`, `src/server` | The API |
| `src/lib/deals.ts` | How the screens load deals and send moves |
| `src/components` | The screens |
| `docs/PLAN.md` | The full plan and its trade-offs |

Built with Next.js, React, TypeScript, Supabase (Postgres and login) and Vitest.

## Limits

- Payments and payouts are simulated. Paystack in test mode is next.
- There is no page that lists open disputes yet. A reviewer opens a disputed deal by its address.
- Refunds are full, never partial.
- Evidence is text and links, with no file uploads.
- Nobody gets an email when a deal changes. An open page checks for changes every 10 seconds.
