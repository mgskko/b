-- 재투표 허용: 투표 기간 안에는 다시 제출하면 이전 투표가 새 투표로 바뀐다.
-- 이전 표를 지우려면 투표자와 투표지의 연결이 필요하므로 voters 에만 둔다(앱에서는 조회 불가, 결과에도 나오지 않음).
alter table public.voters
  add column ballot_id  uuid,
  add column puskas_ids uuid[] not null default '{}';

create or replace function public.submit_vote(
  p_clip_ids int[],
  p_rank1 int, p_rank2 int, p_rank3 int,
  p_g1 int, p_g2 int, p_g3 int)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_member int;
  v_pv int;
  v_clip int;
  v_old_ballot uuid;
  v_old_pv uuid[];
  v_new_ballot uuid;
  v_new_pv uuid[] := '{}';
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '28000';
  end if;

  select id, puskas_votes into v_member, v_pv from public.members where user_id = auth.uid() for update;
  if v_member is null then
    raise exception '멤버 연결이 필요합니다.' using errcode = 'P0001';
  end if;

  perform 1 from public.settings where id for share;  -- 설정 변경과 경합 방지
  if not public.voting_is_open() then
    raise exception '지금은 투표 기간이 아닙니다.' using errcode = 'P0001';
  end if;

  if p_clip_ids is null or p_rank1 is null or p_rank2 is null or p_rank3 is null
     or p_g1 is null or p_g2 is null or p_g3 is null
     or cardinality(p_clip_ids) <> v_pv or array_position(p_clip_ids, null) is not null then
    raise exception '모든 항목을 선택해야 합니다.' using errcode = 'P0001';
  end if;

  -- 푸스카스: 활성 영상만. 같은 영상 중복은 허용(표 수는 멤버별 puskas_votes 로 고정)
  if (select count(*) from unnest(p_clip_ids) c where not exists (select 1 from public.clips x where x.id = c and x.active)) > 0 then
    raise exception '선택할 수 없는 영상입니다.' using errcode = 'P0001';
  end if;

  -- 발롱도르
  if p_rank1 = p_rank2 or p_rank1 = p_rank3 or p_rank2 = p_rank3 then
    raise exception '1·2·3위는 서로 다른 사람이어야 합니다.' using errcode = 'P0001';
  end if;
  if v_member in (p_rank1, p_rank2, p_rank3) then
    raise exception '본인에게는 투표할 수 없습니다.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.members where id in (p_rank1, p_rank2, p_rank3)) <> 3 then
    raise exception '존재하지 않는 멤버입니다.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.members where id in (p_rank1, p_rank2, p_rank3) and ballon_eligible) <> 3 then
    raise exception '발롱도르 후보가 아닌 멤버입니다.' using errcode = 'P0001';
  end if;

  -- 골든보이
  if p_g1 = p_g2 or p_g1 = p_g3 or p_g2 = p_g3 then
    raise exception '1·2·3위는 서로 다른 사람이어야 합니다.' using errcode = 'P0001';
  end if;
  if v_member in (p_g1, p_g2, p_g3) then
    raise exception '본인에게는 투표할 수 없습니다.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.members where id in (p_g1, p_g2, p_g3)) <> 3 then
    raise exception '존재하지 않는 멤버입니다.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.members where id in (p_g1, p_g2, p_g3) and golden_boy) <> 3 then
    raise exception '골든보이 후보가 아닌 멤버입니다.' using errcode = 'P0001';
  end if;

  -- 재투표: 이전 투표지와 푸스카스 표를 지우고 새로 기록한다.
  -- 연결 정보는 voters 에만 있고(앱에서 조회 불가), ballots/puskas_votes 에는 투표자 정보가 없다.
  select ballot_id, puskas_ids into v_old_ballot, v_old_pv from public.voters where member_id = v_member for update;
  if v_old_ballot is not null then
    delete from public.ballots where id = v_old_ballot;
  end if;
  if cardinality(v_old_pv) > 0 then
    delete from public.puskas_votes where id = any(v_old_pv);
  end if;

  insert into public.ballots (rank1, rank2, rank3, g1, g2, g3) values (p_rank1, p_rank2, p_rank3, p_g1, p_g2, p_g3)
    returning id into v_new_ballot;
  foreach v_clip in array p_clip_ids loop
    insert into public.puskas_votes (clip_id) values (v_clip) returning id into v_id;
    v_new_pv := v_new_pv || v_id;
  end loop;

  insert into public.voters (member_id, ballot_id, puskas_ids) values (v_member, v_new_ballot, v_new_pv)
  on conflict (member_id) do update set ballot_id = excluded.ballot_id, puskas_ids = excluded.puskas_ids;
end $$;

