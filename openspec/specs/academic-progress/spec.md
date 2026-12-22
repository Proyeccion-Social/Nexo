# academic-progress Specification

## Purpose

Let a student declare a study plan and the subjects already approved so the planner can show the credit progress toward that plan.

## Requirements

### Requirement: R026 - Credit progress
An authenticated student SHALL select a study plan, mark subjects of that plan as approved and obtain approved credits, the plan total computed as the sum of its subject credits, and the percentage.

#### Scenario: Progress after approving subjects
- **WHEN** a student whose plan totals 160 credits marks subjects totaling 40 credits as approved
- **THEN** the progress reports 40 approved credits, 160 total credits and 25 percent

#### Scenario: Subject outside the plan
- **WHEN** a student marks as approved a subject that does not belong to the selected plan
- **THEN** the response is 400 and the approved subjects are unchanged
