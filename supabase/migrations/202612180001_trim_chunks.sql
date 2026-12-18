create or replace function public.kitchen_commit(expected integer, next_id uuid, n integer) returns integer
language plpgsql security invoker set search_path='' as $$
declare current_revision int;
begin
 select revision into current_revision from public.kitchen_head where id=1 for update;
 if current_revision is null or current_revision<>expected then return -1; end if;
 if n<1 or n>128 or (select count(*) from public.kitchen_chunks where upload=next_id and idx<n)<>n then return -2; end if;
 update public.kitchen_head set upload=next_id,revision=revision+1,parts=n,changed_at=now() where id=1;
 -- Once the revision advances, all competing uploads have a stale base.
 delete from public.kitchen_chunks where upload<>next_id;
 return current_revision+1;
end $$;
revoke execute on function public.kitchen_commit(integer,uuid,integer) from public,anon,authenticated;
grant execute on function public.kitchen_commit(integer,uuid,integer) to service_role;


