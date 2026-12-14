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
update public.settings set invite_code_hash = extensions.crypt('BUNNIES2026', extensions.gen_salt('bf')),
  voting_open = true, closes_at = now() + interval '1 day';

-- ── 1. 비로그인(anon) ──
set role anon;
select tests.as_user(null);
select tests.throws($$select public.submit_vote(1, 1, 2, 3)$$, 'permission denied', 'anon 은 submit_vote 실행 권한 없음');
select tests.throws($$select * from public.ballots$$, 'permission denied', 'anon 은 ballots 직접 조회 불가');
select tests.ok((select count(*) = 1 from public.get_settings()), 'anon 도 get_settings 는 가능');
reset role;

set role authenticated;
select tests.as_user(null);  -- 토큰 없이 authenticated 로 호출되는 경우
select tests.throws($$select public.submit_vote(1, 1, 2, 3)$$, '로그인이 필요합니다', '비로그인 투표 거부');

-- ── 2. 직접 테이블 접근 차단 ──
select tests.as_user('00000000-0000-0000-0000-000000000001');
select tests.throws($$select * from public.ballots$$, 'permission denied', 'ballots 직접 조회 불가');
select tests.throws($$select * from public.voters$$, 'permission denied', 'voters 직접 조회 불가');
select tests.throws($$select * from public.members$$, 'permission denied', 'members 직접 조회 불가(user_id 노출 방지)');
select tests.throws($$select scorer_member_id from public.clips$$, 'permission denied', 'clips 득점자 직접 조회 불가');
select tests.throws($$select invite_code_hash from public.settings$$, 'permission denied', '초대 코드 해시 조회 불가');
select tests.throws($$insert into public.voters values (1)$$, 'permission denied', 'voters 직접 쓰기 불가');
select tests.throws($$insert into public.ballots (clip_id, rank1, rank2, rank3) values (1, 1, 2, 3)$$, 'permission denied', 'ballots 직접 쓰기 불가');
select tests.throws($$update public.members set user_id = auth.uid() where id = 1$$, 'permission denied', 'members 직접 수정 불가');
select tests.ok(not exists (select 1 from public.list_clips() c where to_jsonb(c) ? 'scorer_member_id'), 'list_clips 에 득점자 없음');

-- ── 3. 멤버 연결 전 투표 불가 ──
select tests.throws($$select public.submit_vote(1, 1, 2, 4)$$, '멤버 연결이 필요합니다', '멤버 미연결 상태 투표 거부');

-- ── 4. 초대 코드 / 이름 잠금 ──
select tests.throws($$select public.claim_member('WRONG', 5)$$, '초대 코드가 올바르지 않습니다', '틀린 초대 코드 거부');
select public.claim_member(' bunnies2026 ', 5);   -- 대소문자/공백 허용
select tests.ok((select member_id = 5 from public.my_status()), '사용자1 → 멤버5 연결');
select tests.throws($$select public.claim_member('BUNNIES2026', 6)$$, '이미 멤버와 연결된 계정', '한 계정이 두 멤버 연결 불가');
select tests.as_user('00000000-0000-0000-0000-000000000002');
select tests.throws($$select public.claim_member('BUNNIES2026', 5)$$, '이미 다른 사람이 선택한 이름', '이미 잠긴 이름 선택 불가');
select tests.throws($$select public.claim_member('BUNNIES2026', 999)$$, '존재하지 않는 멤버', '없는 멤버 선택 불가');
select public.claim_member('BUNNIES2026', 6);
select tests.ok((select claimed from public.list_members() where id = 5), 'list_members 에 잠김 표시');

-- ── 5. 투표 규칙 ──
select tests.as_user('00000000-0000-0000-0000-000000000001');  -- 멤버 5
select tests.throws($$select public.submit_vote(1, 5, 2, 3)$$, '본인에게는 투표할 수 없습니다', '본인 1위 선택 거부');
select tests.throws($$select public.submit_vote(1, 2, 3, 5)$$, '본인에게는 투표할 수 없습니다', '본인 3위 선택 거부');
select tests.throws($$select public.submit_vote(1, 2, 2, 3)$$, '서로 다른 사람', '1·2위 중복 거부');
select tests.throws($$select public.submit_vote(1, 2, 3, 2)$$, '서로 다른 사람', '1·3위 중복 거부');
select tests.throws($$select public.submit_vote(1, 2, 3, null)$$, '모든 항목', '빈 항목 거부');
select tests.throws($$select public.submit_vote(1, 2, 3, 999)$$, '존재하지 않는 멤버', '없는 멤버 선택 거부');
select tests.throws($$select public.submit_vote(999, 1, 2, 3)$$, '선택할 수 없는 영상', '없는 영상 거부');
select public.submit_vote(1, 1, 2, 3);
select tests.ok((select has_voted from public.my_status()), '정상 투표 성공');
select tests.throws($$select public.submit_vote(2, 1, 2, 3)$$, '이미 투표를 제출했습니다', '중복 투표 거부');

-- ── 6. 마감/닫힘 ──
reset role;
update public.settings set closes_at = now() - interval '1 minute';
set role authenticated;
select tests.as_user('00000000-0000-0000-0000-000000000002');  -- 멤버 6
select tests.throws($$select public.submit_vote(1, 1, 2, 3)$$, '투표 기간이 아닙니다', '마감 시각 이후 제출 거부');
reset role;
update public.settings set closes_at = now() + interval '1 day', voting_open = false;
set role authenticated;
select tests.throws($$select public.submit_vote(1, 1, 2, 3)$$, '투표 기간이 아닙니다', '투표 닫힘 상태 제출 거부');
select tests.ok((select not has_voted from public.my_status()), '거부된 제출은 voters 에 기록되지 않음');

-- ── 7. 관리자 권한 ──
select tests.throws($$select * from public.admin_overview()$$, '관리자만', '일반 사용자 admin_overview 거부');
select tests.throws($$select public.admin_update_settings(true, null, true)$$, '관리자만', '일반 사용자 설정 변경 거부');
select tests.throws($$select public.admin_unlink_member(5)$$, '관리자만', '일반 사용자 연결 해제 거부');
select tests.throws($$select public.admin_add_clip('x.mp4', 1)$$, '관리자만', '일반 사용자 후보 추가 거부');
select tests.as_user('00000000-0000-0000-0000-00000000000a');
select public.admin_update_settings(true, now() + interval '1 day', false);
select tests.ok((select is_open from public.get_settings()), '관리자 투표 열기');
select tests.ok((select voted from public.admin_overview() where id = 5) and (select not voted from public.admin_overview() where id = 6), '관리자: 참여 여부만 확인');
select tests.throws($$select public.admin_unlink_member(5)$$, '이미 투표한 멤버', '투표한 멤버는 연결 해제 불가');
select public.admin_unlink_member(6);
select tests.ok((select not linked from public.admin_overview() where id = 6), '관리자 연결 해제');
select tests.throws($$select * from public.ballots$$, 'permission denied', '관리자도 앱에서 ballots 직접 조회 불가');
select tests.throws($$select public.admin_set_clip_active(1, false)$$, '투표가 시작된 뒤', '투표 시작 후 후보 변경 불가');
select tests.throws($$select public.admin_add_clip('../evil.mp4', 1)$$, '파일명', '이상한 파일명 거부');

-- 연결 해제된 사용자2 는 다시 이름을 고를 수 있다
select tests.as_user('00000000-0000-0000-0000-000000000002');
select public.claim_member('BUNNIES2026', 7);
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
insert into public.ballots (clip_id, rank1, rank2, rank3) values (2, 3, 4, 2), (2, 2, 1, 4), (3, 3, 9, 8), (2, 1, 8, 9);
update public.settings set results_public = true;
-- 1위표 타이브레이크: 멤버 14(점수 6 = 1위 2표) vs 멤버 15(점수 6 = 2위 3표)
insert into public.voters values (14), (15), (16), (17), (18);
insert into public.ballots (clip_id, rank1, rank2, rank3) values (1, 14, 15, 16), (1, 14, 15, 16), (1, 16, 15, 17);
set role authenticated;
select tests.as_user('00000000-0000-0000-0000-000000000002');
create temp table r as select public.get_results() as j;
select tests.ok((select (j->>'totalVoters')::int = 10 from r), '총 참여자 수');
select tests.ok((select j->'puskas'->0->>'clipId' = '1' and (j->'puskas'->0->>'votes')::int = 4 from r), '푸스카스 득표순 1위');
select tests.ok((select j->'puskas'->0->>'scorerName' is not null from r), '결과에서만 득점자 공개');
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
  insert into public.ballots (clip_id, rank1, rank2, rank3) values (1, 1, 3, 2), (1, 2, 1, 4), (1, 5, 6, 2);
  set local role authenticated;
  select tests.as_user('00000000-0000-0000-0000-000000000002');
  select tests.ok((select (public.get_results()->'ballon'->0->>'memberId') = '1'
                       and (public.get_results()->'ballon'->1->>'memberId') = '2'), '동점·1위표 동률 시 2위표 많은 쪽이 앞');
rollback;

-- ── 9. 익명성 구조 검사 ──
select tests.ok((select array_agg(column_name::text order by ordinal_position) = array['id','clip_id','rank1','rank2','rank3']
  from information_schema.columns where table_schema = 'public' and table_name = 'ballots'), 'ballots 컬럼: id, clip_id, rank1~3 뿐');
select tests.ok((select data_type = 'uuid' and column_default like '%gen_random_uuid%'
  from information_schema.columns where table_schema = 'public' and table_name = 'ballots' and column_name = 'id'), 'ballots.id 는 랜덤 uuid');
select tests.ok((select array_agg(column_name::text) = array['member_id']
  from information_schema.columns where table_schema = 'public' and table_name = 'voters'), 'voters 컬럼: member_id 뿐(시각 없음)');
select tests.ok(not exists (select 1 from information_schema.table_constraints tc
  join information_schema.constraint_column_usage u using (constraint_name)
  where tc.table_name in ('ballots','voters') and tc.constraint_type = 'FOREIGN KEY'
    and ((tc.table_name = 'ballots' and u.table_name = 'voters') or (tc.table_name = 'voters' and u.table_name = 'ballots'))), 'voters ↔ ballots 연결 FK 없음');
select tests.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname like 'admin_%' and p.prosrc ilike '%ballots%' and p.proname <> 'admin_set_clip_active'),
  '관리자 RPC는 ballots를 읽지 않음(후보 잠금 확인 제외)');
select tests.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and not (coalesce(p.proconfig, '{}') @> array['search_path=""'])),
  '모든 security definer 함수에 search_path 고정');

-- ── 요약 ──
do $$
declare f int; t int;
begin
  select count(*) filter (where not ok), count(*) into f, t from tests.results;
  raise notice '==== % / % 통과 ====', t - f, t;
  if f > 0 then raise exception '% 개 실패', f; end if;
end $$;
