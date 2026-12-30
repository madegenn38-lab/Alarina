# Alarina: plan

Alarina holds the buyer's payment until the seller delivers, so neither side has to go first. Payments are simulated or in Paystack test mode. No real money moves.

## Who uses it

- **Buyer** and **seller:** two people who don't know each other and agree on a deal.
- **Admin:** decides disputes. For now that is one person.

## Stages, and who can move a deal

| From | To | Who | What happens to the money |
| --- | --- | --- | --- |
| Negotiating | Awaiting payment | The side that received the last offer | |
| Negotiating | Cancelled | Either side | |
| Awaiting payment | In progress | Buyer pays | Amount + fee is held |
| Awaiting payment | Cancelled | Either side | |
| In progress | Delivered | Seller | |
| In progress | Disputed | Either side | Stays held |
| Delivered | Completed | Buyer confirms, or the seller claims after 3 silent days | Seller gets the amount, Alarina keeps the fee |
| Delivered | Disputed | Either side | Stays held |
| Disputed | Completed | Admin | Seller gets the amount, Alarina keeps the fee |
| Disputed | Cancelled | Admin | Buyer gets the amount and the fee back |

## Decisions

- **Joining:** the creator gets an invite link that works once. The other person logs in to join.
- **Fee:** 1.5% on top, paid by the buyer (minimum ₦500, maximum ₦25,000).
- **Terms:** locked once both sides agree.
- **Evidence:** text and links.
- **Login:** email and password, with Supabase.

## Tables

| Table | Holds |
| --- | --- |
| `deals` | The two people, the terms, the stage and a version number |
| `offers` | Every offer. Only one can be open per deal |
| `events` | The timeline. Never edited |
| `disputes`, `dispute_messages` | The case, its evidence and the decision |
| `ledger` | Every money movement. Never edited |
| `admins` | Who may decide disputes |

## API routes

| Route | Does |
| --- | --- |
| `GET`, `POST /api/deals` | List my deals, create one |
| `GET /api/deals/[id]` | One deal |
| `POST /api/deals/[id]/moves` | Accept, counter, pay, deliver, confirm, dispute and so on |
| `POST /api/invites` | Join a deal with an invite link |
| `GET /api/admin/disputes` | Open disputes, for admins |
| `POST /api/payments` | Start a Paystack test payment |
| `POST /api/webhooks/paystack` | Paystack tells us a payment succeeded |

## Security rules

1. The server works out who you are from your login token, and your side from the database. It never trusts a role, amount or status sent by the browser.
2. The browser can't read or write any table. Only our server can, and only through three database functions.
3. Every change is checked twice: `deal-rules.ts` decides who may do what, and the database refuses impossible moves.
4. Moving a deal and writing the ledger happen in one transaction.
5. A deal can be released or refunded once. The database enforces it, not just the code.
6. Every save sends the version it started from. A second click arrives with an old version and is refused.
7. Paystack webhooks need a valid signature and the right amount, and repeats are ignored.
8. Secrets live in `.env.local` only.

## Trade-offs

| Choice | Cost |
| --- | --- |
| Rules in TypeScript, with a second check in SQL | The list of stages exists in two places. Tests cover both |
| The browser only talks to our API | The page asks for news every 10 seconds, instead of being told at once |
| The seller claims after 3 days, instead of an automatic release | The seller has to click, but there is no scheduled job to run or break |
| Whole naira, not kobo | Can't handle part of a naira. Paystack needs kobo, so we convert at that one point |

## Tasks

Before 3 January:

1. [x] Deal rules in their own tested file
2. [x] Database, tested on a real Postgres
3. [x] Real sign up, log in and log out
4. [x] Rules: refund the fee, claim after 3 days, correct the homepage FAQ
5. [x] API: create, list, open and move a deal
6. [x] Connect the screens to the API, with invite links
7. [x] CI: lint, tests and build on every push and pull request
8. [ ] README

After that, or earlier if there is time:

9. [ ] Admin page for disputes
10. [ ] Paystack test payments

## Out of scope

Real money and payouts, partial refunds, file uploads, milestones, team accounts, the marketplace version, email notifications.
