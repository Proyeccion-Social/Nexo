# Spec Delta

## MODIFIED Requirements

### Requirement: R143 - Demo local
El proyecto SHALL dejar funcionando con un solo comando una demo con datos ficticios, una cuenta de estudiante y una de administrador, con horarios y reportes ya creados. Los planes de estudio de Ingeniería de Sistemas SHALL ser los reales del repositorio, con el 335 como vigente; la oferta, los docentes y los salones SHALL ser ficticios. SHALL usar una base propia, aunque haya otra configurada, SHALL atender solo al mismo equipo y MUST NOT enviar correos ni datos fuera de él.

#### Scenario: Primera vez
- **WHEN** alguien con Node y pnpm sigue la guía en un equipo sin PostgreSQL ni Docker
- **THEN** abre la interfaz, ingresa con las cuentas que indica la guía y encuentra oferta, un horario armado y reportes en varios estados

#### Scenario: Hay otra base configurada
- **WHEN** existe un `.env` o una variable `DATABASE_URL` que apunta a otra base
- **THEN** la demo no se conecta a ella

#### Scenario: Volver a empezar
- **WHEN** se cierra y se inicia otra vez
- **THEN** los datos vuelven al estado inicial

#### Scenario: Crear una cuenta en la demo
- **WHEN** alguien se registra
- **THEN** el enlace de confirmación aparece en la terminal y se puede usar

#### Scenario: No puede arrancar
- **WHEN** un puerto que necesita está ocupado
- **THEN** el comando lo explica y termina, sin cerrar programas ajenos

#### Scenario: Planes reales en la demo
- **WHEN** elige Ingeniería de Sistemas en la demo
- **THEN** cada semestre tiene las materias, los créditos y los tipos del plan 335 del repositorio, y ninguna de otro plan

#### Scenario: Materia de un plan anterior en la demo
- **WHEN** busca en la demo una materia que solo está en los planes 205 o 325
- **THEN** la encuentra fuera de los semestres
