---
specdojo:
  id: specdojo:tsd-sample
  type: architecture
  status: draft
  rulebook: specdojo:tsd-rulebook
  part_of:
    - specdojo:tsd-index-sample
  based_on:
    - specdojo:prj-overview-sample
    - specdojo:opd-index-sample
  translated_from:
    locale: ja
    source_hash: ee664d2955124c0f8ecfc1d177d32a7871d0b0aeb0457aaa2f68d4e701ac4b83
    date: "2026-12-24"
---

# Detailed Technology Stack Definition (TSD) Sample: Database (PostgreSQL / Prisma)

This document defines the structure, the adopted settings, and the procedures from installation to recovery for the database platform (PostgreSQL 16.x) and the ORM (Prisma 5.x) of the Kinuya Candy Shop sales management system. Read it before building the database, investigating a connection problem, changing the schema, or restoring from a backup. With this document, the person doing the work judges whether the same structure can be reproduced in the target environment, and whether the adopted settings have been applied and the database is working normally.

## 1. Overview and position in the documentation

### 1.1. Purpose

Keep the sales records, inventory quantities, and outstanding credit balances of regular customers in a state in which they can be read and written from the shop tablet and are not lost even on a restart or redeployment. The [[specdojo:prj-overview-sample|Project Overview]] is authoritative for why these records need to be managed in one place and for the expected benefits, and this document does not repeat them.

The state to reach by the time you finish reading is that the database is running on the development machine and in the production environment, the effective values of the adopted settings can be checked, the Prisma migrations have been applied, and the database can be restored from a daily dump.

### 1.2. Scope and responsibility boundaries

The following table shows the range that this document covers, and the documents in which the work it does not cover is done.

| Category     | Range                                       | Main content and where it is delegated                                                                                                                                                                           |
| ------------ | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In scope     | Database platform and connection settings   | The structure of PostgreSQL 16.x, the connection settings of Prisma 5.x, the connection pool, and the persistent volume                                                                                          |
| In scope     | Consistency and changes of the environments | Unifying the setting values of the development machine and the production environment, applying migrations, and resolving their failures                                                                         |
| In scope     | Technical operations of backups             | The commands and impact of taking backups with `pg_dump`, checking the results, and restoring with `pg_restore`                                                                                                  |
| Out of scope | Backup policy                               | For the frequency, recovery time objective (RTO), recovery point objective (RPO), and retention period, see “Backup and restore policy (RTO/RPO)” in [[specdojo:opd-index-sample\|Operations Policy and Design]] |
| Out of scope | Fly.io apps and volumes                     | For creating and assigning the 3 apps and the volumes, see `tsd-hosting.md` (while it has not been created, the `fly.toml` of each app)                                                                          |
| Out of scope | Detailed design of the application          | The business logic of individual functions, detailed API specifications, and the full text of SQL                                                                                                                |
| Out of scope | Shop terminal and shop network              | The OS settings of the shop tablet, and the wiring and management of the Wi-Fi devices                                                                                                                           |

### 1.3. Relationship to other documents

- [[specdojo:tsd-index-sample|Technology Stack Index (TSD Index)]]: The authoritative source for the adopted technologies and versions. This document gives the details of the PostgreSQL and Prisma rows.
- [[specdojo:opd-index-sample|Operations Policy and Design]]: The authoritative source for the frequency, retention period, and handling of failures of backups. This document describes only the time at which backups are taken, which reflects the policy, and how to check them.
- `tsd-hosting.md`: _TODO_: Not created. This document presupposes that the app can connect to `kinuya-db` over the private network of Fly.io (6PN), and the structure of the 3 apps `kinuya-app`, `kinuya-db`, and `kinuya-db-backup`. Until it is created, the `fly.toml` of each app is the authoritative source; compare with `fly.toml` before changing “Overall structure and connection paths” in this document.
- `tsd-ci.md`: _TODO_: Not created. “Operating schema changes and migrations” in this document presupposes that `npx prisma migrate deploy` is executed before the production deployment, and that the app switchover stops if it fails. Until it is created, the workflow definitions in `.github/workflows/` are the authoritative source.

## 2. Target environment and prerequisites

### 2.1. Execution environments and demarcation of responsibilities

The following table shows the names of the places of execution used in this document and the processes that run there. The procedures below use these names to show the place of execution.

| Name                 | Role                                      | Execution host / platform                   | Main processes                                                       |
| -------------------- | ----------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------- |
| Development machine  | Local development and verification        | Development PC with macOS / Linux           | `postgres` service of Docker Compose (PostgreSQL 16.x), Node.js 22.x |
| App environment      | Providing the shop screens and API        | Fly.io app `kinuya-app` (Tokyo `nrt`)       | Next.js server, Prisma Client 5.x                                    |
| Database environment | Persisting records and processing queries | Fly.io app `kinuya-db` (Tokyo `nrt`)        | PostgreSQL 16.x of Fly Postgres, 10GB persistent volume              |
| Backup environment   | Taking and saving daily dumps             | Fly.io app `kinuya-db-backup` (Tokyo `nrt`) | cron (`supercronic`), `pg_dump`, volume `/backups`                   |
| Operations machine   | Operating and checking production         | The same PC as the development machine      | `flyctl` (`fly` command), `psql`                                     |

### 2.2. Prerequisites and necessary resources

- **Runtime**: Node.js 22.x (development machine and app environment). The authoritative source for the version is `.node-version`.
- **Containers**: Docker 26.x or later, Docker Compose v2.x (development machine).
- **Permissions**: `flyctl` on the operations machine is logged in to the Fly.io organization that has the 3 apps.
- **CPU / memory**:
  - Development machine: Assign 512MB RAM and 1 vCPU to the `postgres` service.
  - Database environment: 1GB RAM and 1 shared CPU. Set `shared_buffers` to 256MB, and use the rest for the working memory of each connection and the cache of the OS.
- **Storage**: 10GB volume in the database environment. _ASSUMPTION_: With 200 transactions per day and about 1.5KB per transaction including line items and indexes, the annual increase was estimated at about 110MB. Because there is no measurement of the number of transactions, measure the size with `SELECT pg_size_pretty(pg_database_size(current_database()));` one month after operation starts, and replace the estimate.
- **Network**: Port 5432 listens only within the 6PN, and no public IP is assigned.

## 3. Overall structure and connection paths

The following shows the connection paths from the shop tablet to the database and to where backups are saved.

```mermaid
graph LR
  subgraph Client["Shop terminal"]
    Tablet["Shop tablet<br/>browser"]
  end

  subgraph App["App environment kinuya-app"]
    Next["Next.js Server / API<br/>(Node.js 22.x)"]
    PrismaClient["Prisma Client 5.x<br/>(connection pool)"]
  end

  subgraph DB["Database environment kinuya-db"]
    PG["PostgreSQL 16.x<br/>(5432)"]
    Volume[("10GB volume")]
  end

  subgraph Backup["Backup environment kinuya-db-backup"]
    Cron["supercronic + pg_dump"]
    BackupVolume[("/backups")]
  end

  Tablet -->|"HTTPS / 443"| Next
  Next --> PrismaClient
  PrismaClient -->|"6PN / 5432"| PG
  Cron -->|"6PN / 5432"| PG
  PG --- Volume
  Cron --- BackupVolume
```

- The app environment and the backup environment connect to the database environment with the 6PN internal host name `kinuya-db.internal`.
- A connection from the operations machine is forwarded to local port 15432 with `fly proxy 15432:5432 --app kinuya-db`. Because the `postgres` service of the development machine listens on port 5432, a different number is used to prevent connecting to the wrong destination.

## 4. Adopted technologies and setting values

### 4.1. List of adopted settings

The following table shows the adopted settings of PostgreSQL and Prisma, and how to apply and check them.

| Target and use         | Setting item                 | Adopted value and version | Scope of application                    | Reason and constraints                                                                                                                                                  | How to apply and check                                                       |
| ---------------------- | ---------------------------- | ------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Database engine        | Major version                | PostgreSQL 16.x           | All environments                        | The version already adopted in the [[specdojo:tsd-index-sample\|Technology Stack Index]]. Community support ends in November 2028                                       | `SELECT version();` starts with `PostgreSQL 16.`                             |
| ORM                    | Version                      | Prisma 5.x                | Development machine and app environment | Queries can be built from the types of TypeScript 5.x, and PostgreSQL 16 is among the supported databases                                                               | The `prisma` row of `npx prisma -v` starts with `5.`                         |
| Character encoding     | `server_encoding`            | `UTF8`                    | All environments                        | Japanese is used for product names and the names regular customers go by. It cannot be changed after the database is created                                            | Applied only when the database is created. `SHOW server_encoding;` is `UTF8` |
| Time zone              | `timezone`                   | `Asia/Tokyo`              | Databases of all environments           | To match the date boundary of the daily closing and sales aggregation to the business day                                                                               | Effective from new connections. `SHOW timezone;` is `Asia/Tokyo`             |
| Limit on connections   | `max_connections`            | `50`                      | Database environment                    | The upper limit at which the memory of each connection does not run out with 1GB RAM. It accommodates the app's 10 connections and the connections for work and backups | A restart is needed. `SHOW max_connections;` is `50`                         |
| Connection pool        | `connection_limit`           | `10`                      | App environment                         | Simultaneous operations on one shop terminal do not use up 10. The difference from the limit of the database is left for work                                           | Applied by redeploying the app. Check the query string of `DATABASE_URL`     |
| Shared buffers         | `shared_buffers`             | `256MB`                   | Database environment                    | 25% of the 1GB RAM. The starting value shown in the official PostgreSQL documentation                                                                                   | A restart is needed. `SHOW shared_buffers;` is `256MB`                       |
| Recording slow queries | `log_min_duration_statement` | `1000` (milliseconds)     | Database environment                    | To record queries that take 1 second or longer, and trace the cause of waits on the shop screens                                                                        | Applied by a reload. `SHOW log_min_duration_statement;` is `1s`              |

The setting values are applied in the following places.

- Save `max_connections`, `shared_buffers`, and `log_min_duration_statement` of the database environment by executing `fly postgres config update --app kinuya-db --max-connections 50 --shared-buffers 256MB --log-min-duration-statement 1000` on the operations machine. If you are asked to restart, do so outside business hours (18:00 or later). Check the saved values with `fly postgres config show --app kinuya-db`, and the effective values with the `SHOW` commands in the table.
- In the database environment, save `timezone` per database with `ALTER DATABASE <PROD_DB> SET timezone = 'Asia/Tokyo';`. On the development machine, add `command: ["postgres", "-c", "timezone=Asia/Tokyo"]` to the `postgres` service in `docker-compose.yml`, and keep the existing `environment` and `volumes`.
- Place `connection_limit` only in the query string of `DATABASE_URL`, and do not write it in `schema.prisma`.

### 4.2. Conditions for revisiting adopted values, and unresolved matters

- **Adopted values**: PostgreSQL 16.x, Prisma 5.x, `UTF8`, and `Asia/Tokyo`. The versions have been decided in the technology stack index, and the character encoding and time zone are determined by the premises of the business.
- **Adopted values with conditions for revisiting**: `max_connections=50`, `connection_limit=10`, and `shared_buffers=256MB`. These values were adopted on the premise of the current resources (1GB RAM and one shop terminal); revisit them if the resources or the number of terminals change.
- **Unresolved matters**: The criteria for increasing memory in the busy season are handled in `ISSUE-03`. Until they are decided, operate with 1GB.

## 5. Connection settings and handling of secrets

- The format of the connection string is as follows. Do not replace `<...>` with actual values; inject them from the storage location of each environment.
  - Development machine: `postgresql://<DEV_USER>:<DEV_PASSWORD>@localhost:5432/<DEV_DB>?schema=public`
  - App environment: `postgresql://<PROD_USER>:<PROD_PASSWORD>@kinuya-db.internal:5432/<PROD_DB>?connection_limit=10`
- Secrets are stored in the following places.
  - Development machine: Write them in `.env`, and exclude it with `.gitignore`. Share only the names of the items in `.env.example`.
  - App environment and backup environment: Save them with `fly secrets set DATABASE_URL=<CONNECTION_STRING> --app <APP>`, and inject them as environment variables. Check only the names and update times with `fly secrets list`, and do not display the values.
- Because the 6PN is encrypted with WireGuard, do not add `sslmode=require` to the connection from the app environment to the database environment. From the operations machine as well, go through `fly proxy`, and do not connect over a public path.

## 6. Installation and change procedures

### 6.1. Initial setup procedure of the development machine

Execute the following in bash on the development machine, with the root of the repository as the working directory.

1. **Start the database container**:

   ```bash
   docker compose up -d postgres
   ```

2. **Prepare the environment variable file**: Create it from the template only when there is no `.env`. If it already exists, do not overwrite it; check only the `DATABASE_URL` line.

   ```bash
   test -f .env || cp .env.example .env
   ```

3. **Apply the migrations**: Apply the content of `prisma/migrations` to the tables. On a new database, all migrations are applied.

   ```bash
   npx prisma migrate dev
   ```

4. **Load the initial data**: Load the product master of the candies and the shop settings. Executing this again on a database that already has the data causes duplicates, so execute it only on a new database.

   ```bash
   npx prisma db seed
   ```

### 6.2. Initial setup procedure of the production environment

The start condition is that the apps and volumes of `kinuya-db` and `kinuya-db-backup` have been created. From the operations machine, make the settings in the following order.

1. **Apply the setting values of the database**: Follow the bullet list after the table in “List of adopted settings”, and execute `fly postgres config update` and `ALTER DATABASE`.
2. **Create the role for backups**: Create a read-only role with `psql` through `fly proxy`. Do not change the permissions of the existing database.

   ```sql
   CREATE ROLE <BACKUP_USER> LOGIN PASSWORD '<BACKUP_PASSWORD>';
   GRANT pg_read_all_data TO <BACKUP_USER>;
   ```

3. **Save the connection strings**: Save `DATABASE_URL` in `kinuya-app` and `kinuya-db-backup` with the method in “Connection settings and handling of secrets”. The connection string of `kinuya-db-backup` uses `<BACKUP_USER>`.
4. **Deploy the backup environment**: Deploy the image that includes `backup.sh` and `crontab` with `fly deploy --app kinuya-db-backup`. Follow “Taking backups” for the structure of taking backups.
5. **Apply the migrations**: Following “Operating schema changes and migrations”, CI executes `npx prisma migrate deploy` for the first time.

### 6.3. Operating schema changes and migrations

- When you change the schema, execute `npx prisma migrate dev --name <change-summary>` on the development machine, and include the generated `prisma/migrations/<timestamp>_<change-summary>/` in the commit.
- Split the deletion of a column or a type change during production operation into 2 deployments: one that adds the new column and migrates the app, and one that deletes the old column. Even if the app is switched back after the first deployment, the old column remains, so you can switch back.
- For production, CI executes `npx prisma migrate deploy`, and switches the app after it succeeds. If it fails, resolve it with the row for a migration failure in “Troubleshooting guide”.

## 7. Operation check and isolating causes

### 7.1. List of operation checks

The following table shows, for each item to check in order from startup to taking backups, how to judge pass or fail and where to check on failure. If a row does not pass, do not proceed to the rows below it.

| What is checked            | Place of execution and method                                                                                             | Expected result                                                                                                    | Where to check on failure                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| 1. Startup of the database | Development machine: `docker compose ps postgres --format '{{.State}}'`. Operations machine: `fly status --app kinuya-db` | `running` on the development machine, and the `STATE` column is `started` in the database environment              | Docker daemon, incident information of Fly.io, `fly logs --app kinuya-db`       |
| 2. Connectivity            | App environment: `fly ssh console --app kinuya-app -C "nc -zv kinuya-db.internal 5432"`                                   | `succeeded` or `open` is displayed                                                                                 | Name resolution of the 6PN, listening port of `kinuya-db`                       |
| 3. Authentication          | Operations machine: Start `fly proxy`, and execute `psql -h localhost -p 15432 -U <USER> -d <DB> -c "SELECT 1;"`          | One row with `1` is returned                                                                                       | User name in `DATABASE_URL`, where the password is stored                       |
| 4. Application of settings | Operations machine: The `SHOW` command in each row of “List of adopted settings”                                          | The adopted value in the table is returned for all rows                                                            | `fly postgres config show`, whether a restart was done                          |
| 5. State of the migrations | Development machine and CI: `npx prisma migrate status`                                                                   | `Database schema is up to date!` is displayed                                                                      | `prisma/migrations`, `_prisma_migrations` table                                 |
| 6. Reading and writing     | Development machine: `npm run test:unit -- tests/db/connection.test.ts`                                                   | Creating, getting, updating, and deleting the test records of products and outstanding credit balances all succeed | Whether `npx prisma generate` was executed, timeout of the database transaction |
| 7. Taking backups          | Operations machine: `fly ssh console --app kinuya-db-backup -C "ls -l /backups"`                                          | There is a dump with the date of the day, and its size is 80% or more of the previous dump                         | Exit code of `pg_dump` in `fly logs --app kinuya-db-backup`                     |

The following table shows the status of each check. Do not treat an item that has not been done as a success.

| What is checked | Environment checked       | Date of check | Result and unchecked conditions                                                                             |
| --------------- | ------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------- |
| 1, 5, and 6     | Development machine       | 2026-11-20    | Succeeded. PostgreSQL 16.4, Prisma 5.22                                                                     |
| 1 to 4          | Database environment      | -             | _TODO_: Check after the production database environment is created                                          |
| 7               | Backup environment        | -             | _TODO_: Create the backup environment, and check at opening time on the day of the first backup             |
| Restoration     | Database for verification | -             | _TODO_: Go through “Restoration procedure” once on the database for verification, and record the time taken |

## 8. Continued use and operation

### 8.1. Persistence of data and behavior on a restart

- Mount the volume of the database environment at `/data`, and place the data directory of PostgreSQL there. Even if the Machine is recreated by a restart, a redeployment, or maintenance of the host, the data on the volume remains.
- What is lost on a restart is the running database transactions, the connections, and the content of the shared buffers. Finalized sales records and outstanding credit balances are not lost.
- During a restart, Prisma Client in the app environment returns a connection error (`P1001`). After the database environment starts, Prisma Client reconnects at the next request, so the app does not need to be restarted. However, the app does not automatically resend a checkout that ended in an error, so the shopkeeper on duty checks whether there is a record before entering it again.
- If the volume is deleted, all data of the database is lost. Keep the volume when you recreate the database environment; if you delete it, first stop the app and take a dump with steps 1 and 2 of “Restoration procedure”.

### 8.2. Taking backups

For the frequency and the handling of failures, follow the operations policy and design in “Relationship to other documents”; this document defines the structure and commands for taking backups.

- **Time of backup**: Reflecting “after the daily closing following the close of business” in the policy, take a backup every day at 03:00 (JST).
- **Place of execution**: On the Machine of the backup environment, `supercronic` executes `0 18 * * * /app/backup.sh` in `crontab` (18:00 UTC = 03:00 JST). The executing user is `backup` in the container, and the connection role on the database side is the read-only `<BACKUP_USER>`.
- **Where they are saved**: Mount the volume of the backup environment (3GB) at `/backups`. _ASSUMPTION_: From the estimate of the annual increase, one dump is expected to be less than 100MB.
- **Retention period**: Because it is _UNDECIDED_ in the policy, do not delete the dumps in `/backups` automatically until it is decided. If the usage rate exceeds 80%, handle it as an issue without waiting for the decision on the policy.
- **Transfer to external storage**: Because the storage location is undecided in `ISSUE-02`, dumps are not transferred at present. They remain only on the volume of the backup environment, which gives no protection against a failure of the whole `nrt` region.

The command in `/app/backup.sh` that takes the backup is as follows. If it fails, it ends with a value other than 0, and the exit code is left in `fly logs`.

```bash
#!/usr/bin/env bash
set -euo pipefail
pg_dump "$DATABASE_URL" -F c -f "/backups/kinuya-db-$(TZ=Asia/Tokyo date +%Y%m%d).dump"
```

Detect a failure to take a backup by executing check 7 of “List of operation checks” at opening time. If there is no dump with the date of the day (the day on which it was taken at 03:00 JST), handle it as P2 according to the policy, and `DEV` manually executes `/app/backup.sh` in the backup environment to take it again.

### 8.3. Restoration procedure

A restoration deletes the existing tables and data of the database, and then recreates them with the content at the time of the dump. Changes to sales, inventory, and sales on credit recorded after the dump was taken are lost, so follow the policy and restore them by copying from the paper shop copies of the sales and the daily closing records. Execute it outside business hours from the operations machine, and finish the following 1 and 2 in this order before the restoration.

1. **Stop the app**: This prevents writes during the restoration and while the dump of the current state is being taken. The shop screens become unavailable.

   ```bash
   fly scale count 0 --app kinuya-app
   ```

2. **Take a dump of the current state**: This is what you return to if you cancel the restoration. Because it is taken after the app is stopped, it includes the writes up to just before the stop. Execute it in a terminal other than the one in which `fly proxy 15432:5432 --app kinuya-db` was started.

   ```bash
   pg_dump -h localhost -p 15432 -U <USER> -d <PROD_DB> -F c -f "kinuya-db-before-restore-$(date +%Y%m%d%H%M).dump"
   ```

3. **Get the dump locally**: Get the dump of the target date from the backup environment.

   ```bash
   fly ssh sftp get /backups/kinuya-db-<TARGET_DATE>.dump --app kinuya-db-backup
   ```

4. **Restore**: With `--clean --if-exists`, delete the existing objects and then recreate them.

   ```bash
   pg_restore -h localhost -p 15432 -U <USER> -d <PROD_DB> --clean --if-exists --no-owner "kinuya-db-<TARGET_DATE>.dump"
   ```

5. **Check**: Execute checks 3 to 5 of “List of operation checks”, and confirm that the number of sales on the day before the date of the dump (`<TARGET_DATE>`) matches the daily closing record of that day.
6. **Bring the app back**: Resume it with `fly scale count 1 --app kinuya-app`, and check it by recording one checkout in the shop, which corresponds to check 6 of “List of operation checks”.

If they do not match in step 5, keep the app stopped, and restore the dump of step 2 with the same command as step 4 to return to the state before the restoration.

## 9. Constraints and troubleshooting

### 9.1. Known constraints

- **Recording during a loss of communication**: While the shop tablet cannot connect to the app environment, sales and sales on credit cannot be recorded. The method of moving records aside to the terminal and sending them later has not been adopted, and is handled in `ISSUE-01`. The policy for offline operation is _UNDECIDED_ in the project overview; until it is decided, follow the interim handling in the operations policy and design (write on the paper shop copy of the sale, and copy it into the system after recovery).
- **Number of simultaneous connections**: When connecting from anything other than the shop screens (analysis scripts, or `psql` on the operations machine), keep the total within 40 (the difference between the limit of 50 and the pool of 10).
- **Region failure**: The database environment and the backup environment are both in `nrt`, so both may be lost in a failure of the whole region. This remains as a risk until `ISSUE-02` is decided.

### 9.2. Troubleshooting guide

The following table shows the order of checks and the workaround for each symptom. The checks in each row correspond to the numbers in “List of operation checks”.

| Symptom                                                                          | Main cause                                                                     | Steps for isolating the cause                                                                                                                             | Workaround and recovery                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cannot connect (`P1001: Can't reach database server`)                            | The database environment has stopped, or name resolution of the 6PN has failed | Check in the order of operation checks 1 → 2                                                                                                              | If it has stopped, start it with `fly machine restart <MACHINE_ID> --app kinuya-db`. If only connectivity fails, check the incident information of Fly.io                                                                                                                                                                    |
| A migration fails (`P3009: migrate found failed migrations`)                     | The previous `migrate deploy` failed partway                                   | Check the name of the failed migration with `npx prisma migrate status`, and check whether its changes remain in the database with `\d <TABLE>` in `psql` | If no changes remain, execute `npx prisma migrate resolve --rolled-back <MIGRATION_NAME>`; if you applied it manually to the end, execute it with `--applied <MIGRATION_NAME>`; then execute `migrate deploy` again. If only part of the changes remains, manually revert the remaining changes and then use `--rolled-back` |
| Connections run out (`remaining connection slots are reserved`)                  | Connections are not released, or there are connections from outside the pool   | Check the number of connections by state with `SELECT state, count(*) FROM pg_stat_activity GROUP BY state;`                                              | If there are many `idle` connections, disconnect them individually with `SELECT pg_terminate_backend(<PID>);`, and correct the place where they are not released                                                                                                                                                             |
| The database is forcibly stopped (`Out of memory: Killed process` in `fly logs`) | A large amount of data is fetched at once, or there are too many connections   | Compare the time in `fly logs --app kinuya-db` with the records of slow queries at the same time                                                          | Add paging (`take` / `skip`) to the fetch. Do not add memory until the criteria in `ISSUE-03` are decided                                                                                                                                                                                                                    |

## 10. Unresolved matters and resolution paths

The following table shows, for each undecided open question, the interim handling and how it is decided.

| Issue ID   | Open question                                                                   | Impact and interim handling                                                                                                                                                            | Decision criteria and due date                                                                                                                                                                                                                        | Resolution path                                                                                                                                          | Responsible role |
| ---------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `ISSUE-01` | Method of moving aside and synchronizing records during a loss of communication | Saving on the terminal and resolving conflicts of outstanding credit balances change depending on whether it is adopted. For the time being, record on the paper shop copy of the sale | After the policy for offline operation is decided, if a method is adopted, 0 synchronization failures and 0 duplicates in the tests (due date: before integration testing starts)                                                                     | Create a prototype of moving records aside on the terminal and batch sending on reconnection, compare it with the policy, and decide whether to adopt it | DEV / ARC        |
| `ISSUE-02` | External storage location of the dumps                                          | Until it is decided, the dumps are lost in a region failure. For the time being, place them only on the volume of the backup environment                                               | Encryption and automatic deletion by retention period can be set, and the monthly cost is within _UNDECIDED_ yen (due date: 2 weeks before production operation starts)                                                                               | Compare Cloudflare R2 and AWS S3, and consult the shop representative about the cost                                                                     | OPS / PO         |
| `ISSUE-03` | Criteria for increasing memory in the busy season                               | Until they are decided, operate with 1GB, and look at the records of slow queries weekly                                                                                               | When the checkout API is called continuously for 30 minutes with the number of checkouts expected in the busy season (_UNDECIDED_: number per hour), the p95 of the response time is within _UNDECIDED_ seconds (due date: before the full rehearsal) | From the results of a simulated load test, decide the thresholds of CPU usage and memory usage for the increase, and the procedure for 1GB → 2GB         | OPS / DEV        |
