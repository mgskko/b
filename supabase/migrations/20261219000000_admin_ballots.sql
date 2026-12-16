-- 관리자용: 멤버별 투표 내용 보기.
-- 재투표용으로 voters 에 저장된 연결(ballot_id, puskas_ids)을 따라가 각 멤버가 고른 내용을 돌려준다.
-- 관리자만 호출할 수 있고, 일반 사용자와 결과 화면에는 나오지 않는다.
create function public.admin_ballots()
returns table (
  member_id int, member_name text,
  clip_numbers int[],
  rank1 int, rank2 int, rank3 int,
  g1 int, g2 int, g3 int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.private_require_admin();
  return query
    select m.id, m.name,
           coalesce((select array_agg(c.number order by c.number)
                       from unnest(v.puskas_ids) pid
                       join public.puskas_votes pv on pv.id = pid
                       join public.clips c on c.id = pv.clip_id), '{}'),
           b.rank1, b.rank2, b.rank3, b.g1, b.g2, b.g3
    from public.voters v
    join public.members m on m.id = v.member_id
    left join public.ballots b on b.id = v.ballot_id
    order by m.sort_order, m.id;
end $$;

revoke execute on function public.admin_ballots() from public, anon;
grant execute on function public.admin_ballots() to authenticated;
