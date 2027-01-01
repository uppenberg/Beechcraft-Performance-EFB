# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

Edit the "Label in our tracker" column to match whatever vocabulary you actually use.


## QA severity
P0 credible critical residual risk with absent or insufficient effective mitigations; P1 substantiated significant residual risk or serious compliance/integrity impact; P2 bounded or adequately mitigated defect or gap without established significant residual risk; P3 improvement. Apply DOT-QA-SPECIFICATION.md risk-based assessment; missing mitigation evidence requires provisional classification and needs-info where appropriate, not automatic downgrading or escalation to confirmed P0. Release-block status is separate. Severity is separate from triage status. Do not create labels or apply them during dry run; verify actual labels before future activation.
