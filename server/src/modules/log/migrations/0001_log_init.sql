-- Daily log: blocks of time the user actually spent, plus their tags.

create table log_entries (
  id integer primary key autoincrement,
  text text not null,
  -- UTC epoch ms. end_at NULL means the block is still running.
  start_at integer not null,
  end_at integer,
  space text not null check (space in ('work', 'personal')),
  -- Set when something else created the entry, e.g. 'task:12' for auto-logging on completion.
  source text,
  search_text text not null default '',
  created_at integer not null,
  updated_at integer not null,
  check (end_at is null or end_at >= start_at)
);

create index log_start_idx on log_entries (start_at);
create index log_space_idx on log_entries (space, start_at);
create index log_source_idx on log_entries (source);

create table log_entry_tags (
  log_id integer not null references log_entries (id) on delete cascade,
  tag_id integer not null references tags (id) on delete cascade,
  primary key (log_id, tag_id)
);

create index log_entry_tags_tag_idx on log_entry_tags (tag_id);
