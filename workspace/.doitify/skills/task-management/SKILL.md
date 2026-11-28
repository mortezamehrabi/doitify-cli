---
name: task-management
description: Select authorized work using assignment, dependencies, priority and verified current state.
---

## Purpose
Choose the next valuable task without duplicating or conflicting with other work.

## Trigger
Beginning work, finishing a task or receiving a valid human response.

## Inputs
Approved Boards/role, current tasks, dependencies, deadlines and existing run refs.

## Steps
1. Fetch bounded tasks in approved Boards with `list_my_tasks` or equivalent.
2. Filter to the configured assignment/mission; check incomplete active work.
3. Read dependencies and pending human questions before selecting work.
4. Prefer valid resumable work, then priority/deadline and dependency readiness.
5. Explain the selection briefly; keep one active task in this release.
6. Re-read the selected task and relevant discussion before execution.
7. Use `.doitify/plans/` for execution plans. Immediate work needs no duplicate
   task. For genuinely deferred in-scope work, search existing tasks, then use
   the actual task-creation capability if needed; verify and retain the task ID
   in the plan. No separate approval per routine deferred-task capture; respect
   explicit restrictions. Do not invent an assignee, deadline or priority.
8. Check relevant due `.doitify/follow-ups/` records and pending reports before
   switching work. Local waiting/plan status does not replace live task state.

## Allowed tools
Discovered `list_my_tasks`, `list_tasks`, `get_task`, `list_task_dependencies`,
`list_subtasks`, `list_messages` and read-only HIL tools. Actual discovered
task-creation tools for in-scope deferred work; never guess a schema or endpoint.

## Output
Selected Task/Board reference, acceptance criteria, blocking reasons and next step.

## Failure and recovery
If tasks are blocked or ambiguous, ask a targeted question; do not change
priorities or assignments to manufacture available work.

## Safety
Local files do not claim a Task. Do not assert an exclusive lease without a
successful server claim. Do not enumerate unauthorized Boards.
