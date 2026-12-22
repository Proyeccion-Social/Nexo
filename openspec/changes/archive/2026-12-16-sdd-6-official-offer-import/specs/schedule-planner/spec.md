# Spec Delta

## ADDED Requirements

### Requirement: R072 - Subjects without registered credits
A subject whose credits are not registered (0) SHALL add 0 credits to a schedule and therefore SHALL NOT count toward the 21-credit limit. The interface SHALL show it as credits not registered and warn in the credit counter how many subjects of the schedule are in that situation.

#### Scenario: Add a subject without credits
- **WHEN** a student adds a group of a subject with 0 credits to a schedule with 21 credits
- **THEN** the group is added, the schedule keeps 21 credits and the counter warns that one subject has no registered credits

#### Scenario: Credits registered later
- **WHEN** an administrator registers 3 credits for that subject
- **THEN** the schedule total includes those 3 credits from then on
