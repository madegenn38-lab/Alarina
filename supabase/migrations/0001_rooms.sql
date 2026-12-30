-- Phase 1: rooms, their members and their history.
-- Run once in the Supabase SQL editor. It all succeeds or none of it does.
begin;

create type room_state as enum (
  'open', 'awaiting_payment', 'funded', 'delivered',
  'disputed', 'released', 'refunded', 'cancelled'
);
create type room_role as enum ('buyer', 'seller');

-- ---------------------------------------------------------------- tables

create table rooms (
  id              uuid primary key default gen_random_uuid(),
  item            text not null check (char_length(trim(item)) between 1 and 120),
  -- Kobo, as a whole number. Decimals can round, and money must not.
  amount_kobo     bigint not null check (amount_kobo > 0),
  terms           text not null check (char_length(trim(terms)) between 1 and 5000),
  inspection_days smallint not null check (inspection_days between 1 and 30),
  state           room_state not null default 'open',
  created_at      timestamptz not null default now()
);

create table room_members (
  room_id   uuid not null references rooms (id),
  user_id   uuid not null references auth.users (id),
  role      room_role not null,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id), -- nobody can be both sides of their own deal
  unique (room_id, role)          -- one buyer and one seller, even if two people join at once
);
-- The dashboard asks "which rooms am I in?". The primary key starts with room_id, so it can't help.
create index room_members_user on room_members (user_id);

create table room_events (
  id         bigint generated always as identity primary key,
  room_id    uuid not null references rooms (id),
  actor      uuid references auth.users (id), -- null when the system did it, such as a webhook
  from_state room_state,                      -- null for the first event
  to_state   room_state not null,
  at         timestamptz not null default now()
);
create index room_events_room on room_events (room_id, id);

-- ---------------------------------------------------------------- the state machine

-- Every allowed move. If it isn't in this list, it can't happen.
create table room_moves (
  from_state room_state not null,
  to_state   room_state not null,
  primary key (from_state, to_state)
);
insert into room_moves values
  ('open',             'awaiting_payment'),
  ('open',             'cancelled'),
  ('awaiting_payment', 'funded'),
  ('awaiting_payment', 'cancelled'),
  ('funded',           'delivered'),
  ('funded',           'disputed'),
  ('delivered',        'released'),
  ('delivered',        'disputed'),
  ('disputed',         'released'),
  ('disputed',         'refunded');

-- "private" isn't one of the schemas Supabase puts on the internet, so nobody can call these directly.
create schema private;

-- WHICH moves exist is decided here. WHO may make each one comes with the functions in later phases.
create function private.guard_room() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.state <> 'open' then
      raise exception 'A room must start open, not %', new.state;
    end if;
    return new;
  end if;

  -- The second person agreed to these exact terms, so they can't change under them.
  if (new.id, new.item, new.amount_kobo, new.terms, new.inspection_days, new.created_at)
     is distinct from
     (old.id, old.item, old.amount_kobo, old.terms, old.inspection_days, old.created_at) then
    raise exception 'The details of a room cannot change after it is created';
  end if;

  if new.state <> old.state and not exists (
    select 1 from public.room_moves m
    where m.from_state = old.state and m.to_state = new.state
  ) then
    raise exception 'A room cannot go from % to %', old.state, new.state;
  end if;
  return new;
end $$;

create trigger guard_room before insert or update on rooms
  for each row execute function private.guard_room();

-- ---------------------------------------------------------------- history

-- Written by the database, so no code path can change a room and forget to record it.
create function private.record_move() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.room_events (room_id, actor, to_state)
    values (new.id, (select auth.uid()), new.state);
  elsif new.state <> old.state then
    insert into public.room_events (room_id, actor, from_state, to_state)
    values (new.id, (select auth.uid()), old.state, new.state);
  end if;
  return null; -- ignored for an "after" trigger
end $$;

create trigger record_move after insert or update on rooms
  for each row execute function private.record_move();

create function private.refuse() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% on % is not allowed', tg_op, tg_table_name;
end $$;

create trigger history_is_final before update or delete or truncate on room_events
  for each statement execute function private.refuse();

-- ---------------------------------------------------------------- who can see what

-- Supabase may hand these roles full access to new tables. Take it all back, then allow reading only.
revoke all on rooms, room_members, room_events, room_moves from anon, authenticated, service_role;
grant select on rooms, room_members, room_events, room_moves to authenticated, service_role;

alter table rooms        enable row level security;
alter table room_members enable row level security;
alter table room_events  enable row level security;
alter table room_moves   enable row level security;

-- "security definer" runs this with its owner's rights. Without it, checking room_members would
-- trigger the policy on room_members, which checks room_members again, forever.
create function private.is_member(room uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.room_members m
    where m.room_id = room and m.user_id = (select auth.uid())
  );
$$;
revoke all on function private.is_member(uuid) from public;
grant usage on schema private to authenticated;
grant execute on function private.is_member(uuid) to authenticated;

create policy "members see their rooms" on rooms
  for select to authenticated using (private.is_member(id));
create policy "members see who is in the room" on room_members
  for select to authenticated using (private.is_member(room_id));
create policy "members see the history" on room_events
  for select to authenticated using (private.is_member(room_id));
create policy "anyone signed in can read the rules" on room_moves
  for select to authenticated using (true);

commit;
