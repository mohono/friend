-- Full-text search over tasks, kept in sync by triggers. The indexed columns are the
-- repository-written mirrors, so Persian letter variants and diacritics are already folded.

create virtual table tasks_fts using fts5 (
  search_title,
  search_body,
  content = 'tasks',
  content_rowid = 'id',
  tokenize = 'unicode61 remove_diacritics 2'
);

create trigger tasks_fts_after_insert after insert on tasks begin
  insert into tasks_fts (rowid, search_title, search_body)
  values (new.id, new.search_title, new.search_body);
end;

create trigger tasks_fts_after_delete after delete on tasks begin
  insert into tasks_fts (tasks_fts, rowid, search_title, search_body)
  values ('delete', old.id, old.search_title, old.search_body);
end;

create trigger tasks_fts_after_update after update of search_title, search_body on tasks begin
  insert into tasks_fts (tasks_fts, rowid, search_title, search_body)
  values ('delete', old.id, old.search_title, old.search_body);
  insert into tasks_fts (rowid, search_title, search_body)
  values (new.id, new.search_title, new.search_body);
end;
