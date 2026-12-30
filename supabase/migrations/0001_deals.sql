-- The tables behind every deal, and the money rules the database enforces by itself.
-- Paste the whole file into the Supabase SQL editor and press Run.
-- It all succeeds or none of it does.
begin;

create type deal_role as enum ('buyer', 'seller');
create type deal_status as enum (
  'negotiating', 'awaiting_payment', 'in_progress', 'delivered', 'disputed', 'completed', 'cancelled'
);
create type offer_status as enum ('pending', 'accepted', 'declined', 'countered', 'withdrawn');
create type author as enum ('buyer', 'seller', 'alarina');
create type dispute_outcome as enum ('released', 'refunded');
create type ledger_kind as enum ('paid_in', 'released', 'fee_earned', 'refunded');

-- ---------------------------------------------------------------- tables

-- People who may decide disputes. Rows are added by hand in the SQL editor.
create table admins (
  user_id uuid primary key references auth.users (id)
);

-- Money is always whole naira. It becomes kobo only when we talk to Paystack.
create table deals (
  id            uuid primary key,
  title         text not null check (char_length(trim(title)) between 1 and 120),
  description   text not null check (char_length(description) <= 5000),
  buyer_id      uuid references auth.users (id),
  seller_id     uuid references auth.users (id),
  buyer_name    text not null,
  seller_name   text not null,
  created_by    deal_role not null,
  amount        bigint not null check (amount >= 1000),
  fee           bigint not null check (fee > 0),
  days          int not null check (days >= 1),
  status        deal_status not null default 'negotiating',
  delivery_note text,
  delivered_at  timestamptz,
  -- A hash of the invite, so reading this table doesn't give anyone a working link.
  invite_hash   text unique,
  -- Goes up by one on every change. Saving with an old number is refused.
  version       int not null default 1,
  created_at    timestamptz not null default now(),
  constraint two_people check (buyer_id <> seller_id),
  constraint has_creator check (case created_by when 'buyer' then buyer_id else seller_id end is not null)
);
create index deals_buyer on deals (buyer_id);
create index deals_seller on deals (seller_id);

create table offers (
  id      uuid primary key,
  deal_id uuid not null references deals (id),
  made_by deal_role not null,
  amount  bigint not null check (amount >= 1000),
  days    int not null check (days >= 1),
  note    text not null check (char_length(note) <= 1000),
  status  offer_status not null,
  at      timestamptz not null default now()
);
create index offers_deal on offers (deal_id, at);
create unique index one_open_offer on offers (deal_id) where status = 'pending';

create table events (
  id      bigint generated always as identity primary key,
  deal_id uuid not null references deals (id),
  actor   uuid references auth.users (id), -- null when Alarina did it
  author  author not null,
  text    text not null,
  at      timestamptz not null default now()
);
create index events_deal on events (deal_id, id);

create table disputes (
  deal_id    uuid primary key references deals (id),
  reason     text not null check (char_length(reason) between 1 and 200),
  opened_by  deal_role not null,
  opened_at  timestamptz not null default now(),
  outcome    dispute_outcome,
  decided_by uuid references auth.users (id),
  decided_at timestamptz
);

create table dispute_messages (
  id      bigint generated always as identity primary key,
  deal_id uuid not null references disputes (deal_id),
  actor   uuid references auth.users (id),
  author  author not null,
  text    text not null check (char_length(text) between 1 and 5000),
  at      timestamptz not null default now()
);
create index dispute_messages_deal on dispute_messages (deal_id, id);

create table ledger (
  id      bigint generated always as identity primary key,
  deal_id uuid not null references deals (id),
  kind    ledger_kind not null,
  amount  bigint not null check (amount > 0),
  at      timestamptz not null default now(),
  unique (deal_id, kind)
);
-- Money leaves a deal once: either released or refunded, never both.
create unique index paid_out_once on ledger (deal_id) where kind in ('released', 'refunded');

-- ---------------------------------------------------------------- rules the database enforces

-- Supabase doesn't put this schema on the internet, so nobody can call these directly.
create schema private;

create function private.guard_deal() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'negotiating' then
      raise exception 'A deal must start by negotiating, not %', new.status;
    end if;
    return new;
  end if;

  if (new.id, new.title, new.description, new.created_by, new.created_at)
     is distinct from (old.id, old.title, old.description, old.created_by, old.created_at) then
    raise exception 'The description of a deal cannot change';
  end if;
  if old.status <> 'negotiating'
     and (new.amount, new.fee, new.days) is distinct from (old.amount, old.fee, old.days) then
    raise exception 'The terms are locked once both sides agree';
  end if;
  if (old.buyer_id is not null and new.buyer_id is distinct from old.buyer_id)
     or (old.seller_id is not null and new.seller_id is distinct from old.seller_id) then
    raise exception 'The people in a deal cannot be swapped';
  end if;

  if new.status <> old.status then
    -- Every allowed move. If it isn't in this list, it can't happen.
    if (old.status, new.status) not in (
      ('negotiating', 'awaiting_payment'),
      ('negotiating', 'cancelled'),
      ('awaiting_payment', 'in_progress'),
      ('awaiting_payment', 'cancelled'),
      ('in_progress', 'delivered'),
      ('in_progress', 'disputed'),
      ('delivered', 'completed'),
      ('delivered', 'disputed'),
      ('disputed', 'completed'),
      ('disputed', 'cancelled')
    ) then
      raise exception 'A deal cannot go from % to %', old.status, new.status;
    end if;
    if new.status <> 'cancelled' and (new.buyer_id is null or new.seller_id is null) then
      raise exception 'Both people must join before terms are agreed';
    end if;
    if new.status = 'delivered' then
      new.delivered_at := now();
    end if;
  end if;
  return new;
end $$;

create trigger guard_deal before insert or update on deals
  for each row execute function private.guard_deal();

-- The ledger is written by the same statement that moves the deal,
-- so money and status change together or not at all.
create function private.record_money() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'in_progress' then
    insert into public.ledger (deal_id, kind, amount) values (new.id, 'paid_in', new.amount + new.fee);
  elsif new.status = 'completed' then
    insert into public.ledger (deal_id, kind, amount)
    values (new.id, 'released', new.amount), (new.id, 'fee_earned', new.fee);
  elsif new.status = 'cancelled' and old.status = 'disputed' then
    insert into public.ledger (deal_id, kind, amount) values (new.id, 'refunded', new.amount + new.fee);
  end if;
  return null; -- ignored for an "after" trigger
end $$;

create trigger record_money after update on deals
  for each row when (new.status <> old.status) execute function private.record_money();

create function private.refuse() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Rows in % can never be changed or deleted', tg_table_name;
end $$;

create trigger ledger_is_final before update or delete or truncate on ledger
  for each statement execute function private.refuse();
create trigger events_are_final before update or delete or truncate on events
  for each statement execute function private.refuse();
create trigger messages_are_final before update or delete or truncate on dispute_messages
  for each statement execute function private.refuse();

-- ---------------------------------------------------------------- the only ways to write

-- Saves the offers and the new timeline entries that come with a change.
create function private.save_history(p_deal uuid, p_actor uuid, p_change jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  update public.offers o set status = (n ->> 'status')::public.offer_status
  from jsonb_array_elements(p_change -> 'offers') n
  where o.id = (n ->> 'id')::uuid and o.deal_id = p_deal;

  insert into public.offers (id, deal_id, made_by, amount, days, note, status)
  select (n ->> 'id')::uuid, p_deal, (n ->> 'by')::public.deal_role, (n ->> 'amount')::bigint,
         (n ->> 'days')::int, n ->> 'note', (n ->> 'status')::public.offer_status
  from jsonb_array_elements(p_change -> 'offers') n
  on conflict (id) do nothing;

  insert into public.events (deal_id, actor, author, text)
  select p_deal, case when n ->> 'by' <> 'alarina' then p_actor end,
         (n ->> 'by')::public.author, n ->> 'text'
  from jsonb_array_elements(p_change -> 'events') with ordinality as e (n, i)
  order by i;
end $$;

create function create_deal(p_user uuid, p_invite_hash text, p_deal jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := (p_deal ->> 'id')::uuid;
  v_role public.deal_role := (p_deal ->> 'createdBy')::public.deal_role;
begin
  insert into public.deals (id, title, description, buyer_id, seller_id, buyer_name, seller_name,
                            created_by, amount, fee, days, invite_hash)
  values (v_id, p_deal ->> 'title', p_deal ->> 'description',
          case when v_role = 'buyer' then p_user end,
          case when v_role = 'seller' then p_user end,
          p_deal ->> 'buyerName', p_deal ->> 'sellerName', v_role,
          (p_deal ->> 'amount')::bigint, (p_deal ->> 'fee')::bigint, (p_deal ->> 'days')::int,
          p_invite_hash);
  perform private.save_history(v_id, p_user, p_deal);
end $$;

-- The invite is wiped as it is used. If two people open it together, the second one finds nothing.
create function join_deal(p_user uuid, p_invite_hash text, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_deal public.deals;
begin
  if exists (select 1 from public.deals
             where invite_hash = p_invite_hash and p_user in (buyer_id, seller_id)) then
    raise sqlstate 'PT409' using message = 'You are already in this deal.';
  end if;

  update public.deals set
    buyer_id    = case when created_by = 'seller' then p_user else buyer_id end,
    buyer_name  = case when created_by = 'seller' then p_name else buyer_name end,
    seller_id   = case when created_by = 'buyer' then p_user else seller_id end,
    seller_name = case when created_by = 'buyer' then p_name else seller_name end,
    invite_hash = null,
    version     = version + 1
  where invite_hash = p_invite_hash and status = 'negotiating'
  returning * into v_deal;
  if not found then
    raise sqlstate 'PT404' using message = 'This invite link has been used or is no longer valid.';
  end if;

  insert into public.events (deal_id, actor, author, text)
  values (v_deal.id, p_user,
          case v_deal.created_by when 'buyer' then 'seller' else 'buyer' end::public.author,
          'Joined the deal.');
  return v_deal.id;
end $$;

-- Saves one move. deal-rules.ts decides if this side may make it; this makes sure nothing
-- impossible, repeated or half-finished gets stored, whatever the server sends.
create function save_deal(p_id uuid, p_version int, p_actor uuid, p_change jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_deal public.deals;
  v_party boolean;
  v_admin boolean := exists (select 1 from public.admins where user_id = p_actor);
  v_status public.deal_status := (p_change ->> 'status')::public.deal_status;
  v_dispute jsonb := p_change -> 'dispute';
  v_outcome public.dispute_outcome := (v_dispute ->> 'outcome')::public.dispute_outcome;
begin
  select * into v_deal from public.deals where id = p_id for update; -- nobody else can change it until we finish
  v_party := coalesce(p_actor = v_deal.buyer_id, false) or coalesce(p_actor = v_deal.seller_id, false);
  if v_deal.id is null or not (v_party or v_admin) then
    raise sqlstate 'PT404' using message = 'We couldn''t find that deal.';
  end if;
  if v_deal.version <> p_version then
    raise sqlstate 'PT409' using message = 'This deal has just changed. Reload it and try again.';
  end if;
  -- A dispute ends only with a matching decision, made by an admin who isn't part of the deal.
  -- Deciding is also the only thing an admin can do.
  if (v_outcome is not null) <> (v_admin and not v_party)
     or v_outcome is distinct from (case
       when v_deal.status = 'disputed' and v_status = 'completed' then 'released'
       when v_deal.status = 'disputed' and v_status = 'cancelled' then 'refunded'
     end)::public.dispute_outcome then
    raise sqlstate 'PT403' using message = 'Only an Alarina reviewer can decide a dispute.';
  end if;

  update public.deals set
    status        = v_status,
    amount        = (p_change ->> 'amount')::bigint,
    fee           = (p_change ->> 'fee')::bigint,
    days          = (p_change ->> 'days')::int,
    delivery_note = p_change ->> 'deliveryNote',
    version       = version + 1
  where id = p_id;
  perform private.save_history(p_id, p_actor, p_change);

  if v_dispute is not null then
    insert into public.disputes (deal_id, reason, opened_by)
    values (p_id, v_dispute ->> 'reason', (v_dispute ->> 'openedBy')::public.deal_role)
    on conflict (deal_id) do nothing;

    insert into public.dispute_messages (deal_id, actor, author, text)
    select p_id, case when n ->> 'by' <> 'alarina' then p_actor end,
           (n ->> 'by')::public.author, n ->> 'text'
    from jsonb_array_elements(v_dispute -> 'messages') with ordinality as m (n, i)
    order by i;

    if v_outcome is not null then
      update public.disputes set
        outcome = v_outcome,
        decided_by = p_actor,
        decided_at = now()
      where deal_id = p_id;
    end if;
  end if;
  return p_version + 1;
end $$;

-- ---------------------------------------------------------------- who can touch what

-- Supabase opens new tables and functions to the browser. Close everything, then let only our
-- server read the tables and call the three functions. Even the server can't edit rows directly.
revoke all on admins, deals, offers, events, disputes, dispute_messages, ledger
  from anon, authenticated, service_role;
grant select on admins, deals, offers, events, disputes, dispute_messages, ledger to service_role;

alter table admins           enable row level security;
alter table deals            enable row level security;
alter table offers           enable row level security;
alter table events           enable row level security;
alter table disputes         enable row level security;
alter table dispute_messages enable row level security;
alter table ledger           enable row level security;

revoke all on function create_deal(uuid, text, jsonb), join_deal(uuid, text, text),
  save_deal(uuid, int, uuid, jsonb) from public, anon, authenticated;
grant execute on function create_deal(uuid, text, jsonb), join_deal(uuid, text, text),
  save_deal(uuid, int, uuid, jsonb) to service_role;

commit;
