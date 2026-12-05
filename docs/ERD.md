# Entity relationship diagrams

[← Back to the README](../README.md)

ResolveIT stores its data in PostgreSQL: 22 tables. (A database in use also has `schema_migrations`, where the migration runner records which upgrade files it has applied. It links to nothing, so it is left out.) The diagrams below show them at four levels of detail, from a one-glance overview to every column. Each level is complete for what it shows; nothing is hidden between them.

| View | Shows | Best for |
|---|---|---|
| [1. Core](#1-core) | The 6 central tables and how they connect | A quick understanding of the system |
| [2. All tables](#2-all-tables) | All 22 tables and every foreign key, without columns | Seeing the whole structure |
| [3. By area](#3-by-area) | Every column, one area at a time | Reading the design in detail |
| [4. Full schema](#4-full-schema) | Every table, column and relationship in one diagram | Reference |

GitHub draws each diagram directly on this page. The source of truth is [`server/db/schema.sql`](../server/db/schema.sql).

## How to read the diagrams

| Symbol | Meaning |
|---|---|
| `\|\|` | Exactly one |
| `\|o` | Zero or one |
| `o{` | Zero or more |
| `}o` | Zero or more (other direction) |
| Solid line | Foreign key enforced by the database |
| Dashed line | Linked by matching values, without a foreign key |

**PK** marks a primary key, **FK** a foreign key and **UK** a unique column. In views 2 to 4, each line is labelled with the foreign key column that creates it.

For example, a ticket has exactly one creator (`users ||--o{ tickets : created_by`) but may not have an assignee yet (`users |o--o{ tickets : assigned_to`).

## 1. Core

The heart of the system. A user asks the AI for help; if the suggested steps don't fix the problem, the request becomes a ticket for a technician. Resolved tickets can become knowledge base articles, which the AI then suggests to the next person. When several people report the same problem at once, the tickets are grouped under an outage.

```mermaid
erDiagram
    users ||--o{ tickets : "raises"
    users |o--o{ tickets : "is assigned"
    categories |o--o{ tickets : "classifies"
    users ||--o{ help_sessions : "asks for AI help"
    help_sessions }o--o| tickets : "escalates to"
    kb_articles |o--o{ help_sessions : "is suggested in"
    tickets |o--o| kb_articles : "becomes"
    categories ||--o{ outages : "affected by"
    outages |o--o{ tickets : "groups"
```

## 2. All tables

Every table and every relationship, without columns. Most tables link to `users`, because the system records who created, changed or received each item.

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "user_id"
    users ||--o{ password_reset_tokens : "user_id"
    users ||--o{ account_events : "user_id"
    users |o--o{ account_events : "actor_id"
    categories ||--o{ outages : "category_id"
    users |o--o{ outages : "confirmed_by"
    users |o--o{ outages : "closed_by"
    outages ||--o{ outage_reports : "outage_id"
    users ||--o{ outage_reports : "user_id"
    users ||--o{ tickets : "created_by"
    users |o--o{ tickets : "assigned_to"
    categories |o--o{ tickets : "category_id"
    outages |o--o{ tickets : "outage_id"
    tickets ||--o{ ticket_comments : "ticket_id"
    users ||--o{ ticket_comments : "author_id"
    ticket_comments ||--o{ comment_edits : "comment_id"
    tickets ||--o{ ticket_events : "ticket_id"
    users |o--o{ ticket_events : "actor_id"
    tickets ||--o{ ticket_checklist_items : "ticket_id"
    users |o--o{ ticket_checklist_items : "changed_by"
    tickets ||--o| ticket_ratings : "ticket_id"
    users ||--o{ ticket_ratings : "rated_by"
    users |o--o{ ticket_ratings : "technician_id"
    users |o--o{ sla_targets : "updated_by"
    categories |o--o{ kb_articles : "category_id"
    tickets |o--o| kb_articles : "source_ticket_id"
    users |o--o{ kb_articles : "created_by"
    users |o--o{ kb_articles : "published_by"
    users ||--o{ help_sessions : "user_id"
    categories |o--o{ help_sessions : "category_id"
    categories |o--o{ help_sessions : "suggested_category_id"
    kb_articles |o--o{ help_sessions : "article_id"
    tickets |o--o{ help_sessions : "ticket_id"
    users ||--o{ attachments : "uploaded_by"
    tickets |o--o{ attachments : "ticket_id"
    ticket_comments |o--o{ attachments : "comment_id"
    help_sessions |o--o{ attachments : "help_session_id"
    users ||--o{ notifications : "user_id"
    tickets |o--o{ notifications : "ticket_id"
    outages |o--o{ notifications : "outage_id"
    users |o--o{ notifications : "actor_id"
    users |o--o{ team_goals : "updated_by"
    users |o--o{ app_settings : "updated_by"
    stored_files |o..o| attachments : "storage_key (by value)"
    sla_targets ||..o{ tickets : "priority (by value)"
    new_hire_steps |o..o{ ticket_checklist_items : "copied when a ticket opens"
```

## 3. By area

Every column of every table, grouped by feature. Tables from other areas appear with only their key, to show where the links go.

### Accounts and sign-in

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "user_id"
    users ||--o{ password_reset_tokens : "user_id"
    users ||--o{ account_events : "user_id"
    users |o--o{ account_events : "actor_id"
    users {
        int id PK
        text name
        text job_title "optional, max 80"
        text department "optional, max 80"
        text email UK
        text password_hash "bcrypt; null for Google-only"
        text google_id UK
        text role "user, technician, admin, owner"
        timestamptz disabled_at "null = active"
        timestamptz last_seen_at
        timestamptz last_active_at
        text availability "available, busy, away"
        timestamptz last_assigned_at "auto-assign rotation"
        timestamptz created_at
    }
    refresh_tokens {
        int id PK
        int user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz session_started_at
        timestamptz created_at
    }
    password_reset_tokens {
        int id PK
        int user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz used_at "single use"
        timestamptz created_at
    }
    account_events {
        int id PK
        int user_id FK "account changed"
        int actor_id FK "who changed it"
        text action "role_changed, disabled, enabled, renamed, password_changed, password_reset"
        text old_value
        text new_value
        timestamptz created_at
    }
```

### Tickets

```mermaid
erDiagram
    users ||--o{ tickets : "created_by"
    users |o--o{ tickets : "assigned_to"
    categories |o--o{ tickets : "category_id"
    outages |o--o{ tickets : "outage_id"
    tickets ||--o{ ticket_comments : "ticket_id"
    users ||--o{ ticket_comments : "author_id"
    ticket_comments ||--o{ comment_edits : "comment_id"
    tickets ||--o{ ticket_events : "ticket_id"
    users |o--o{ ticket_events : "actor_id"
    tickets ||--o{ ticket_checklist_items : "ticket_id"
    users |o--o{ ticket_checklist_items : "changed_by"
    tickets ||--o| ticket_ratings : "ticket_id"
    users ||--o{ ticket_ratings : "rated_by"
    users |o--o{ ticket_ratings : "technician_id"
    users |o--o{ sla_targets : "updated_by"
    sla_targets ||..o{ tickets : "priority (by value)"
    new_hire_steps |o..o{ ticket_checklist_items : "copied when a ticket opens"
    tickets {
        int id PK
        text kind "issue, new_hire"
        text title
        text description
        text status "open, in_progress, resolved"
        text priority "low, medium, high, urgent"
        int category_id FK
        jsonb steps_tried "steps tried before opening"
        int created_by FK
        int assigned_to FK
        timestamptz first_response_at
        timestamptz due_at
        timestamptz resolved_at
        int outage_id FK
        timestamptz created_at
        timestamptz updated_at
    }
    ticket_comments {
        int id PK
        int ticket_id FK
        int author_id FK
        text body
        boolean is_internal "staff-only note"
        timestamptz edited_at
        timestamptz created_at
    }
    comment_edits {
        int id PK
        int comment_id FK
        text old_body
        timestamptz edited_at
    }
    ticket_events {
        int id PK
        int ticket_id FK
        int actor_id FK "null = automatic"
        text action "created, changed"
        text field
        text old_value
        text new_value
        timestamptz created_at
    }
    ticket_checklist_items {
        int id PK
        int ticket_id FK "unique with position"
        int position
        text title
        text state "todo, done, not_needed"
        int changed_by FK
        timestamptz changed_at
    }
    new_hire_steps {
        int position PK
        text title
    }
    ticket_ratings {
        int ticket_id PK, FK "one rating per ticket"
        int rated_by FK
        int technician_id FK
        smallint stars "1 to 5"
        text comment
        timestamptz created_at
        timestamptz updated_at
    }
    sla_targets {
        text priority PK "low, medium, high, urgent"
        int first_response_minutes
        int resolve_minutes
        int updated_by FK
        timestamptz updated_at
    }
    categories {
        int id PK
        text name "unique, case-insensitive"
        boolean active "false = archived"
        timestamptz created_at
    }
    outages {
        int id PK
    }
    users {
        int id PK
    }
```

### AI help and knowledge base

```mermaid
erDiagram
    categories |o--o{ kb_articles : "category_id"
    tickets |o--o| kb_articles : "source_ticket_id"
    users |o--o{ kb_articles : "created_by"
    users |o--o{ kb_articles : "published_by"
    users ||--o{ help_sessions : "user_id"
    categories |o--o{ help_sessions : "category_id"
    categories |o--o{ help_sessions : "suggested_category_id"
    kb_articles |o--o{ help_sessions : "article_id"
    tickets |o--o{ help_sessions : "ticket_id"
    help_sessions {
        int id PK
        int user_id FK
        text kind "fix, question"
        text title
        text description
        int category_id FK "user's choice"
        jsonb steps "AI-suggested steps"
        text answer
        text escalate_reason
        int suggested_category_id FK "AI's suggestion"
        text suggested_priority
        jsonb blocked_steps "removed by safety check"
        int article_id FK
        text outcome "pending, fixed, still_broken, escalated, failed"
        int ticket_id FK "ticket it became"
        text model
        int input_tokens
        int output_tokens
        timestamptz created_at
        timestamptz finished_at
    }
    kb_articles {
        int id PK
        text title
        text problem
        jsonb steps
        jsonb also_called "synonyms for search"
        text if_still_broken
        int category_id FK
        text status "draft, published, archived"
        boolean flagged
        int source_ticket_id FK
        int created_by FK
        int published_by FK
        int helpful_count
        int not_helpful_count
        timestamptz created_at
        timestamptz updated_at
        timestamptz published_at
        tsvector search_text "generated, full-text search"
    }
    categories {
        int id PK
    }
    tickets {
        int id PK
    }
    users {
        int id PK
    }
```

### Attachments

```mermaid
erDiagram
    users ||--o{ attachments : "uploaded_by"
    tickets |o--o{ attachments : "ticket_id"
    ticket_comments |o--o{ attachments : "comment_id"
    help_sessions |o--o{ attachments : "help_session_id"
    stored_files |o..o| attachments : "storage_key (by value)"
    attachments {
        int id PK
        int uploaded_by FK
        int ticket_id FK
        int comment_id FK
        int help_session_id FK
        text original_name
        text content_type "png, jpeg, gif, webp, pdf, txt"
        int size_bytes
        text storage_key UK "matches stored_files"
        timestamptz created_at
        timestamptz attached_at "null = not yet claimed"
    }
    stored_files {
        text storage_key PK
        bytea data "file contents, max 5 MB"
        timestamptz created_at
    }
    help_sessions {
        int id PK
    }
    ticket_comments {
        int id PK
    }
    tickets {
        int id PK
    }
    users {
        int id PK
    }
```

### Outages and notifications

```mermaid
erDiagram
    categories ||--o{ outages : "category_id"
    users |o--o{ outages : "confirmed_by"
    users |o--o{ outages : "closed_by"
    outages ||--o{ outage_reports : "outage_id"
    users ||--o{ outage_reports : "user_id"
    users ||--o{ notifications : "user_id"
    tickets |o--o{ notifications : "ticket_id"
    outages |o--o{ notifications : "outage_id"
    users |o--o{ notifications : "actor_id"
    outages {
        int id PK
        int category_id FK
        text status "suspected, confirmed, fixed, dismissed"
        text message
        text fix_message
        timestamptz detected_at
        timestamptz confirmed_at
        int confirmed_by FK
        timestamptz closed_at
        int closed_by FK
    }
    outage_reports {
        int outage_id PK, FK
        int user_id PK, FK
        timestamptz created_at
    }
    notifications {
        int id PK
        int user_id FK "recipient"
        int ticket_id FK
        int outage_id FK
        text kind "assigned, reply, internal_note, resolved, reopened, overdue_reply, overdue_fix, outage_suspected, outage_fixed"
        int actor_id FK
        timestamptz read_at
        timestamptz created_at
    }
    categories {
        int id PK
    }
    tickets {
        int id PK
    }
    users {
        int id PK
    }
```

### Settings

```mermaid
erDiagram
    users |o--o{ team_goals : "updated_by"
    users |o--o{ app_settings : "updated_by"
    team_goals {
        text metric PK "self_solved_rate, average_rating, fixed_on_time_rate"
        numeric target
        int updated_by FK
        timestamptz updated_at
    }
    app_settings {
        boolean id PK "single row"
        boolean auto_assign
        int updated_by FK
        timestamptz updated_at
    }
    users {
        int id PK
    }
```

## 4. Full schema

Every table, column and relationship in a single diagram. It is large: on GitHub, use the zoom and pan controls in the diagram's corner, or the expand button to view it full screen. Views 2 and 3 cover the same content in smaller pieces.

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "user_id"
    users ||--o{ password_reset_tokens : "user_id"
    users ||--o{ account_events : "user_id"
    users |o--o{ account_events : "actor_id"
    categories ||--o{ outages : "category_id"
    users |o--o{ outages : "confirmed_by"
    users |o--o{ outages : "closed_by"
    outages ||--o{ outage_reports : "outage_id"
    users ||--o{ outage_reports : "user_id"
    users ||--o{ tickets : "created_by"
    users |o--o{ tickets : "assigned_to"
    categories |o--o{ tickets : "category_id"
    outages |o--o{ tickets : "outage_id"
    tickets ||--o{ ticket_comments : "ticket_id"
    users ||--o{ ticket_comments : "author_id"
    ticket_comments ||--o{ comment_edits : "comment_id"
    tickets ||--o{ ticket_events : "ticket_id"
    users |o--o{ ticket_events : "actor_id"
    tickets ||--o{ ticket_checklist_items : "ticket_id"
    users |o--o{ ticket_checklist_items : "changed_by"
    tickets ||--o| ticket_ratings : "ticket_id"
    users ||--o{ ticket_ratings : "rated_by"
    users |o--o{ ticket_ratings : "technician_id"
    users |o--o{ sla_targets : "updated_by"
    categories |o--o{ kb_articles : "category_id"
    tickets |o--o| kb_articles : "source_ticket_id"
    users |o--o{ kb_articles : "created_by"
    users |o--o{ kb_articles : "published_by"
    users ||--o{ help_sessions : "user_id"
    categories |o--o{ help_sessions : "category_id"
    categories |o--o{ help_sessions : "suggested_category_id"
    kb_articles |o--o{ help_sessions : "article_id"
    tickets |o--o{ help_sessions : "ticket_id"
    users ||--o{ attachments : "uploaded_by"
    tickets |o--o{ attachments : "ticket_id"
    ticket_comments |o--o{ attachments : "comment_id"
    help_sessions |o--o{ attachments : "help_session_id"
    users ||--o{ notifications : "user_id"
    tickets |o--o{ notifications : "ticket_id"
    outages |o--o{ notifications : "outage_id"
    users |o--o{ notifications : "actor_id"
    users |o--o{ team_goals : "updated_by"
    users |o--o{ app_settings : "updated_by"
    stored_files |o..o| attachments : "storage_key (by value)"
    sla_targets ||..o{ tickets : "priority (by value)"
    new_hire_steps |o..o{ ticket_checklist_items : "copied when a ticket opens"
    users {
        int id PK
        text name
        text job_title "optional, max 80"
        text department "optional, max 80"
        text email UK
        text password_hash "bcrypt; null for Google-only"
        text google_id UK
        text role "user, technician, admin, owner"
        timestamptz disabled_at "null = active"
        timestamptz last_seen_at
        timestamptz last_active_at
        text availability "available, busy, away"
        timestamptz last_assigned_at "auto-assign rotation"
        timestamptz created_at
    }
    refresh_tokens {
        int id PK
        int user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz session_started_at
        timestamptz created_at
    }
    password_reset_tokens {
        int id PK
        int user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz used_at "single use"
        timestamptz created_at
    }
    account_events {
        int id PK
        int user_id FK "account changed"
        int actor_id FK "who changed it"
        text action "role_changed, disabled, enabled, renamed, password_changed, password_reset"
        text old_value
        text new_value
        timestamptz created_at
    }
    categories {
        int id PK
        text name "unique, case-insensitive"
        boolean active "false = archived"
        timestamptz created_at
    }
    outages {
        int id PK
        int category_id FK
        text status "suspected, confirmed, fixed, dismissed"
        text message
        text fix_message
        timestamptz detected_at
        timestamptz confirmed_at
        int confirmed_by FK
        timestamptz closed_at
        int closed_by FK
    }
    outage_reports {
        int outage_id PK, FK
        int user_id PK, FK
        timestamptz created_at
    }
    tickets {
        int id PK
        text kind "issue, new_hire"
        text title
        text description
        text status "open, in_progress, resolved"
        text priority "low, medium, high, urgent"
        int category_id FK
        jsonb steps_tried "steps tried before opening"
        int created_by FK
        int assigned_to FK
        timestamptz first_response_at
        timestamptz due_at
        timestamptz resolved_at
        int outage_id FK
        timestamptz created_at
        timestamptz updated_at
    }
    ticket_comments {
        int id PK
        int ticket_id FK
        int author_id FK
        text body
        boolean is_internal "staff-only note"
        timestamptz edited_at
        timestamptz created_at
    }
    comment_edits {
        int id PK
        int comment_id FK
        text old_body
        timestamptz edited_at
    }
    ticket_events {
        int id PK
        int ticket_id FK
        int actor_id FK "null = automatic"
        text action "created, changed"
        text field
        text old_value
        text new_value
        timestamptz created_at
    }
    ticket_checklist_items {
        int id PK
        int ticket_id FK "unique with position"
        int position
        text title
        text state "todo, done, not_needed"
        int changed_by FK
        timestamptz changed_at
    }
    new_hire_steps {
        int position PK
        text title
    }
    ticket_ratings {
        int ticket_id PK, FK "one rating per ticket"
        int rated_by FK
        int technician_id FK
        smallint stars "1 to 5"
        text comment
        timestamptz created_at
        timestamptz updated_at
    }
    sla_targets {
        text priority PK "low, medium, high, urgent"
        int first_response_minutes
        int resolve_minutes
        int updated_by FK
        timestamptz updated_at
    }
    kb_articles {
        int id PK
        text title
        text problem
        jsonb steps
        jsonb also_called "synonyms for search"
        text if_still_broken
        int category_id FK
        text status "draft, published, archived"
        boolean flagged
        int source_ticket_id FK
        int created_by FK
        int published_by FK
        int helpful_count
        int not_helpful_count
        timestamptz created_at
        timestamptz updated_at
        timestamptz published_at
        tsvector search_text "generated, full-text search"
    }
    help_sessions {
        int id PK
        int user_id FK
        text kind "fix, question"
        text title
        text description
        int category_id FK "user's choice"
        jsonb steps "AI-suggested steps"
        text answer
        text escalate_reason
        int suggested_category_id FK "AI's suggestion"
        text suggested_priority
        jsonb blocked_steps "removed by safety check"
        int article_id FK
        text outcome "pending, fixed, still_broken, escalated, failed"
        int ticket_id FK "ticket it became"
        text model
        int input_tokens
        int output_tokens
        timestamptz created_at
        timestamptz finished_at
    }
    attachments {
        int id PK
        int uploaded_by FK
        int ticket_id FK
        int comment_id FK
        int help_session_id FK
        text original_name
        text content_type "png, jpeg, gif, webp, pdf, txt"
        int size_bytes
        text storage_key UK "matches stored_files"
        timestamptz created_at
        timestamptz attached_at "null = not yet claimed"
    }
    stored_files {
        text storage_key PK
        bytea data "file contents, max 5 MB"
        timestamptz created_at
    }
    notifications {
        int id PK
        int user_id FK "recipient"
        int ticket_id FK
        int outage_id FK
        text kind "assigned, reply, internal_note, resolved, reopened, overdue_reply, overdue_fix, outage_suspected, outage_fixed"
        int actor_id FK
        timestamptz read_at
        timestamptz created_at
    }
    team_goals {
        text metric PK "self_solved_rate, average_rating, fixed_on_time_rate"
        numeric target
        int updated_by FK
        timestamptz updated_at
    }
    app_settings {
        boolean id PK "single row"
        boolean auto_assign
        int updated_by FK
        timestamptz updated_at
    }
```

## Design notes

- **Soft deletion.** Users are disabled (`disabled_at`) and categories archived (`active = false`) rather than deleted, so old tickets keep their creator and category.
- **History tables.** `ticket_events` and `account_events` record every change and who made it (an empty `actor_id` means it was automatic or a server command). `comment_edits` keeps each comment's earlier text; only the author can edit, so it needs no actor column.
- **Delete rules.** Deleting a ticket deletes its comments, history, checklist, rating, attachments and notifications (`ON DELETE CASCADE`). Links that are only for reference, such as `kb_articles.source_ticket_id`, are cleared instead (`ON DELETE SET NULL`). `help_sessions.ticket_id` has no delete rule, so a ticket opened from Get help can't be deleted until its help session is.
- **Rules a diagram can't show.** Partial unique indexes allow at most one open (suspected or confirmed) outage per category, at most one knowledge base article drafted from each ticket, and one overdue warning per person, ticket and kind. A Get help session has a ticket exactly when its outcome is `still_broken` or `escalated`.
- **Rules in the database.** Allowed values (roles, statuses, priorities) and consistency rules are `CHECK` constraints. For example, a user must have a password or a Google account, and an escalated help session must have a reason.
- **Values without foreign keys.** `sla_targets` is keyed by priority, which `tickets.priority` matches by value. New-hire tickets copy `new_hire_steps` into their own checklist and keep no link to it, so later edits to the template don't change existing tickets (the dashed line shows where the rows come from). `stored_files` holds file contents when `FILE_STORAGE=database` (the live site) and is matched to `attachments.storage_key` by value.
