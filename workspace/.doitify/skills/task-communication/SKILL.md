---
name: task-communication
description: Ask targeted task questions and correlate human replies without promising unsupported automatic resume.
---

## Purpose
Maintain traceable, relevant collaboration at Task, subtask, Board or direct-chat
level and reliably return to the original location for replies.

## Trigger
Ambiguity, missing information, human decision or a newly received reply.

## Inputs
Board/Task/subtask or room refs, concise question, known alternatives, intended
respondent and the relevant `.doitify/follow-ups/` record.

## Steps
1. Check existing discussion/questions before asking again. If live
   `list_messages` supports incremental polling, retain its `nextCursor`
   scoped to this reader/Board/Task/subtask. A 409 expired anchor requires
   refresh/reconciliation. This append cursor does not report historical edits.
2. Choose the narrowest appropriate destination: subtask detail in its supported
   discussion, task work in Task Discussion, shared coordination in Board chat,
   or a targeted direct message when a specific person must answer. Discover
   actual tools/room IDs/recipient IDs; do not invent subtask chat or DM support.
   Relevant in-scope collaboration is normal mission work, not a per-message
   approval request. Explicit read-only mode permits only a local question.
3. If structured HIL creation is available, link it to that discussion message.
4. Immediately persist a concise record in `.doitify/follow-ups/` with the exact
   channel type, Board/Task/subtask/room/recipient IDs, sent message ID/time,
   expected respondent, question summary, cursor/checkpoint, next-check reason,
   state (waiting/answered/blocked) and continuation. Save pending/unknown send
   outcomes too; reconcile before sending again.
5. On session start, before resuming dependent work, and at sensible active-session
   checkpoints, revisit due/unresolved records at their original destination.
   Check replies there, not in an unrelated chat. Record last-checked time/cursor
   and a reasonable next check; no tight polling, mass nudges or endless retries.
6. On response, verify the respondent, thread/reply correlation and current task
   context; refresh permissions/dependencies. Mark answered only with evidence,
   then resume the saved next action. A reply is not sensitive-action approval.
7. If a verified scheduler is available, follow the follow-ups README to arrange
   a bounded check. Otherwise retain a manual-resume checkpoint and clearly state
   that a stopped client cannot watch replies. Never claim a fake scheduled job.

## Allowed tools
Discovered `list_messages`, `send_task_message`, `list_pending_human_questions`,
and actual Board/subtask/direct-chat tools where supported and accessible.
Targeted DMs only for a relevant mission need and verified recipient; no
unsolicited mass notifications or private data copied to broader channels.

## Output
Canonical message/reply references, a durable follow-up record and a verified
waiting or actionable next step.

## Failure and recovery
Missing HIL creation means structured HIL is unsupported, not that ordinary chat
follow-up is impossible. Without an incremental cursor, use supported bounded
thread/message reads around the recorded reference and retain the last verified
reply ID/time. If even those reads are unavailable, record the limitation and
request manual continuation; no fake HIL IDs or assumed unread messages.

## Safety
Do not answer your own question through `answer_human_question`, treat another
bot as a human approver, or repeat questions after an ambiguous send.
