# Spec Delta

## ADDED Requirements

### Requirement: R073 - Catalog without invented data
The application SHALL NOT ship invented semesters, subjects, groups or sessions. Its reference data SHALL contain only campuses and study plans, and the course offer SHALL come only from loads.

#### Scenario: Fresh installation
- **WHEN** an operator applies the migrations and loads the reference data on an empty database
- **THEN** campuses and study plans exist, and there are no semesters, subjects or groups until an offer is loaded
