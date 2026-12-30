# Phase 0: where things go

Nothing was built in this phase. It records the choices the rest depends on.

## The project

Alarina is a Next.js 16 app (React 19, TypeScript) in `src/app`. There is no `build.py` or `site/` folder, so Vercel's Root Directory should be empty.

The pages under `/app`, `/login` and `/signup` are a demo that saves to the browser. They stay as they are.

## Choices

| Choice | Why | Rejected |
| --- | --- | --- |
| Real pages at `/rooms`, `/join`, `/sign-in`, `/admin` | `/app` is the demo, and its layout adds a demo banner and a fake login | Putting them under `/app` |
| Server code in `src/app/api/.../route.ts` | Next.js turns each one into a Vercel function | A root `/api` folder, which is for sites without a framework |
| `supabase-js` from npm | The lockfile pins the version, and nothing loads from another server on a payment page | A CDN script |
| Access token sent as a `Bearer` header | Browsers never attach it by themselves, so another site can't act as you | Cookies with `@supabase/ssr`: another package, plus token-refresh code |
| The browser reads tables but never writes to them | Every change goes through a database function that checks the rules | Letting the browser update rows |

## Assumed until Made says otherwise

- No fee. The buyer pays exactly the room's amount.
- "Released" is a record in our ledger. Nothing is paid out.
- A payment that lands after a room is cancelled gets refunded, and the room stays cancelled.

## How a payment will flow

```
Browser -> /api/payments/start -> Paystack checkout
                                        |
Paystack -> /api/webhooks/paystack -> Postgres function -> room is funded
```

1. **Authentication:** is the access token real?
2. **Authorization:** is this person the buyer, and is the room awaiting payment?
3. The amount comes from the database, never from the browser.
4. **HMAC signature:** did Paystack really send this webhook?
5. We ask Paystack directly whether the payment succeeded, and compare the amount.
6. **Row lock:** nothing else can change the room at the same moment.
7. **Idempotency:** the same webhook arriving twice counts once.
8. **State machine:** is this move allowed?
9. **Append-only ledger:** the held money is recorded.
10. **Row-level security:** only the two members can read the result.
