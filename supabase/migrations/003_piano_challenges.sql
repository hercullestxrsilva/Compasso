-- Shared piano challenges. Apply after 001/002; no service-role key belongs in the frontend.
-- Direct table access is closed. Every RPC checks auth.uid() and membership; names are group aliases.
begin;
create table public.piano_challenges (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check(length(btrim(title)) between 1 and 100),
  description text not null default '' check(length(description)<=1000),
  starts_on date not null, ends_on date not null,
  metric text not null check(metric in ('days','minutes')),
  target integer not null check(target>0), min_daily_minutes integer not null check(min_daily_minutes between 1 and 120),
  daily_cap_minutes integer not null check(daily_cap_minutes between 1 and 120 and daily_cap_minutes>=min_daily_minutes),
  time_zone text not null, created_at timestamptz not null default now(),
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),
  check(ends_on>=starts_on and ends_on-starts_on<366),
  check(target<=(ends_on-starts_on+1)*case when metric='days' then 1 else daily_cap_minutes end)
);
create table public.piano_challenge_members (
  challenge_id uuid not null references public.piano_challenges(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check(length(btrim(display_name)) between 1 and 60),
  joined_at timestamptz not null default now(), primary key(challenge_id,user_id)
);
create index piano_members_user on public.piano_challenge_members(user_id);
create table public.piano_challenge_entries (
  challenge_id uuid not null, user_id uuid not null,
  source text not null check(source in ('session','manual')), id uuid not null,
  day date not null, seconds integer not null check(seconds between 1 and 86400),
  note text not null default '' check(length(note)<=500),
  withdrawn boolean not null default false, created_at timestamptz not null default now(),
  primary key(challenge_id,user_id,source,id),
  foreign key(challenge_id,user_id) references public.piano_challenge_members(challenge_id,user_id) on delete cascade
);
alter table public.piano_challenges enable row level security;
alter table public.piano_challenge_members enable row level security;
alter table public.piano_challenge_entries enable row level security;
revoke all on public.piano_challenges,public.piano_challenge_members,public.piano_challenge_entries from public,anon,authenticated;

create function public.piano_challenge_create(p_rules jsonb,p_name text) returns uuid
language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); challenge uuid;
begin
  if who is null then raise exception 'Entre na sua conta para criar um desafio.'; end if;
  if not exists(select 1 from pg_catalog.pg_timezone_names where name=p_rules->>'timeZone') then raise exception 'Fuso horário inválido.'; end if;
  if (select count(*) from public.piano_challenges where owner_id=who)>=100 then raise exception 'Limite de 100 desafios por conta.'; end if;
  insert into public.piano_challenges(id,owner_id,title,description,starts_on,ends_on,metric,target,min_daily_minutes,daily_cap_minutes,time_zone)
  values((p_rules->>'id')::uuid,who,btrim(p_rules->>'title'),coalesce(p_rules->>'description',''),(p_rules->>'startsOn')::date,(p_rules->>'endsOn')::date,p_rules->>'metric',(p_rules->>'target')::integer,(p_rules->>'minDailyMinutes')::integer,(p_rules->>'dailyCapMinutes')::integer,p_rules->>'timeZone')
  returning id into challenge;
  insert into public.piano_challenge_members values(challenge,who,btrim(p_name),now());
  return challenge;
end $$;

create function public.piano_challenge_join(p_code text,p_name text) returns uuid
language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); challenge uuid;
begin
  if who is null then raise exception 'Entre na sua conta para participar.'; end if;
  select id into challenge from public.piano_challenges where invite_code=upper(btrim(p_code));
  if challenge is null then raise exception 'Código de convite inválido.'; end if;
  if (select count(*) from public.piano_challenge_members where user_id=who)>=100 then raise exception 'Limite de 100 grupos por conta.'; end if;
  insert into public.piano_challenge_members(challenge_id,user_id,display_name) values(challenge,who,btrim(p_name))
  on conflict(challenge_id,user_id) do update set display_name=excluded.display_name;
  return challenge;
end $$;

create function public.piano_challenge_snapshot() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(item order by created_at desc),'[]'::jsonb) from (
    select c.created_at,jsonb_build_object(
      'id',c.id,'ownerId',c.owner_id,'title',c.title,'description',c.description,
      'startsOn',c.starts_on,'endsOn',c.ends_on,'metric',c.metric,'target',c.target,
      'minDailyMinutes',c.min_daily_minutes,'dailyCapMinutes',c.daily_cap_minutes,
      'timeZone',c.time_zone,'createdAt',c.created_at,'archived',false,'inviteCode',c.invite_code,
      'participants',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name)),'[]'::jsonb) from public.piano_challenge_members m where m.challenge_id=c.id),
      'entries',(select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'participantId',e.user_id,'day',e.day,'seconds',e.seconds,'source',e.source,'note',e.note,'withdrawn',e.withdrawn)),'[]'::jsonb) from public.piano_challenge_entries e where e.challenge_id=c.id and (not e.withdrawn or e.user_id=auth.uid()))
    ) item from public.piano_challenges c where exists(select 1 from public.piano_challenge_members mine where mine.challenge_id=c.id and mine.user_id=auth.uid())
  ) visible;
$$;

-- Idempotent incremental publication. A second device never erases another device's entries.
-- Withdrawals are tombstones: a later publish cannot accidentally bring them back.
create function public.piano_challenge_publish(p_challenge uuid,p_entries jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); c public.piano_challenges; item jsonb; entry_day date; duration integer;
begin
  if who is null or not exists(select 1 from public.piano_challenge_members where challenge_id=p_challenge and user_id=who) then raise exception 'Você não participa deste desafio.'; end if;
  select * into c from public.piano_challenges where id=p_challenge;
  if jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries)>5000 then raise exception 'Publique no máximo 5000 sessões por vez.'; end if;
  for item in select value from jsonb_array_elements(p_entries) loop
    entry_day:=(item->>'day')::date; duration:=(item->>'seconds')::integer;
    if entry_day is null or entry_day<c.starts_on or entry_day>c.ends_on or entry_day>(now() at time zone c.time_zone)::date then raise exception 'A data não pertence ao período permitido.'; end if;
    insert into public.piano_challenge_entries(challenge_id,user_id,source,id,day,seconds)
    values(p_challenge,who,'session',(item->>'id')::uuid,entry_day,duration)
    on conflict(challenge_id,user_id,source,id) do update set day=excluded.day,seconds=excluded.seconds
    where not public.piano_challenge_entries.withdrawn;
  end loop;
end $$;

create function public.piano_challenge_manual(p_challenge uuid,p_entry jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); c public.piano_challenges; entry_day date; duration integer;
begin
  if who is null or not exists(select 1 from public.piano_challenge_members where challenge_id=p_challenge and user_id=who) then raise exception 'Você não participa deste desafio.'; end if;
  select * into c from public.piano_challenges where id=p_challenge;
  entry_day:=(p_entry->>'day')::date; duration:=(p_entry->>'seconds')::integer;
  if entry_day is null or entry_day<c.starts_on or entry_day>c.ends_on or entry_day>(now() at time zone c.time_zone)::date then raise exception 'A data não pertence ao período permitido.'; end if;
  if duration is null or duration<60 or duration>14400 or length(btrim(coalesce(p_entry->>'note','')))=0 then raise exception 'Informe minutos de estudo e uma observação.'; end if;
  insert into public.piano_challenge_entries(challenge_id,user_id,source,id,day,seconds,note)
  values(p_challenge,who,'manual',(p_entry->>'id')::uuid,entry_day,duration,btrim(p_entry->>'note'))
  on conflict(challenge_id,user_id,source,id) do nothing;
end $$;

create function public.piano_challenge_withdraw(p_challenge uuid,p_source text,p_entry uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  update public.piano_challenge_entries set withdrawn=true,note='' where challenge_id=p_challenge and user_id=auth.uid() and source=p_source and id=p_entry;
end $$;

-- Leaving removes only the caller's shared records. The owner deletes the whole group explicitly.
create function public.piano_challenge_leave(p_challenge uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if exists(select 1 from public.piano_challenges where id=p_challenge and owner_id=auth.uid()) then
    delete from public.piano_challenges where id=p_challenge and owner_id=auth.uid();
  else
    delete from public.piano_challenge_members where challenge_id=p_challenge and user_id=auth.uid();
  end if;
end $$;

revoke all on function public.piano_challenge_create(jsonb,text),public.piano_challenge_join(text,text),public.piano_challenge_snapshot(),public.piano_challenge_publish(uuid,jsonb),public.piano_challenge_manual(uuid,jsonb),public.piano_challenge_withdraw(uuid,text,uuid),public.piano_challenge_leave(uuid) from public,anon;
grant execute on function public.piano_challenge_create(jsonb,text),public.piano_challenge_join(text,text),public.piano_challenge_snapshot(),public.piano_challenge_publish(uuid,jsonb),public.piano_challenge_manual(uuid,jsonb),public.piano_challenge_withdraw(uuid,text,uuid),public.piano_challenge_leave(uuid) to authenticated;
commit;
