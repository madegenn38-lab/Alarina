-- Tries to break the rules in 0001_rooms.sql. Run it in the Supabase SQL editor.
-- All good:    "Success. No rows returned".
-- Something's wrong: an error starting with FAILED.
-- Everything is undone at the end, so it leaves nothing behind.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'buyer@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'seller@example.test'),
  ('00000000-0000-0000-0000-00000000000c', 'stranger@example.test');
insert into rooms (id, item, amount_kobo, terms, inspection_days) values
  ('00000000-0000-0000-0000-000000000001', 'Sample laptop', 25000000, 'Sample terms', 3);
insert into room_members (room_id, user_id, role) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'buyer'),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'seller');

-- 1. All 64 pairs of states: exactly the ten moves in the brief work, and the rest are refused.
do $$
declare
  allowed text[] := array[
    'open>awaiting_payment', 'open>cancelled', 'awaiting_payment>funded', 'awaiting_payment>cancelled',
    'funded>delivered', 'funded>disputed', 'delivered>released', 'delivered>disputed',
    'disputed>released', 'disputed>refunded'];
  a room_state; b room_state; room uuid; step room_state; worked boolean;
begin
  foreach a in array enum_range(null::room_state) loop
    foreach b in array enum_range(null::room_state) loop
      continue when a = b;
      insert into rooms (item, amount_kobo, terms, inspection_days) values ('x', 1, 'x', 1) returning id into room;
      -- Walk a new room to state a by a legal route.
      foreach step in array (case a
        when 'open'             then '{}'
        when 'cancelled'        then '{cancelled}'
        when 'awaiting_payment' then '{awaiting_payment}'
        when 'funded'           then '{awaiting_payment,funded}'
        when 'delivered'        then '{awaiting_payment,funded,delivered}'
        when 'disputed'         then '{awaiting_payment,funded,disputed}'
        when 'released'         then '{awaiting_payment,funded,delivered,released}'
        when 'refunded'         then '{awaiting_payment,funded,disputed,refunded}'
      end)::room_state[] loop
        update rooms set state = step where id = room;
      end loop;
      begin
        update rooms set state = b where id = room;
        worked := true;
      exception when raise_exception then
        worked := false;
      end;
      if worked <> ((a || '>' || b) = any (allowed)) then
        raise exception 'FAILED: % to % was %', a, b, case when worked then 'allowed' else 'refused' end;
      end if;
    end loop;
  end loop;
end $$;

-- 2. Things the database must refuse, whoever asks.
do $$
declare attempt text;
begin
  foreach attempt in array array[
    $q$insert into rooms (item, amount_kobo, terms, inspection_days, state) values ('x', 1, 'x', 1, 'funded')$q$,
    $q$insert into rooms (item, amount_kobo, terms, inspection_days) values ('x', 0, 'x', 1)$q$,
    $q$insert into rooms (item, amount_kobo, terms, inspection_days) values ('   ', 1, 'x', 1)$q$,
    $q$update rooms set amount_kobo = 1$q$,
    $q$update rooms set terms = 'changed'$q$,
    $q$insert into room_members values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'buyer')$q$,
    $q$update room_members set user_id = '00000000-0000-0000-0000-00000000000a' where role = 'seller'$q$,
    $q$update room_events set to_state = 'released'$q$,
    $q$delete from room_events$q$,
    $q$truncate room_events$q$,
    $q$delete from rooms$q$
  ] loop
    begin
      execute attempt;
    exception when others then
      continue; -- refused, which is what we want
    end;
    raise exception 'FAILED: this was allowed: %', attempt;
  end loop;
end $$;

-- 3. The history wrote itself.
do $$
begin
  if (select count(*) from room_events where room_id = '00000000-0000-0000-0000-000000000001'
      and from_state is null and to_state = 'open') <> 1 then
    raise exception 'FAILED: creating a room was not recorded';
  end if;
end $$;

-- 4. The buyer, using the site: sees this room and nobody else's, and can't write to anything.
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
set local role authenticated;
do $$
declare attempt text;
begin
  if (select count(*) from rooms) <> 1 or (select count(*) from room_members) <> 2
     or (select count(*) from room_events) <> 1 then
    raise exception 'FAILED: the buyer should see one room, two members and one event';
  end if;
  foreach attempt in array array[
    $q$insert into rooms (item, amount_kobo, terms, inspection_days) values ('x', 1, 'x', 1)$q$,
    $q$update rooms set state = 'cancelled'$q$,
    $q$delete from room_members$q$,
    $q$insert into room_moves values ('open', 'released')$q$
  ] loop
    begin
      execute attempt;
    exception when insufficient_privilege then
      continue;
    end;
    raise exception 'FAILED: the browser was allowed to: %', attempt;
  end loop;
end $$;

-- 5. A signed-in stranger sees nothing.
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000c"}';
do $$
begin
  if exists (select 1 from rooms) or exists (select 1 from room_members) or exists (select 1 from room_events) then
    raise exception 'FAILED: a stranger can see a room';
  end if;
end $$;

-- 6. Someone who isn't signed in can't even ask.
set local role anon;
do $$
begin
  perform 1 from rooms;
  raise exception 'FAILED: a visitor can read rooms';
exception when insufficient_privilege then
  null;
end $$;

rollback;
