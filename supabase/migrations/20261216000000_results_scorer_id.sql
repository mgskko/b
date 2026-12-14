-- 결과에 득점자 멤버 id 추가(영어 화면에서 영문 이름을 보여 주기 위해). 나머지는 이전 정의와 동일.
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
               (select count(*) from public.ballots b where b.clip_id = c.id) as votes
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
        group by m.id, m.name
      ) y
    ), '[]'::jsonb)
  );
end $$;
