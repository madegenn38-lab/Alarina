# Phase 1: a database that refuses bad moves

Later phases add sign-in, pages and payments. All of them can have bugs. This phase makes the database say no by itself.

## Files

- `supabase/migrations/0001_rooms.sql` creates the tables, the allowed moves, the history and the reading rules.
- `supabase/tests/0001_rooms.sql` tries to break them, then undoes everything it did.
- `.env.example` lists the names of the settings we'll need, with no values.
- `.gitignore` now lets `.env.example` through. It still blocks `.env.local`.

## The picture

```
auth.users (Supabase's own table)
     |
room_members ---- rooms ---- room_events
who, and which    the deal   every move, forever
side they're on      |
                 room_moves
                 the ten allowed moves
```

```
open -> awaiting_payment -> funded -> delivered -> released
  \            \              \          \            ^
   \            \              \          \           |
    +-> cancelled <-+           +-> disputed ---------+
                                        \
                                         +-> refunded
```

## The ideas

**State machine.** A room is always in one state, and `room_moves` lists the only ways out of it. The `guard_room` trigger checks the list on every update. Without it, one careless line of code could take a room from `open` to `released` and "pay" a seller nobody paid for.
*Rejected:* checking only in TypeScript. Anything that skips that code, such as a script or a second function, would skip the check too.

**Unique constraint.** `unique (room_id, role)` allows one buyer and one seller. If two people open the invite link and join in the same instant, both could see an empty seat. That is a race condition. The database accepts one and refuses the other.
*Rejected:* looking for a free seat first, then inserting. Someone can slip in between the two steps.

**Primary key on two columns.** `(room_id, user_id)` means a person can be in a room once, so nobody can be both sides of their own deal.

**Money as whole kobo.** ₦250,000 is stored as `25000000`. Computers can't store some decimals exactly (`0.1 + 0.2` gives `0.30000000000000004`), and small errors add up.

**Locked terms.** The item, amount, terms and inspection days can't change after a room is created. Otherwise a seller could raise the price after the buyer agreed.

**Append-only history.** `record_move` writes to `room_events` on every move, and `history_is_final` blocks changing or deleting it. In a dispute, this is the evidence. If it could be edited, it would prove nothing.

**Row-level security.** Each read is filtered by a policy: are you a member of this room? Your browser holds a public key, so anyone can send any query they like. The policy is what stops them from reading everyone's deals.

**Grants.** A grant decides which actions you can do at all. A policy decides which rows. We take away everything, then allow reading only. Even the secret key can't edit these tables directly.

**Security definer.** `is_member` reads `room_members`, which has a policy that calls `is_member`, which reads `room_members`, and so on until the database gives up. `security definer` runs the function with its owner's rights, which skip the policy and end the loop. It's powerful, so the function answers only yes or no, and only about you.

**Index.** The primary key starts with `room_id`, so it can't quickly answer "which rooms am I in?". `room_members_user` can.

**Transaction.** The file sits between `begin` and `commit`, so it all works or nothing changes. You can't end up with half a database.

## What it doesn't do yet

It knows which moves exist, but not who may make them. "Only the buyer can confirm" comes with the functions in later phases. For now nobody can create a room from the browser at all.

## Run it

1. Create a free project at supabase.com. Save the database password somewhere safe.
2. Open **SQL Editor**, paste all of `supabase/migrations/0001_rooms.sql` and press **Run**. You should see "Success. No rows returned".
3. Do the same with `supabase/tests/0001_rooms.sql`. Success means every check passed. A problem shows as an error starting with `FAILED`.

## Try to break it yourself

Run each of these alone in the SQL Editor.

Make a sample room:

```sql
insert into rooms (item, amount_kobo, terms, inspection_days)
values ('Sample phone', 5000000, 'Sample terms', 3);
```

Try to skip payment:

```sql
update rooms set state = 'released' where item = 'Sample phone';
```

You should see `A room cannot go from open to released`.

Now make a legal move, then read the history:

```sql
update rooms set state = 'cancelled' where item = 'Sample phone';
select from_state, to_state, at from room_events order by id;
```

You should see two rows, though you never wrote to `room_events`.

You can't delete this sample room afterwards, because its history protects it. That's the design working.

## Questions

1. Two people open the same invite link and press Join together. What stops both from becoming the seller?
2. Why is the list of moves checked in the database and not only in our TypeScript?
3. What is the difference between a grant and a policy?
4. Why does `is_member` need `security definer`, and why is that risky in general?
5. Why is `actor` allowed to be empty in `room_events`?
