# Spec Delta

## ADDED Requirements

### Requirement: R087 - La cuenta en la interfaz
La interfaz SHALL mantener la sesión, permitir cerrarla, confirmar el enlace de verificación, reenviarlo y recuperar la contraseña, sin guardar tokens en un almacenamiento que lean los scripts, con los mismos requisitos de accesibilidad, ancho y navegadores del resto de la aplicación. (INI-03, INI-06, RF-1.1, RF-1.4)

#### Scenario: Ingreso rechazado
- **WHEN** el ingreso falla
- **THEN** la interfaz muestra el mensaje y ofrece reenviar el enlace y recuperar la contraseña

#### Scenario: Confirmar una cuenta nueva
- **WHEN** se abre el enlace de verificación de una cuenta nueva
- **THEN** la interfaz pide la contraseña y, al acertar, entra directamente

#### Scenario: Aviso de cuenta sin verificar
- **WHEN** ingresa una cuenta anterior sin verificar
- **THEN** ve un aviso con la opción de reenviar el enlace

#### Scenario: Confirmar el correo escrito
- **WHEN** alguien va a enviar el registro
- **THEN** la interfaz muestra el correo escrito y pide confirmarlo; si no se confirma, no se envía nada y puede corregirlo

#### Scenario: Después de registrarse
- **WHEN** alguien envía el registro
- **THEN** la interfaz le pide revisar su correo, sin decir si la cuenta ya existía

#### Scenario: Olvidé mi contraseña
- **WHEN** una persona elige recuperar la contraseña desde el ingreso
- **THEN** escribe su correo, recibe la confirmación genérica y, desde el enlace, define la contraseña nueva

#### Scenario: Sesión cerrada en otro lado
- **WHEN** la sesión deja de valer mientras la página está abierta
- **THEN** la interfaz lo dice y pide ingresar de nuevo
