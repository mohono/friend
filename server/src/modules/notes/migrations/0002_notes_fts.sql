-- FTS5 over the normalised mirrors, so Persian letter variants and harakat do not hide matches.

create virtual table notes_fts using fts5 (
  search_title,
  search_body,
  content = 'notes',
  content_rowid = 'id',
  tokenize = 'unicode61 remove_diacritics 2'
);

create trigger notes_fts_after_insert after insert on notes begin
  insert into notes_fts (rowid, search_title, search_body)
  values (new.id, new.search_title, new.search_body);
end;

create trigger notes_fts_after_delete after delete on notes begin
  insert into notes_fts (notes_fts, rowid, search_title, search_body)
  values ('delete', old.id, old.search_title, old.search_body);
end;

create trigger notes_fts_after_update after update of search_title, search_body on notes begin
  insert into notes_fts (notes_fts, rowid, search_title, search_body)
  values ('delete', old.id, old.search_title, old.search_body);
  insert into notes_fts (rowid, search_title, search_body)
  values (new.id, new.search_title, new.search_body);
end;
