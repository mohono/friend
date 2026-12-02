-- Tasks module: projects, tasks, their tags and checklists.

create table projects (
  id integer primary key autoincrement,
  name text not null,
  space text not null check (space in ('work', 'personal')),
  color text,
  created_at integer not null,
  updated_at integer not null,
  unique (space, name)
);

create table tasks (
  id integer primary key autoincrement,
  title text not null,
  description text not null default '',
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  space text not null check (space in ('work', 'personal')),
  project_id integer references projects (id) on delete set null,
  priority integer not null default 0 check (priority between 0 and 3),
  -- UTC epoch ms of the deadline; NULL means the task has no due date.
  due_at integer,
  -- 0 when only a day was chosen, so the UI hides the time part.
  has_due_time integer not null default 0,
  estimated_minutes integer,
  recurrence text check (recurrence in ('daily', 'weekly', 'monthly', 'custom')),
  recurrence_interval integer,
  recurrence_unit text check (recurrence_unit in ('day', 'week', 'month')),
  recurrence_weekdays text,
  -- Set on the copies a recurring task generates, so history stays traceable.
  parent_id integer references tasks (id) on delete set null,
  completed_at integer,
  position integer not null default 0,
  -- Search mirrors written by the repository, already folded for Persian variants.
  search_title text not null default '',
  search_body text not null default '',
  created_at integer not null,
  updated_at integer not null
);

create index tasks_status_idx on tasks (status, due_at);
create index tasks_due_idx on tasks (due_at);
create index tasks_space_idx on tasks (space, status);
create index tasks_project_idx on tasks (project_id);
create index tasks_parent_idx on tasks (parent_id);
create index tasks_updated_idx on tasks (updated_at desc);

create table task_tags (
  task_id integer not null references tasks (id) on delete cascade,
  tag_id integer not null references tags (id) on delete cascade,
  primary key (task_id, tag_id)
);

create index task_tags_tag_idx on task_tags (tag_id);

create table subtasks (
  id integer primary key autoincrement,
  task_id integer not null references tasks (id) on delete cascade,
  title text not null,
  done integer not null default 0,
  done_at integer,
  position integer not null default 0,
  created_at integer not null
);

create index subtasks_task_idx on subtasks (task_id, position);
