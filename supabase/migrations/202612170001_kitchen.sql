-- Single private household. Only the authenticated Edge Function may access these rows.
create table public.kitchen_head(
 id int primary key check(id=1), verifier text not null check(length(verifier)=64),
 revision integer not null default 0 check(revision>=0), upload uuid, parts integer not null default 0,
 changed_at timestamptz not null default now()
);
create table public.kitchen_chunks(
 upload uuid not null, idx integer not null check(idx between 0 and 127),
 -- Even a one-byte final fragment is valid when encoded as four base64 characters.
 payload text not null check(octet_length(payload) between 4 and 1450000 and octet_length(payload)%4=0),
 created_at timestamptz not null default now(), primary key(upload,idx)
);
alter table public.kitchen_head enable row level security;
alter table public.kitchen_chunks enable row level security;
revoke all on public.kitchen_head,public.kitchen_chunks from public,anon,authenticated;
grant select,insert,update,delete on public.kitchen_head,public.kitchen_chunks to service_role;
create policy "Server only" on public.kitchen_head for all to service_role using(true) with check(true);
create policy "Server only" on public.kitchen_chunks for all to service_role using(true) with check(true);
create function public.kitchen_commit(expected integer, next_id uuid, n integer) returns integer
language plpgsql security invoker set search_path='' as $$
declare current_revision int;
begin
 select revision into current_revision from public.kitchen_head where id=1 for update;
 if current_revision is null or current_revision<>expected then return -1; end if;
 if n<1 or n>128 or (select count(*) from public.kitchen_chunks where upload=next_id and idx<n)<>n then return -2; end if;
 update public.kitchen_head set upload=next_id,revision=revision+1,parts=n,changed_at=now() where id=1;
 delete from public.kitchen_chunks where upload<>next_id and created_at<now()-interval '10 minutes';
 return current_revision+1;
end $$;
revoke execute on function public.kitchen_commit(integer,uuid,integer) from public,anon,authenticated;
grant execute on function public.kitchen_commit(integer,uuid,integer) to service_role;

