-- 투표 규칙/익명성 테스트. supabase/tests/run.sh 로 실행합니다.
\set ON_ERROR_STOP on
set client_min_messages = notice;

create schema tests;
grant usage on schema tests to anon, authenticated;
create table tests.results (n serial, ok boolean, label text);
grant all on tests.results, tests.results_n_seq to anon, authenticated;

create function tests.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  insert into tests.results (ok, label) values (coalesce(cond, false), label);
  raise notice '% %', case when coalesce(cond, false) then 'PASS' else 'FAIL' end, label;
end $$;

-- sql 실행이 pattern 을 포함한 오류로 실패해야 통과
create function tests.throws(sql text, pattern text, label text) returns void language plpgsql as $$
begin
  execute sql;
  perform tests.ok(false, label || ' (오류가 나지 않음)');
exception when others then
  perform tests.ok(sqlerrm like '%' || pattern || '%', label || ' → ' || sqlerrm);
end $$;

create function tests.as_user(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(uid::text, ''), false);
$$;
grant execute on all functions in schema tests to anon, authenticated;

-- ── 준비(관리자 권한 = 테이블 소유자) ──
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'),  -- 관리자 (고명석)
  ('00000000-0000-0000-0000-000000000001'),  -- 일반 사용자 1
  ('00000000-0000-0000-0000-000000000002'),  -- 일반 사용자 2
  ('00000000-0000-0000-0000-000000000003'),  -- 일반 사용자 3 (멤버 미연결)
  ('00000000-0000-0000-0000-000000000004');  -- 일반 사용자 4
insert into public.admins values ('00000000-0000-0000-0000-00000000000a');
update public.settings set voting_open = true, closes_at = now() + interval '1 day';

-- ── 1. 비로그인(anon) ──
set role anon;
select tests.as_user(null);
select tests.throws($$select public.submit_vote(array[1], 1, 2, 3, 15, 17, 19)$$, 'permission denied', 'anon 은 submit_vote 실행 권한 없음');
select tests.throws($$select public.claim_member(1)$$, 'permission denied', 'anon 은 이름 선택 불가');
select tests.throws($$select * from public.ballots$$, 'permission denied', 'anon 은 ballots 직접 조회 불가');
select tests.ok((select count(*) = 1 from public.get_settings()), 'anon 도 get_settings 는 가능');
reset role;

set role authenticated;
select tests.as_user(null);  -- 토큰 없이 authenticated 로 호출되는 경우
select tests.throws($$select public.submit_vote(array[1], 1, 2, 3, 15, 17, 19)$$, '로그인이 필요합니다', '비로그인 투표 거부');

-- ── 2. 직접 테이블 접근 차단 ──
select tests.as_user('00000000-0000-0000-0000-000000000001');
select tests.throws($$select * from public.ballots$$, 'permission denied', 'ballots 직접 조회 불가');
select tests.throws($$select * from public.voters$$, 'permission denied', 'voters 직접 조회 불가');
select tests.throws($$select * from public.puskas_votes$$, 'permission denied', 'puskas_votes 직접 조회 불가');
select tests.throws($$select * from public.members$$, 'permission denied', 'members 직접 조회 불가(user_id 노출 방지)');
select tests.throws($$select scorer_member_id from public.clips$$, 'permission denied', 'clips 득점자 직접 조회 불가');
select tests.throws($$select * from public.settings$$, 'permission denied', 'settings 직접 조회 불가');
select tests.throws($$insert into public.voters values (1)$$, 'permission denied', 'voters 직접 쓰기 불가');
select tests.throws($$insert into public.ballots (rank1, rank2, rank3) values (1, 2, 3)$$, 'permission denied', 'ballots 직접 쓰기 불가');
select tests.throws($$update public.members set user_id = auth.uid() where id = 1$$, 'permission denied', 'members 직접 수정 불가');
select tests.ok(not exists (select 1 from public.list_clips() c where to_jsonb(c) ? 'scorer_member_id'), 'list_clips 에 득점자 없음');

-- ── 3. 멤버 연결 전 투표 불가 ──
select tests.throws($$select public.submit_vote(array[1], 1, 2, 4, 15, 17, 19)$$, '멤버 연결이 필요합니다', '멤버 미연결 상태 투표 거부');

-- ── 4. 이름 선택 / 잠금 ──
select public.claim_member(5);
select tests.ok((select member_id = 5 from public.my_status()), '사용자1 → 멤버5 연결');
select tests.throws($$select public.claim_member(6)$$, '이미 멤버와 연결된 계정', '한 계정이 두 멤버 연결 불가');
select tests.as_user('00000000-0000-0000-0000-000000000002');
select tests.throws($$select public.claim_member(5)$$, '이미 다른 사람이 선택한 이름', '이미 잠긴 이름 선택 불가');
select tests.throws($$select public.claim_member(999)$$, '존재하지 않는 멤버', '없는 멤버 선택 불가');
select public.claim_member(6);
select tests.ok((select claimed from public.list_members() where id = 5), 'list_members 에 잠김 표시');

-- ── 5. 투표 규칙 ──
select tests.as_user('00000000-0000-0000-0000-000000000001');  -- 멤버 5
select tests.throws($$select public.submit_vote(array[1], 5, 2, 3, 15, 17, 19)$$, '본인에게는 투표할 수 없습니다', '본인 1위 선택 거부');
select tests.throws($$select public.submit_vote(array[1], 2, 3, 5, 15, 17, 19)$$, '본인에게는 투표할 수 없습니다', '본인 3위 선택 거부');
select tests.throws($$select public.submit_vote(array[1], 2, 2, 3, 15, 17, 19)$$, '서로 다른 사람', '1·2위 중복 거부');
select tests.throws($$select public.submit_vote(array[1], 2, 3, 2, 15, 17, 19)$$, '서로 다른 사람', '1·3위 중복 거부');
select tests.throws($$select public.submit_vote(array[1], 2, 3, null, 15, 17, 19)$$, '모든 항목', '빈 항목 거부');
select tests.throws($$select public.submit_vote(array[1], 2, 3, 999, 15, 17, 19)$$, '존재하지 않는 멤버', '없는 멤버 선택 거부');
select tests.throws($$select public.submit_vote(array[999], 1, 2, 3, 15, 17, 19)$$, '선택할 수 없는 영상', '없는 영상 거부');
select public.submit_vote(array[1], 1, 2, 3, 15, 17, 19);
select tests.ok((select has_voted from public.my_status()), '정상 투표 성공');
-- 재투표: 이전 표가 새 표로 바뀐다(개수는 그대로)
reset role;
create temp table before_rv as select (select count(*) from public.ballots) b, (select count(*) from public.puskas_votes) p,
  (select count(*) from public.puskas_votes where clip_id = 2) p2;
grant select on before_rv to authenticated;
set role authenticated;
select public.submit_vote(array[2], 1, 3, 2, 15, 17, 19);
reset role;
select tests.ok((select (select count(*) from public.ballots) = b and (select count(*) from public.puskas_votes) = p
                   and (select count(*) from public.puskas_votes where clip_id = 2) = p2 + 1 from before_rv), '재투표: 이전 표가 교체됨');
select tests.ok((select rank2 = 3 and rank3 = 2 from public.ballots), '재투표: 새 순위로 바뀜');
set role authenticated;
select public.submit_vote(array[1], 1, 2, 3, 15, 17, 19);  -- 아래 결과 테스트를 위해 원래 표로 되돌림
reset role;
select tests.ok((select count(*) = 1 from public.puskas_votes) and (select count(*) = 1 from public.ballots), '재투표 두 번 해도 표는 1개');
set role authenticated;

-- ── 6. 마감/닫힘 ──
reset role;
update public.settings set closes_at = now() - interval '1 minute';
set role authenticated;
select tests.as_user('00000000-0000-0000-0000-000000000002');  -- 멤버 6
select tests.throws($$select public.submit_vote(array[1], 1, 2, 3, 15, 17, 19)$$, '투표 기간이 아닙니다', '마감 시각 이후 제출 거부');
reset role;
update public.settings set closes_at = now() + interval '1 day', voting_open = false;
set role authenticated;
select tests.throws($$select public.submit_vote(array[1], 1, 2, 3, 15, 17, 19)$$, '투표 기간이 아닙니다', '투표 닫힘 상태 제출 거부');
select tests.ok((select not has_voted from public.my_status()), '거부된 제출은 voters 에 기록되지 않음');

-- ── 7. 관리자 권한 ──
select tests.throws($$select * from public.admin_overview()$$, '관리자만', '일반 사용자 admin_overview 거부');
select tests.throws($$select public.admin_update_settings(true, null, true)$$, '관리자만', '일반 사용자 설정 변경 거부');
select tests.throws($$select public.admin_unlink_member(5)$$, '관리자만', '일반 사용자 연결 해제 거부');
select tests.throws($$select * from public.admin_ballots()$$, '관리자만', '일반 사용자 투표 내용 조회 거부');
select tests.throws($$select public.admin_add_clip('x.mp4', 1)$$, '관리자만', '일반 사용자 후보 추가 거부');
select tests.as_user('00000000-0000-0000-0000-00000000000a');
select public.admin_update_settings(true, now() + interval '1 day', false);
select tests.ok((select is_open from public.get_settings()), '관리자 투표 열기');
select tests.ok((select voted from public.admin_overview() where id = 5) and (select not voted from public.admin_overview() where id = 6), '관리자: 참여 여부만 확인');
select tests.throws($$select public.admin_unlink_member(5)$$, '이미 투표한 멤버', '투표한 멤버는 연결 해제 불가');
select public.admin_unlink_member(6);
select tests.ok((select not linked from public.admin_overview() where id = 6), '관리자 연결 해제');
select tests.throws($$select * from public.ballots$$, 'permission denied', '관리자도 앱에서 ballots 직접 조회 불가');
select tests.ok((select clip_numbers = array[1] and rank1 = 1 and rank2 = 2 and rank3 = 3 and g1 = 15 and g2 = 17 and g3 = 19
                   from public.admin_ballots() where member_id = 5), '관리자: 멤버별 투표 내용 조회(admin_ballots)');
select tests.ok((select count(*) = 1 from public.admin_ballots()), 'admin_ballots 는 투표한 멤버만');
select tests.throws($$select public.admin_set_clip_active(1, false)$$, '투표가 시작된 뒤', '투표 시작 후 후보 변경 불가');
select tests.throws($$select public.admin_add_clip('../evil.mp4', 1)$$, '파일명', '이상한 파일명 거부');

-- 연결 해제된 사용자2 는 다시 이름을 고를 수 있다
select tests.as_user('00000000-0000-0000-0000-000000000002');
select public.claim_member(7);
select tests.ok((select member_id = 7 from public.my_status()), '해제 후 다른 이름으로 재연결');

-- ── 8. 결과 비공개/공개 + 동점 판정 ──
select tests.throws($$select public.get_results()$$, '아직 결과가 공개되지 않았습니다', '결과 비공개 상태 거부');
reset role;
-- 동점 판정용 투표지 추가: 멤버 2 와 3 은 같은 점수, 2 가 1위표가 더 많음
--   기존 1표: 1위=1, 2위=2, 3위=3  → 1:3, 2:2, 3:1
--   추가    : 1위=3, 2위=4, 3위=2  → 3:+3=4, 4:2, 2:+1=3
--   추가    : 1위=2, 2위=1, 3위=4  → 2:+3=6, 1:+2=5, 4:+1=3
--   추가    : 1위=3, 2위=9, 3위=8  → 3:+3=7, 9:2, 8:1
--   추가    : 1위=1, 2위=8, 3위=9  → 1:+3=8, 8:+2=3, 9:+1=3
--   최종: 1=8, 3=7, 2=6, 4=3(1위0,2위1), 8=3(1위0,2위1,3위1), 9=3(…)
-- 같은 점수(3점) 4, 8, 9 는 1위표 0으로 같고 2위표 모두 1 → 공동
insert into public.voters values (10), (11), (12), (13);
insert into public.ballots (rank1, rank2, rank3) values (3, 4, 2), (2, 1, 4), (3, 9, 8), (1, 8, 9);
insert into public.puskas_votes (clip_id) values (2), (2), (3), (2);
update public.settings set results_public = true;
-- 1위표 타이브레이크: 멤버 14(점수 6 = 1위 2표) vs 멤버 15(점수 6 = 2위 3표)
insert into public.voters values (14), (15), (16), (17), (18);
insert into public.ballots (rank1, rank2, rank3) values (14, 15, 16), (14, 15, 16), (16, 15, 17);
insert into public.puskas_votes (clip_id) values (1), (1), (1);
set role authenticated;
select tests.as_user('00000000-0000-0000-0000-000000000002');
create temp table r as select public.get_results() as j;
select tests.ok((select (j->>'totalVoters')::int = 10 from r), '총 참여자 수');
select tests.ok((select j->'puskas'->0->>'clipId' = '1' and (j->'puskas'->0->>'votes')::int = 4 from r), '푸스카스 득표순 1위');
select tests.ok((select j->'puskas'->0->>'scorerName' is not null and j->'puskas'->0->>'scorerMemberId' is not null from r), '결과에서만 득점자 공개(이름·id)');
select tests.ok((select j->'ballon'->0->>'memberId' = '1' and (j->'ballon'->0->>'points')::int = 8 from r), '발롱도르 점수순 1위');
select tests.ok((
  select (select ord from jsonb_array_elements(j->'ballon') with ordinality e(v, ord) where v->>'memberId' = '14')
       < (select ord from jsonb_array_elements(j->'ballon') with ordinality e(v, ord) where v->>'memberId' = '15')
  from r), '동점 시 1위표 많은 쪽이 앞 (14 > 15)');
select tests.ok((select (v->>'points')::int = 6 from r, jsonb_array_elements(j->'ballon') v where v->>'memberId' in ('14')) , '14번 6점');
select tests.ok((select (v->>'points')::int = 6 from r, jsonb_array_elements(j->'ballon') v where v->>'memberId' in ('15')) , '15번 6점');
select tests.ok((select not (j::text ~ '"user_id"|"member_id"|"ballot') from r), '결과에 개별 투표지/식별자 없음');
reset role;

-- 2위표 타이브레이크 단독 검증 (임시 데이터)
begin;
  delete from public.ballots; delete from public.voters;
  -- 멤버 1: 1위1 2위1 3위0 = 5점 / 멤버 2: 1위1 2위0 3위2 = 5점 → 1위표 같음, 2위표 많은 1이 앞
  insert into public.ballots (rank1, rank2, rank3) values (1, 3, 2), (2, 1, 4), (5, 6, 2);
  set local role authenticated;
  select tests.as_user('00000000-0000-0000-0000-000000000002');
  select tests.ok((select (public.get_results()->'ballon'->0->>'memberId') = '1'
                       and (public.get_results()->'ballon'->1->>'memberId') = '2'), '동점·1위표 동률 시 2위표 많은 쪽이 앞');
rollback;

-- ── 9. 익명성 구조 검사 ──
select tests.ok((select array_agg(column_name::text order by ordinal_position) = array['id','rank1','rank2','rank3','g1','g2','g3']
  from information_schema.columns where table_schema = 'public' and table_name = 'ballots'), 'ballots 컬럼: id, rank1~3, g1~3 뿐(시각·사용자 없음)');
select tests.ok((select data_type = 'uuid' and column_default like '%gen_random_uuid%'
  from information_schema.columns where table_schema = 'public' and table_name = 'ballots' and column_name = 'id'), 'ballots.id 는 랜덤 uuid');
select tests.ok((select array_agg(column_name::text order by ordinal_position) = array['id','clip_id']
  from information_schema.columns where table_schema = 'public' and table_name = 'puskas_votes'), 'puskas_votes 컬럼: id, clip_id 뿐(투표자·투표지와 연결 없음)');
select tests.ok((select array_agg(column_name::text order by ordinal_position) = array['member_id','ballot_id','puskas_ids']
  from information_schema.columns where table_schema = 'public' and table_name = 'voters'), 'voters 컬럼: member_id + 재투표용 연결(시각 없음)');
select tests.ok(not exists (select 1 from information_schema.table_constraints tc
  join information_schema.constraint_column_usage u using (constraint_name)
  where tc.table_name in ('ballots','voters') and tc.constraint_type = 'FOREIGN KEY'
    and ((tc.table_name = 'ballots' and u.table_name = 'voters') or (tc.table_name = 'voters' and u.table_name = 'ballots'))), 'voters ↔ ballots 연결 FK 없음');
select tests.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname like 'admin_%' and p.prosrc ilike '%ballots%' and p.proname not in ('admin_set_clip_active', 'admin_ballots')),
  '관리자 RPC 중 ballots 를 읽는 것은 후보 잠금 확인과 admin_ballots 뿐');
select tests.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and not (coalesce(p.proconfig, '{}') @> array['search_path=""'])),
  '모든 security definer 함수에 search_path 고정');

-- ── 10. 서현석(발롱도르 후보 제외, 푸스카스 3표) + 골든보이 ──
begin;
  update public.settings set voting_open = true, closes_at = now() + interval '1 day', results_public = true;
  create temp table pv0 as select count(*) c from public.puskas_votes;
  set local role authenticated;
  select tests.as_user('00000000-0000-0000-0000-000000000003');
  select public.claim_member(20);
  select tests.ok((select puskas_votes = 3 and not ballon_eligible from public.list_members() where id = 20), '서현석: 푸스카스 3표, 발롱도르 후보 아님');
  select tests.ok((select array_agg(id order by id) = array[2,4,10,12,15,17,19] from public.list_members() where golden_boy), '골든보이 후보 7명');
  select tests.throws($$select public.submit_vote(array[1], 1, 2, 3, 15, 17, 19)$$, '모든 항목', '3표여야 하는데 1표 → 거부');
  select tests.throws($$select public.submit_vote(array[1,2,3,1], 1, 2, 3, 15, 17, 19)$$, '모든 항목', '3표여야 하는데 4표 → 거부');
  select tests.throws($$select public.submit_vote(array[1,null,2], 1, 2, 3, 15, 17, 19)$$, '모든 항목', '빈 표 거부');
  select tests.throws($$select public.submit_vote(array[1,1,999], 1, 2, 3, 15, 17, 19)$$, '선택할 수 없는 영상', '없는 영상 거부');
  select tests.throws($$select public.submit_vote(array[1,1,1], 1, 2, 3, 15, 17, 1)$$, '골든보이 후보가 아닌', '골든보이 후보 아닌 사람 거부');
  select tests.throws($$select public.submit_vote(array[1,1,1], 1, 2, 3, 15, 17, 15)$$, '서로 다른', '골든보이 중복 거부');
  select public.submit_vote(array[1,1,2], 1, 2, 3, 15, 17, 19);
  select tests.ok((select has_voted from public.my_status()), '서현석: 같은 영상 중복 포함 3표 제출 성공');
  reset role;
  select tests.ok((select count(*) - (select c from pv0) = 3 from public.puskas_votes), '푸스카스 표 3개 기록');
  update public.members set user_id = '00000000-0000-0000-0000-000000000004' where id = 19;  -- 골든보이 후보인 권세준으로 사용자4 연결
  set local role authenticated;
  select tests.as_user('00000000-0000-0000-0000-000000000004');
  select tests.throws($$select public.submit_vote(array[1], 1, 2, 3, 15, 17, 19)$$, '본인에게는 투표할 수 없습니다', '골든보이 본인 선택 거부');
  select tests.throws($$select public.submit_vote(array[1], 20, 2, 3, 15, 17, 2)$$, '발롱도르 후보가 아닌', '서현석에게는 발롱도르 투표 불가');
  select tests.throws($$select public.submit_vote(array[1,1,1], 1, 2, 3, 17, 15, 2)$$, '모든 항목', '일반 멤버는 1표만(3표 거부)');
  select public.submit_vote(array[3], 1, 2, 3, 17, 2, 15);
  select tests.ok((select has_voted from public.my_status()), '일반 멤버 1표 제출 성공');
  create temp table r2 as select public.get_results() as j;
  select tests.ok((select not exists (select 1 from jsonb_array_elements(j->'ballon') v where v->>'memberId' = '20') from r2), '결과의 발롱도르에 서현석 없음');
  select tests.ok((select jsonb_array_length(j->'golden') = 7 from r2), '결과에 골든보이 7명');
  select tests.ok((select (j->'golden'->0->>'memberId') = '15' and (j->'golden'->1->>'memberId') = '17' and (j->'golden'->0->>'points')::int = 7 and (j->'golden'->1->>'points')::int = 7 from r2), '골든보이 동점(7점) 시 1위표 많은 15번이 17번보다 앞');
rollback;

-- ── 요약 ──
do $$
declare f int; t int;
begin
  select count(*) filter (where not ok), count(*) into f, t from tests.results;
  raise notice '==== % / % 통과 ====', t - f, t;
  if f > 0 then raise exception '% 개 실패', f; end if;
end $$;
