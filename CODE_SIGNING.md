# Code signing policy · Política de firma de código

*English below · Español más abajo*

## English

GammaLibre's Windows releases are built and signed automatically from this repository's source code. Nothing is built or signed on a personal computer.

### How a release is made
1. All source code, build scripts and CI configuration live in this repository: <https://github.com/Vguetz/GammaLibre>.
2. A release is started manually from GitHub Actions (`.github/workflows/release.yml`). The workflow sets the version, tags the commit and builds the installer on a GitHub-hosted Windows runner.
3. Every signing request is approved manually by an approver before the installer is signed.
4. The signed installer and its update manifest are published on the GitHub Releases page. The app only installs updates whose signature matches the project's update key.

### Signing provider
Windows releases are signed with a code signing certificate from the [SignPath Foundation](https://signpath.org), using [SignPath.io](https://about.signpath.io). The application is in progress: until it is approved, installers are not yet signed.

### Team and roles
| Role | Members |
|---|---|
| Authors (committers) | [Vguetz](https://github.com/Vguetz) |
| Reviewers | [Vguetz](https://github.com/Vguetz) |
| Approvers | [Vguetz](https://github.com/Vguetz) |

Every change proposed by someone who is not a committer (for example a pull request) is reviewed by a team member before it is merged. All team members use multi-factor authentication on GitHub and on the signing service.

### What the installer does
- Installs GammaLibre for the current user and adds an uninstaller (Windows Settings → Apps).
- Shows the license and privacy notice during installation.
- System changes happen only when you choose them in the app, and the app explains them first: "Start with Windows" (a value in the current user's Run key) and "Full range" (a machine-wide gamma setting that asks for administrator permission).

### Privacy
See the [privacy policy](PRIVACY.md). GammaLibre has no telemetry. The two connections it makes on its own (update check and per-game suggestions) can be turned off in Settings.

---

## Español

Las versiones de GammaLibre para Windows se compilan y se firman automáticamente desde el código de este repositorio. No se compila ni se firma nada en una computadora personal.

### Cómo se publica una versión
1. Todo el código, los scripts de compilación y la configuración de CI están en este repositorio: <https://github.com/Vguetz/GammaLibre>.
2. Cada versión se inicia a mano desde GitHub Actions (`.github/workflows/release.yml`). El workflow pone el número de versión, etiqueta el commit y compila el instalador en una máquina Windows de GitHub.
3. Cada pedido de firma lo aprueba a mano un aprobador antes de firmar el instalador.
4. El instalador firmado y el archivo de actualización se publican en GitHub Releases. La app sólo instala actualizaciones cuya firma coincide con la clave de actualizaciones del proyecto.

### Quién firma
Las versiones para Windows se firman con un certificado de la [SignPath Foundation](https://signpath.org), usando [SignPath.io](https://about.signpath.io). La postulación está en trámite: hasta que la aprueben, los instaladores todavía no están firmados.

### Equipo y roles
| Rol | Integrantes |
|---|---|
| Autores (commiters) | [Vguetz](https://github.com/Vguetz) |
| Revisores | [Vguetz](https://github.com/Vguetz) |
| Aprobadores | [Vguetz](https://github.com/Vguetz) |

Todo cambio propuesto por alguien que no es commiter (por ejemplo un pull request) lo revisa un integrante del equipo antes de aceptarlo. Todos los integrantes usan verificación en dos pasos en GitHub y en el servicio de firma.

### Qué hace el instalador
- Instala GammaLibre para el usuario actual y agrega un desinstalador (Configuración de Windows → Aplicaciones).
- Muestra la licencia y el aviso de privacidad durante la instalación.
- Los cambios en el sistema sólo pasan cuando los elegís en la app, que los explica antes: "Iniciar con Windows" (un valor en la clave Run del usuario) y "Rango completo" (un ajuste de gamma de todo el equipo que pide permiso de administrador).

### Privacidad
Ver la [política de privacidad](PRIVACY.md). GammaLibre no tiene telemetría. Las dos conexiones que hace por su cuenta (buscar actualizaciones y sugerencias por juego) se pueden apagar en Ajustes.
