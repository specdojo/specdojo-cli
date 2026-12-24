---
specdojo:
  id: specdojo:tsd-index-sample
  type: architecture
  status: draft
  rulebook: specdojo:tsd-index-rulebook
  translated_from:
    locale: ja
    source_hash: 5f8073b62e36617e1ce829cbcf1e958390ba173f1ae560583e6575b14566439e
    date: "2026-12-23"
---

# Technology Stack Index (TSD Index) Sample

This document lists the technologies adopted in the production and development environments of the Kinuya Candy Shop sales management system (a single shop with one shop tablet), and their responsibilities. It covers the runtime technologies that run the management of sales, inventory, and sales on credit, and the technologies that support development, verification, documentation, and operation monitoring. Before setup or change work, the developer uses this document to check the prerequisite technologies and the authoritative sources of their versions, and then follows the links to the detailed TSDs and settings files.

## 1. Technology stack index

The following table shows the responsibility, authoritative source of the version, and scope of application of each adopted technology.

| Category               | Adopted technology      | Responsibility                                                                                                                             | Version and authoritative source                       | Scope of application                                                                                        | Details and notes                                                              |
| ---------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Language               | TypeScript              | Common implementation language for the shop screens, API, and sales calculation logic                                                      | 5.x / `package.json`                                   | All environments (required)                                                                                 | -                                                                              |
| Runtime                | Node.js                 | Running the Next.js server, and the build, tests, and static checks during development                                                     | 22.x / `.node-version`, `Dockerfile`                   | All environments (required)                                                                                 | Use the same major version in the production image and the development machine |
| Web framework          | Next.js                 | Providing the management screens for sales, inventory, and sales on credit for the shop tablet, and the API routes                         | 14.x / `package.json`                                  | All environments (required)                                                                                 | -                                                                              |
| Database               | PostgreSQL              | Persisting the sales history, inventory quantities, and outstanding credit balances of regular customers                                   | 16.x / `docker-compose.yml`, `fly.toml` of `kinuya-db` | Production and development (required)                                                                       | [[specdojo:tsd-sample\|Detailed database definition (TSD)]]                    |
| ORM                    | Prisma                  | Defining the database schema, managing migrations, and executing type-safe queries                                                         | 5.x / `package.json`                                   | Production and development (required)                                                                       | [[specdojo:tsd-sample\|Detailed database definition (TSD)]]                    |
| Containers             | Docker / Docker Compose | Creating the image for production deployment, and starting PostgreSQL on the development machine                                           | 26.x or later, Compose v2.x / `Dockerfile`             | Production image creation and development (required)                                                        | See “Roles and conditions of application of the references”                    |
| Hosting                | Fly.io                  | Running the shop screens and API (`kinuya-app`), the database (`kinuya-db`), and the daily backup (`kinuya-db-backup`) in the Tokyo region | - / `fly.toml`                                         | Production environment (required)                                                                           | See “Roles and conditions of application of the references”                    |
| Source code management | GitHub                  | Managing the repository, tracking the change history, and checking changes in pull requests                                                | - / SaaS (the version is not managed)                  | Development environment (required)                                                                          | -                                                                              |
| CI/CD                  | GitHub Actions          | Running ESLint and Vitest on a pull request, and deploying to Fly.io when main is updated                                                  | - / `.github/workflows/`                               | Development and operation (required)                                                                        | See “Roles and conditions of application of the references”                    |
| Tests                  | Vitest                  | Unit and integration tests of the logic for sales calculation, inventory allocation, and updates of outstanding credit balances            | 2.x / `package.json`                                   | Development environment and CI (required)                                                                   | -                                                                              |
| Static analysis        | ESLint                  | Checking the syntax and quality conventions of TypeScript code                                                                             | 9.x / `package.json`                                   | Development environment and CI (required)                                                                   | Do not merge a pull request that failed in CI                                  |
| Code formatting        | Prettier                | Automatically unifying the format of TypeScript and Markdown files                                                                         | 3.x / `package.json`                                   | Development environment (required)                                                                          | -                                                                              |
| Diagrams in documents  | Mermaid                 | Defining as text and rendering the business flow diagrams, status transition diagrams, and structure diagrams in the design documents      | 11.x / `package.json`                                  | Documentation (optional: when creating or updating a design document that contains diagrams)                | -                                                                              |
| Error monitoring       | Sentry                  | Detecting and recording exceptions that occur in the Next.js server and shop screens of the production environment                         | 8.x / `package.json`                                   | Production environment (optional: only when the notification destination is set in an environment variable) | -                                                                              |

- _UNDECIDED_: The OS and supported browser of the shop tablet. When they are decided, add a row with the category “Client execution environment”.

## 2. Notes and navigation links to details

### 2.1. Conditions common to the whole

- For a technology whose “Version and authoritative source” column is `package.json`, check the constraint on the major version in `package.json`, and the version actually used in `package-lock.json`.
- The versions in the index are shown down to the major version. Do not write patch versions in the index; check them in each authoritative source.
- Do not put candidates that have not been adopted (example: another database or hosting service) in the index; handle them in the `decision` ticket in the register.

### 2.2. Roles and conditions of application of the references

The following table shows, for each document to which details are left, what it defines and when to refer to it.

| Reference                                                                                                   | What it defines                                                                                       | When to refer to it                                                                   |
| ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [[specdojo:tsd-sample\|Detailed database definition (TSD)]]                                                 | The structure, connection settings, migrations, and backups of PostgreSQL and Prisma                  | Building the database, investigating connection problems, changing the schema         |
| `tsd-hosting.md` (_TODO_: Create it. Until then, `fly.toml` and `Dockerfile` are the authoritative sources) | The app structure, region, and deployment procedure of Fly.io, and the structure of the Docker images | Building or changing the production environment, when a deployment fails              |
| `tsd-ci.md` (_TODO_: Create it. Until then, `.github/workflows/` is the authoritative source)               | The workflow structure and secret management of GitHub Actions                                        | Changing the check items of CI, changing the automation of deployment                 |
| `package.json`, `package-lock.json`                                                                         | The version constraints and actual versions of the technologies installed with npm                    | Checking versions, and comparing with the index when a dependency is added or deleted |
