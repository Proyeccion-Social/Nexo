# design-system Specification

## Purpose
Dar a Nexo una identidad visual propia y coherente, con modos claro y oscuro y componentes base que todas las vistas reutilizan.

## Requirements

### Requirement: R056 - Sistema de diseño propio
La interfaz SHALL usar una identidad propia de Nexo en color, tipografía, iconos, logotipo y componentes, en modo claro y oscuro, y SHALL conservar de Atlas únicamente la paleta. SHALL NOT mostrar la firma de Proyección Social en la cabecera, tipografías de Atlas, píldoras flotantes, ni el escudo o el nombre registrado de la universidad. Fuentes: INI-01, RF-2.4, RF-2.7 y RNF-10.

#### Scenario: Primera visita
- **WHEN** una persona abre Nexo por primera vez con el sistema en modo oscuro
- **THEN** la interfaz aparece en modo oscuro

#### Scenario: Modo elegido
- **WHEN** la persona cambia de modo y vuelve a abrir Nexo en el mismo navegador
- **THEN** la interfaz conserva el modo elegido, sin mostrar antes el otro

#### Scenario: Tipo de asignatura
- **WHEN** se muestra una electiva intrínseca o extrínseca
- **THEN** su tipo se distingue con icono y texto, y no solo con color

#### Scenario: Componentes base
- **WHEN** se revisan el botón, el chip, el combobox, el popover, la hoja, el diálogo y el toast en modo claro y oscuro
- **THEN** cada uno muestra sus estados normal, enfocado y deshabilitado cuando apliquen, con los mismos tokens que las vistas

#### Scenario: Elementos prohibidos
- **WHEN** se revisa cualquier vista
- **THEN** no aparecen la firma en la cabecera, el escudo, el nombre registrado de la universidad ni tipografías de Atlas

#### Scenario: Movimiento reducido
- **WHEN** el sistema pide reducir el movimiento
- **THEN** los componentes cambian de estado sin desplazamientos animados
