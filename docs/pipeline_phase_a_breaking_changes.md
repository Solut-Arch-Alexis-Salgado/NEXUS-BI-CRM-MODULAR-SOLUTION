# Pipeline Domain Hardening – Breaking Changes

The Phase A delivery introduces new persistence rules and transactional APIs for the
pipeline domain. Deploying this release requires a database migration and a data
cleanup run before the new constraints become enforceable.

## Database Changes

- **New tables**
  - `pipeline_state` with `UNIQUE(contact_id, pipeline_type)` and secondary index
    on `(pipeline_type, stage_key)`.
  - `pipeline_history` (append-only), `audit_log`, `archive_request`,
    `data_fix_journal`, and `idempotency_key`.
- **New enums**
  - `UserRole`, `AuditEventType` (`PROMOTION`, `TRANSITION`, `ARCHIVE_REQUESTED`,
    `ARCHIVE_APPROVED`, `ARCHIVE_REJECTED`, `DATA_FIX`), `ArchiveRequestStatus`,
    `DataFixAction`.
- **Dropped tables**
  - `PipelineMembership` and `ArchivePermission` were removed in favour of the
    new canonical state representation.
- **Model updates**
  - `User` gained a `role` column (defaults to `AGENTE`).
  - `Contact` now exposes relations for `pipelineStates`, `pipelineHistory` and
    `archiveRequests`.

> Run the generated migration `20251201000000_pipeline_phase_a` on PostgreSQL 15
> before deploying the service.

## API Changes

- **Pipeline endpoints** (FastAPI, non-stub mode only)
  - `POST /pipeline/promote` – atomic PUSH→PULL promotion with idempotency via
    the `Idempotency-Key` header.
  - `POST /pipeline/transition` – stage transition with optimistic locking.
- **Archive workflow**
  - `POST /contacts/{id}/archive` – immediate archive for CEO/Owner or
    PENDING request for Backoffice.
  - `POST /contacts/{id}/archive/approve` and `/reject` – decision workflow for
    pending archive requests.
- **Permissions matrix**
  - `GET /permissions/me` exposes the derived capability flags for the current
    JWT role.
- **Authentication payloads**
  - `POST /auth/login` now returns the user `role` together with the access
    token.

All pipeline actions write both `pipeline_history` and `audit_log` records. The
`audit_log` table also stores idempotency hashes and data-fix events.

## Operational Notes

- Execute `python services/crm-core-service/scripts/data_fix/pipeline_cleanup.py`
  in a controlled environment before enforcing the new constraints. The script
  favours PULL memberships, removes duplicates, and records actions in
  `data_fix_journal` and `audit_log`.
- Ensure service users are assigned the expected `role` values to unlock the
  new permission model (admin → CEO privileges by default).
