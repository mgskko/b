-- 멤버 20명 (선수 19명 + 서현석). 이름은 언제든 update 로 바꿀 수 있습니다.
insert into public.members (id, name, sort_order) values
  ( 1, '오수환',  1), ( 2, '김형주',  2),
  ( 3, '고명석',  3), ( 4, '손창민',  4), ( 5, '최영재',  5), ( 6, '신동호',  6),
  ( 7, '명찬희',  7), ( 8, '이민혁',  8), ( 9, '신형찬',  9),
  (10, '아이삭', 10), (11, '윤태규', 11), (12, '허제욱', 12),
  (13, '이래현', 13), (14, '유성민', 14), (15, '박동우', 15), (16, '장고호', 16),
  (17, '임정민', 17), (18, '김덕용', 18), (19, '권세준', 19),
  (20, '서현석', 20)
on conflict (id) do update set name = excluded.name, sort_order = excluded.sort_order;

-- 서현석: 발롱도르 후보 제외, 푸스카스 3표
update public.members set ballon_eligible = false, puskas_votes = 3 where id = 20;
-- 골든보이 후보(올해 영입): 박동우, 아이삭, 임정민, 권세준, 김형주, 손창민, 허제욱
update public.members set golden_boy = true where id in (15, 10, 17, 19, 2, 4, 12);

-- 푸스카스 후보: public/clips/clips.json 과 같은 내용으로 맞춰 주세요.
insert into public.clips (number, file, scorer_member_id) values
  ( 1, 'goal01.mp4',  8),
  ( 2, 'goal02.mp4', 13),
  ( 3, 'goal03.mp4', 14),
  ( 4, 'goal04.mp4', 11),
  ( 5, 'goal05.mp4', 17),
  ( 6, 'goal06.mp4', 10),
  ( 7, 'goal07.mp4',  3),
  ( 8, 'goal08.mp4',  9),
  ( 9, 'goal09.mp4', 19),
  (10, 'goal10.mp4', 15)
on conflict (file) do nothing;

