-- 1) 골든보이 부문 추가(올해 영입 선수 대상, 1·2·3위 = 3·2·1점)
-- 2) 서현석(id 20): 발롱도르 후보 제외, 푸스카스 3표(같은 영상 중복 허용)
-- 3) 푸스카스 표를 ballots 에서 분리 → 투표지 한 장에 선택이 다 묶이지 않고, 3표인 사람의 투표지가 눈에 띄지 않는다.

alter table public.members
  add column ballon_eligible boolean not null default true,   -- 발롱도르 후보 여부
  add column golden_boy      boolean not null default false,  -- 골든보이 후보 여부
  add column puskas_votes    int     not null default 1 check (puskas_votes between 1 and 10);

insert into public.members (id, name, sort_order, ballon_eligible, puskas_votes)
values (20, '서현석', 20, false, 3)
on conflict (id) do update set ballon_eligible = false, puskas_votes = 3;

-- 박동우, 아이삭, 임정민, 권세준, 김형주, 손창민, 허제욱
update public.members set golden_boy = true where id in (15, 10, 17, 19, 2, 4, 12);

-- 푸스카스 표: 영상 id 만 저장. 투표자·투표지와 연결 정보 없음.
create table public.puskas_votes (
  id      uuid primary key default gen_random_uuid(),
  clip_id int  not null references public.clips (id)
);
alter table public.puskas_votes enable row level security;
revoke all on public.puskas_votes from anon, authenticated;

-- 기존 투표지의 푸스카스 표를 옮기고 컬럼 제거
insert into public.puskas_votes (clip_id) select clip_id from public.ballots;
alter table public.ballots drop column clip_id;

-- 골든보이 1·2·3위(기존 투표지가 있을 수 있어 nullable, 제출 함수가 필수로 검증)
alter table public.ballots
  add column g1 int references public.members (id),
  add column g2 int references public.members (id),
  add column g3 int references public.members (id),
  add constraint ballots_golden_distinct check (g1 <> g2 and g1 <> g3 and g2 <> g3);

-- ── 멤버 목록: 후보 여부와 표 수 포함 ──
drop function public.list_members();
create function public.list_members()
returns table (id int, name text, claimed boolean, ballon_eligible boolean, golden_boy boolean, puskas_votes int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '28000';
  end if;
  return query
    select m.id, m.name, m.user_id is not null, m.ballon_eligible, m.golden_boy, m.puskas_votes
    from public.members m order by m.sort_order, m.id;
end $$;

-- ── 투표 제출 ──
drop function public.submit_vote(int, int, int, int);
create function public.submit_vote(
  p_clip_ids int[],
  p_rank1 int, p_rank2 int, p_rank3 int,
  p_g1 int, p_g2 int, p_g3 int)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_member int;
  v_pv int;
  v_clip int;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '28000';
  end if;

  select id, puskas_votes into v_member, v_pv from public.members where user_id = auth.uid() for update;
  if v_member is null then
    raise exception '멤버 연결이 필요합니다.' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.voters where member_id = v_member) then
    raise exception '이미 투표를 제출했습니다.' using errcode = 'P0001';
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

  insert into public.voters (member_id) values (v_member);
  insert into public.ballots (rank1, rank2, rank3, g1, g2, g3) values (p_rank1, p_rank2, p_rank3, p_g1, p_g2, p_g3);
  foreach v_clip in array p_clip_ids loop
    insert into public.puskas_votes (clip_id) values (v_clip);
  end loop;
exception
  when unique_violation then
    raise exception '이미 투표를 제출했습니다.' using errcode = 'P0001';
end $$;

-- ── 결과 ──
create or replace function public.get_results()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_public boolean;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '28000';
  end if;
  select results_public into v_public from public.settings where id;
  if not v_public then
    raise exception '아직 결과가 공개되지 않았습니다.' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'totalVoters', (select count(*) from public.voters),
    'puskas', coalesce((
      select jsonb_agg(x order by x.votes desc, x.number)
      from (
        select c.id as "clipId", c.number, c.file, m.id as "scorerMemberId", m.name as "scorerName",
               (select count(*) from public.puskas_votes pv where pv.clip_id = c.id) as votes
        from public.clips c join public.members m on m.id = c.scorer_member_id
      ) x
    ), '[]'::jsonb),
    'ballon', coalesce((
      select jsonb_agg(to_jsonb(y) order by y.points desc, y.rank1 desc, y.rank2 desc, y."memberId")
      from (
        select m.id as "memberId", m.name,
               count(*) filter (where b.rank1 = m.id) as rank1,
               count(*) filter (where b.rank2 = m.id) as rank2,
               count(*) filter (where b.rank3 = m.id) as rank3,
               3 * count(*) filter (where b.rank1 = m.id)
             + 2 * count(*) filter (where b.rank2 = m.id)
             +     count(*) filter (where b.rank3 = m.id) as points
        from public.members m
        left join public.ballots b on m.id in (b.rank1, b.rank2, b.rank3)
        where m.ballon_eligible
        group by m.id, m.name
      ) y
    ), '[]'::jsonb),
    'golden', coalesce((
      select jsonb_agg(to_jsonb(y) order by y.points desc, y.rank1 desc, y.rank2 desc, y."memberId")
      from (
        select m.id as "memberId", m.name,
               count(*) filter (where b.g1 = m.id) as rank1,
               count(*) filter (where b.g2 = m.id) as rank2,
               count(*) filter (where b.g3 = m.id) as rank3,
               3 * count(*) filter (where b.g1 = m.id)
             + 2 * count(*) filter (where b.g2 = m.id)
             +     count(*) filter (where b.g3 = m.id) as points
        from public.members m
        left join public.ballots b on m.id in (b.g1, b.g2, b.g3)
        where m.golden_boy
        group by m.id, m.name
      ) y
    ), '[]'::jsonb)
  );
end $$;

-- ── 실행 권한(새로 만든 함수는 기본 비공개 → 필요한 것만 허용) ──
revoke execute on function public.list_members(), public.submit_vote(int[], int, int, int, int, int, int) from public, anon;
grant execute on function public.list_members(), public.submit_vote(int[], int, int, int, int, int, int) to authenticated;
