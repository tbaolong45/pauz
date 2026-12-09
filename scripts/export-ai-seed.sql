-- Xuất câu hỏi AI (source = 'ai') từ database đang chạy thành supabase/seed_ai.sql, để dự án dựng mới có sẵn kho câu.
-- Chạy (local): docker exec -i supabase_db_Doom-Scroll-App psql -U postgres -Atq < scripts/export-ai-seed.sql > supabase/seed_ai.sql
-- Mỗi câu chỉ chèn khi chưa có câu cùng chủ đề và đề bài, nên chạy lại seed không nhân đôi.
select '-- Tự sinh bởi scripts/export-ai-seed.sql, đừng sửa tay. ' || count(*) || ' câu AI.' from public.questions where source = 'ai';
select 'begin;';
select format(
  'insert into public.questions (topic, level, prompt, options, answer, explain, sources, source, kind, answer_text, think_s) '
  'select %L, %s, %L, %L::jsonb, %s, %L, %L::jsonb, ''ai'', %L, %L, %s '
  'where not exists (select 1 from public.questions where topic = %L and prompt = %L);',
  topic, level, prompt, options, answer, explain, sources, kind, answer_text, think_s, topic, prompt)
from public.questions where source = 'ai' order by topic, level, id;
select 'commit;';
