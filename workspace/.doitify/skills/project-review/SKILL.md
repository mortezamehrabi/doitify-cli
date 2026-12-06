---
name: project-review
description: Optional human-directed review of project costs, coordination and workload.
---

Use only when the user requests a project review. No new onboarding fields are
required.

## Cost review

Read available actual usage records for the requested period. Separate known
cost, estimated cost and unavailable data. Compare against any user-defined
budget, including monitoring spend separately. Do not infer prices or claim
a budget is enforced by a Markdown note. Recommend model choices based on
verified client capabilities and the user's quality needs for manual selection.

Use actual provider usage exports or invoices when the user supplies them.
Keep a stable receipt reference per record; include unknown entries rather
than estimate a missing charge. Only declare coverage complete if the source
actually covers the requested period and account. Never fetch billing data
through an unrelated paid tool or request credentials.

For an auditable summary, the CLI supports `doitify review --input PATH`.
Prepare an explicitly requested snapshot using the documented JSON format.
Use discovered board analytics, daily or period reports and task/review
history for authorized project reads; do not infer first-review outcomes
from current completion status or sum overlapping reports.

## Coordination review

For a selected Board, summarize outstanding assignments, overlapping
deliverables, dependencies, waiting decisions and review capacity using
current authorized reads. Identify potential duplication without claiming
ownership. Offer a suggested division of responsibilities for human review.
Keep roles flexible: multiple responsibilities or no formal title are valid.
Do not change assignments or launch other agents as part of this review.

## Monitoring review

Summarize the current schedule, observed checks, useful changes detected,
failed checks and available usage records. Suggest less frequent checks
when activity is low, or a supported read-only event notification where
available. A recommendation does not modify an approved schedule.

## Capability review

Use the live MCP discovery skill for actual account and Board access.
Distinguish installed client integration files from verified client support.
Report unsupported features and data gaps rather than guessing.
