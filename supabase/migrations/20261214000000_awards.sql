-- FC 버니즈 연말 시상식 투표 스키마
-- 원칙: 클라이언트(anon/authenticated)는 테이블에 직접 접근하지 못하고, 아래 security definer RPC만 호출한다.
--       voters(누가 투표했나)와 ballots(무엇을 골랐나)는 서로를 가리키는 컬럼이 없다.

create extension if not exists pgcrypto with schema extensions;

-- ───────────────────────── 테이블 ─────────────────────────
create table public.members (
  id         int primary key,
  name       text not null unique,
  sort_order int  not null default 0,
  user_id    uuid unique references auth.users (id) on delete set null  -- 한 카카오 계정 = 한 멤버
);

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.settings (
  id               boolean primary key default true check (id),  -- 한 행만 존재
  voting_open      boolean     not null default false,
  closes_at        timestamptz,
  results_public   boolean     not null default false,
  invite_code_hash text                                           -- bcrypt 해시. 평문 저장 안 함
);
insert into public.settings (id) values (true);

create table public.clips (
  id               int generated always as identity primary key,
  number           int  not null unique,
  file             text not null unique check (file ~* '^[A-Za-z0-9._-]+\.mp4$'),
  scorer_member_id int  not null references public.members (id),
  active           boolean not null default true
);

-- 누가 투표했는지. 시각도 저장하지 않는다.
create table public.voters (
  member_id int primary key references public.members (id)
);

-- 무엇을 골랐는지. user_id/시각/순차 id 없음. 랜덤 uuid만.
create table public.ballots (
  id      uuid primary key default gen_random_uuid(),
  clip_id int not null references public.clips (id),
  rank1   int not null references public.members (id),
  rank2   int not null references public.members (id),
  rank3   int not null references public.members (id),
  check (rank1 <> rank2 and rank1 <> rank3 and rank2 <> rank3)
);

-- ───────────────────────── 접근 차단 ─────────────────────────
alter table public.members  enable row level security;
alter table public.admins   enable row level security;
alter table public.settings enable row level security;
alter table public.clips    enable row level security;
alter table public.voters   enable row level security;
alter table public.ballots  enable row level security;
-- 정책을 하나도 만들지 않으므로 RLS가 모든 행을 막는다. 권한 자체도 회수(이중 잠금).
revoke all on public.members, public.admins, public.settings, public.clips, public.voters, public.ballots
  from anon, authenticated;

-- ───────────────────────── 헬퍼 ─────────────────────────
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create function public.private_require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception '관리자만 사용할 수 있습니다.' using errcode = '42501';
  end if;
end $$;

create function public.voting_is_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select s.voting_open and (s.closes_at is null or now() < s.closes_at)
  from public.settings s where s.id;
$$;

-- ───────────────────────── 사용자 RPC ─────────────────────────
create function public.get_settings()
returns table (voting_open boolean, closes_at timestamptz, results_public boolean, is_open boolean)
language sql stable security definer set search_path = '' as $$
  select s.voting_open, s.closes_at, s.results_public, public.voting_is_open()
  from public.settings s where s.id;
$$;

create function public.my_status()
returns table (member_id int, member_name text, has_voted boolean, is_admin boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '28000';
  end if;
  return query
    select m.id, m.name, exists (select 1 from public.voters v where v.member_id = m.id), public.is_admin()
    from (select 1) one
    left join public.members m on m.user_id = auth.uid();
end $$;

create function public.list_members()
returns table (id int, name text, claimed boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '28000';
  end if;
  return query select m.id, m.name, m.user_id is not null from public.members m order by m.sort_order, m.id;
end $$;

create function public.claim_member(p_code text, p_member_id int)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_hash text;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '28000';
  end if;
  select invite_code_hash into v_hash from public.settings where id;
  if v_hash is null or extensions.crypt(upper(trim(coalesce(p_code, ''))), v_hash) <> v_hash then
    raise exception '초대 코드가 올바르지 않습니다.' using errcode = 'P0001';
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
  when unique_violation then  -- 동시에 두 이름을 잡으려는 경우
    raise exception '이미 멤버와 연결된 계정입니다.' using errcode = 'P0001';
end $$;

-- 득점자 정보는 내려주지 않는다
create function public.list_clips()
returns table (id int, number int, file text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '28000';
  end if;
  return query select c.id, c.number, c.file from public.clips c where c.active order by c.number;
end $$;

-- 투표 제출: 모든 규칙을 서버에서 검증하고 voters와 ballots를 한 트랜잭션으로 기록
create function public.submit_vote(p_clip_id int, p_rank1 int, p_rank2 int, p_rank3 int)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_member int;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '28000';
  end if;

  select id into v_member from public.members where user_id = auth.uid() for update;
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

  if p_rank1 is null or p_rank2 is null or p_rank3 is null or p_clip_id is null then
    raise exception '모든 항목을 선택해야 합니다.' using errcode = 'P0001';
  end if;
  if p_rank1 = p_rank2 or p_rank1 = p_rank3 or p_rank2 = p_rank3 then
    raise exception '1·2·3위는 서로 다른 사람이어야 합니다.' using errcode = 'P0001';
  end if;
  if v_member in (p_rank1, p_rank2, p_rank3) then
    raise exception '본인에게는 투표할 수 없습니다.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.members where id in (p_rank1, p_rank2, p_rank3)) <> 3 then
    raise exception '존재하지 않는 멤버입니다.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.clips where id = p_clip_id and active) then
    raise exception '선택할 수 없는 영상입니다.' using errcode = 'P0001';
  end if;

  insert into public.voters (member_id) values (v_member);
  insert into public.ballots (clip_id, rank1, rank2, rank3) values (p_clip_id, p_rank1, p_rank2, p_rank3);
exception
  when unique_violation then
    raise exception '이미 투표를 제출했습니다.' using errcode = 'P0001';
end $$;

-- 결과: results_public 일 때만 집계값을 반환. 개별 투표지는 반환하지 않는다.
create function public.get_results()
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
        select c.id as "clipId", c.number, c.file, m.name as "scorerName",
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

-- ───────────────────────── 관리자 RPC ─────────────────────────
-- 참여 여부만 반환. ballots는 전혀 참조하지 않는다.
create function public.admin_overview()
returns table (id int, name text, linked boolean, voted boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.private_require_admin();
  return query
    select m.id, m.name, m.user_id is not null, exists (select 1 from public.voters v where v.member_id = m.id)
    from public.members m order by m.sort_order, m.id;
end $$;

create function public.admin_update_settings(p_voting_open boolean, p_closes_at timestamptz, p_results_public boolean)
returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.private_require_admin();
  update public.settings
     set voting_open = coalesce(p_voting_open, false),
         closes_at = p_closes_at,
         results_public = coalesce(p_results_public, false)
   where id;
end $$;

create function public.admin_unlink_member(p_member_id int)
returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.private_require_admin();
  if exists (select 1 from public.voters where member_id = p_member_id) then
    raise exception '이미 투표한 멤버는 연결을 해제할 수 없습니다.' using errcode = 'P0001';
  end if;
  update public.members set user_id = null where id = p_member_id;
  if not found then
    raise exception '존재하지 않는 멤버입니다.' using errcode = 'P0001';
  end if;
end $$;

create function public.admin_list_clips()
returns table (id int, number int, file text, scorer_member_id int, active boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.private_require_admin();
  return query select c.id, c.number, c.file, c.scorer_member_id, c.active from public.clips c order by c.number;
end $$;

create function public.admin_add_clip(p_file text, p_scorer_member_id int)
returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.private_require_admin();
  if p_file is null or p_file !~* '^[A-Za-z0-9._-]+\.mp4$' then
    raise exception '파일명은 영문/숫자로 된 .mp4 여야 합니다.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.clips where file = p_file) then
    raise exception '이미 등록된 파일입니다.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.members where id = p_scorer_member_id) then
    raise exception '득점자를 선택하세요.' using errcode = 'P0001';
  end if;
  insert into public.clips (number, file, scorer_member_id)
  values ((select coalesce(max(number), 0) + 1 from public.clips), p_file, p_scorer_member_id);
end $$;

create function public.admin_set_clip_active(p_clip_id int, p_active boolean)
returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.private_require_admin();
  if exists (select 1 from public.ballots) then
    raise exception '투표가 시작된 뒤에는 후보를 바꿀 수 없습니다.' using errcode = 'P0001';
  end if;
  update public.clips set active = p_active where id = p_clip_id;
  if not found then
    raise exception '존재하지 않는 후보입니다.' using errcode = 'P0001';
  end if;
end $$;

-- ───────────────────────── 실행 권한 ─────────────────────────
-- 함수는 기본적으로 PUBLIC 실행 가능 → 모두 회수 후 필요한 것만 허용
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.get_settings() to anon, authenticated;
grant execute on function
  public.is_admin(), public.my_status(), public.list_members(), public.claim_member(text, int),
  public.list_clips(), public.submit_vote(int, int, int, int), public.get_results(),
  public.admin_overview(), public.admin_update_settings(boolean, timestamptz, boolean),
  public.admin_unlink_member(int), public.admin_list_clips(), public.admin_add_clip(text, int),
  public.admin_set_clip_active(int, boolean)
  to authenticated;
-- 이후 새로 만드는 함수도 자동 공개되지 않게
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
