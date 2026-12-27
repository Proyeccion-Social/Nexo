# Spec Delta

## MODIFIED Requirements

### Requirement: R033 - Search order and curricular project
With a study plan, the search SHALL order subjects by their semester in the plan, then electives, then subjects without a registered semester, then subjects that are only in other plans of the career, and by name within each. A subject that is in no plan counts as a subject without a registered semester. The reference plan SHALL be the requested plan or, for a career, its only current plan. The response SHALL tell apart a subject without a registered semester from one that is only in other plans. Without a reference plan, because none was requested or the career has no current plan or several, it SHALL order them by name. Every group SHALL include the code, name and faculty of the curricular project that offers it. (HOR-02, RF-2.4, RF-2.6)

#### Scenario: Tell apart subjects with the same name
- **WHEN** a search returns several subjects with the same name
- **THEN** the response includes the internal code of each one and the curricular project that offers each group, so the interface can tell them apart (R036)

#### Scenario: Order within a plan
- **WHEN** a caller searches with a study plan whose subjects have registered semesters and types
- **THEN** subjects are ordered by semester and the electives come after them

#### Scenario: Plan without registered semesters
- **WHEN** the subjects of the plan have no registered semester
- **THEN** they are ordered by name and their semester is null

#### Scenario: Subject only in previous plans
- **WHEN** a caller searches a career whose only current plan is 335 and a subject is only in its plans 205 and 325
- **THEN** the subject is returned after the ones in plan 335, without a semester and marked as not in the current plan

#### Scenario: Career with several current plans
- **WHEN** a caller searches a career with three current plans
- **THEN** subjects are ordered by name and none has a semester

#### Scenario: Career without a current plan
- **WHEN** a caller searches a career that has no current plan
- **THEN** subjects are ordered by name and none has a semester
