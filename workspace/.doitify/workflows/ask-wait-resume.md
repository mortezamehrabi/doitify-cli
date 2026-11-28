# Ask, wait and resume

1. Refresh discussion and check whether the question is already answered.
2. Ask one targeted question with scope references and intended human respondent,
   choosing the actual supported Task/subtask/Board/direct channel.
   In read-only mode ask locally; do not mutate MCP state.
3. Routine in-scope collaboration needs no separate approval per message; explicit
   restrictions still apply. Use canonical HIL only when creation/binding is
   actually supported. Keep returned refs.
4. Record exact destination/message/recipient IDs, question summary, sent time,
   cursor, last/next check, waiting state and continuation in `.doitify/follow-ups/`.
   No credentials, full private messages or private reasoning.
5. Wait or perform independent authorized work; do not hold a fictitious lease.
6. At session start and due checkpoints, refresh identity, scope and the original
   destination, then retrieve correlated replies. Update the follow-up record.
7. Reconcile previous operations; act only on a valid correlated human answer.
8. Deliver using review-handoff, not automatic Complete.

Use a real supported scheduler only under the follow-ups scheduling rules; save
its job ID, scope, timezone, bounded cadence and cancellation conditions, and verify
it exists. Otherwise manual restart is required. Internal LangGraph HIL recovery
does not automatically resume an external CLI. Do not answer your own HIL record.
