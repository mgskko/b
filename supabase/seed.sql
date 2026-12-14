-- 멤버 19명 (포지션 순). 이름은 언제든 update 로 바꿀 수 있습니다.
insert into public.members (id, name, sort_order) values
  ( 1, '오수환',  1), ( 2, '김형주',  2),
  ( 3, '고명석',  3), ( 4, '손창민',  4), ( 5, '최영재',  5), ( 6, '신동호',  6),
  ( 7, '명찬희',  7), ( 8, '이민혁',  8), ( 9, '신형찬',  9),
  (10, '아이삭', 10), (11, '윤태규', 11), (12, '허제욱', 12),
  (13, '이래현', 13), (14, '유성민', 14), (15, '박동우', 15), (16, '장고호', 16),
  (17, '임정민', 17), (18, '김덕용', 18), (19, '권세준', 19)
on conflict (id) do update set name = excluded.name, sort_order = excluded.sort_order;

-- 푸스카스 후보: public/clips/clips.json 과 같은 내용으로 맞춰 주세요.
insert into public.clips (number, file, scorer_member_id) values
  (1, 'sample1.mp4', 13),
  (2, 'sample2.mp4', 10),
  (3, 'sample3.mp4',  9)
on conflict (file) do nothing;

-- 초대 코드는 여기 넣지 않습니다(저장소가 공개라서). README의 "초대 코드 설정"을 따라 SQL Editor에서 직접 설정하세요.
