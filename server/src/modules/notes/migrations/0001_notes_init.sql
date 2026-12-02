-- Notes: rich-text bodies, one folder each, any number of tags.

create table note_folders (
  id integer primary key autoincrement,
  name text not null,
  -- 0 is the root. It is a sentinel, not a row, so the parent reference is checked in the
  -- service (which also blocks cycles) rather than by a foreign key that 0 could never satisfy.
  parent_id integer not null default 0,
  created_at integer not null,
  updated_at integer not null,
  unique (parent_id, name)
);

create table notes (
  id integer primary key autoincrement,
  title text not null default '',
  -- 1 while the title is only a stand-in for the first line, so it keeps following edits.
  title_auto integer not null default 0,
  body text not null default '',
  format text not null default 'html' check (format in ('html')),
  space text not null check (space in ('work', 'personal')),
  folder_id integer references note_folders (id) on delete set null,
  pinned integer not null default 0,
  -- Plain-text digest of the body, stored so lists never ship the whole document.
  preview text not null default '',
  search_title text not null default '',
  search_body text not null default '',
  created_at integer not null,
  updated_at integer not null
);

create index notes_folder_idx on notes (folder_id, updated_at desc);
create index notes_space_idx on notes (space, updated_at desc);
create index notes_pinned_idx on notes (pinned desc, updated_at desc);

create table note_tags (
  note_id integer not null references notes (id) on delete cascade,
  tag_id integer not null references tags (id) on delete cascade,
  primary key (note_id, tag_id)
);

create index note_tags_tag_idx on note_tags (tag_id);
