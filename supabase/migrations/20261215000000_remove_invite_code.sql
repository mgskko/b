-- 초대 코드 단계 제거: 로그인한 사용자가 바로 이름을 고른다.
drop function if exists public.claim_member(text, int);
alter table public.settings drop column if exists invite_code_hash;

create function public.claim_member(p_member_id int)
returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '28000';
  end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then
    raise exception '이미 멤버와 연결된 계정입니다.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.members where id = p_member_id) then
    raise exception '존재하지 않는 멤버입니다.' using errcode = 'P0001';
  end if;
  update public.members set user_id = auth.uid() where id = p_member_id and user_id is null;
  if not found then
    raise exception '이미 다른 사람이 선택한 이름입니다.' using errcode = 'P0001';
  end if;
exception
  when unique_violation then
    raise exception '이미 멤버와 연결된 계정입니다.' using errcode = 'P0001';
end $$;

revoke execute on function public.claim_member(int) from public, anon;
grant execute on function public.claim_member(int) to authenticated;
