# Changelog

## 0.3.0

The System keeps what an agent cannot vouch for itself: identity, evidence, permission, approval and receipts. What agents now bring for themselves has gone.

**Removed**

- `core/task` and `schemas/task.schema.json`. Agents carry their own tasks, sessions, progress and handoffs. If you need to know which piece of work an operation belongs to, keep that in your own application.
- `taskId`, as an option to `perform` and `commit` and as a field on events.
- `revalidate`. `commit` checks grants, revisions and the approval every time.
- `follow` and `unfollow` in `core/position`. Each participant has one position, their own.
- `adapters/webmcp`. The browser standard is still changing its shape.

**Added**

- `adapters/mcp` answers version 2026-07-28 of the Model Context Protocol, in which every request stands alone. Clients that begin with a handshake are still answered, from 2024-11-05 to 2025-11-25.

Records keep version 0.1.0. A store written by 0.2.0 opens as it is.
