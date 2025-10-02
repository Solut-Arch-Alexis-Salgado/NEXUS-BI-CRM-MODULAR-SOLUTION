-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create new enums
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'SUPERVISORE', 'AGENTE', 'BACKOFFICE', 'CEO', 'OWNER');
CREATE TYPE "AuditEventType" AS ENUM ('PROMOTION', 'TRANSITION', 'ARCHIVE_REQUESTED', 'ARCHIVE_APPROVED', 'ARCHIVE_REJECTED', 'DATA_FIX');
CREATE TYPE "ArchiveRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "DataFixAction" AS ENUM ('REMOVE_DUPLICATE', 'MERGE_STATE', 'NORMALIZE_STAGE');

-- Add role to users
ALTER TABLE "User" ADD COLUMN "role" "UserRole" NOT NULL DEFAULT 'AGENTE';

-- Create pipeline_state table
CREATE TABLE "pipeline_state" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "contact_id" TEXT NOT NULL,
    "pipeline_type" "PipelineType" NOT NULL,
    "stage_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "pipeline_state_contact_pipeline_unique" ON "pipeline_state" ("contact_id", "pipeline_type");
CREATE INDEX "pipeline_state_pipeline_stage_idx" ON "pipeline_state" ("pipeline_type", "stage_key");

ALTER TABLE "pipeline_state" ADD CONSTRAINT "pipeline_state_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Create pipeline_history table
CREATE TABLE "pipeline_history" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "contact_id" TEXT NOT NULL,
    "from_pipeline" "PipelineType",
    "from_stage" TEXT,
    "to_pipeline" "PipelineType",
    "to_stage" TEXT,
    "performed_by" TEXT,
    "note" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "pipeline_history_contact_at_idx" ON "pipeline_history" ("contact_id", "at");

ALTER TABLE "pipeline_history" ADD CONSTRAINT "pipeline_history_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pipeline_history" ADD CONSTRAINT "pipeline_history_performed_by_fkey" FOREIGN KEY ("performed_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Create audit_log table
CREATE TABLE "audit_log" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "actor_id" TEXT,
    "event_type" "AuditEventType" NOT NULL,
    "payload" JSONB NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Create archive_request table
CREATE TABLE "archive_request" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "contact_id" TEXT NOT NULL,
    "requested_by" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "ArchiveRequestStatus" NOT NULL DEFAULT 'PENDING',
    "decided_by" TEXT,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "archive_request_contact_status_idx" ON "archive_request" ("contact_id", "status");

ALTER TABLE "archive_request" ADD CONSTRAINT "archive_request_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "archive_request" ADD CONSTRAINT "archive_request_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "archive_request" ADD CONSTRAINT "archive_request_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Create data_fix_journal table
CREATE TABLE "data_fix_journal" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "action" "DataFixAction" NOT NULL,
    "target_contact_id" TEXT NOT NULL,
    "details" JSONB NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Create idempotency_key table
CREATE TABLE "idempotency_key" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL,
    "event_type" "AuditEventType" NOT NULL,
    "resource_id" TEXT NOT NULL,
    "response" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "idempotency_key_key_key" ON "idempotency_key" ("key");

-- Backfill pipeline_state from PipelineMembership if present
INSERT INTO "pipeline_state" ("contact_id", "pipeline_type", "stage_key", "created_at", "updated_at")
SELECT "contactId", "pipelineType", "stage", COALESCE("createdAt", CURRENT_TIMESTAMP), COALESCE("updatedAt", CURRENT_TIMESTAMP)
FROM "PipelineMembership";

-- Drop old pipeline membership artefacts
DROP TABLE IF EXISTS "PipelineMembership";
DROP TABLE IF EXISTS "ArchivePermission";
DROP TYPE IF EXISTS "ArchiveRole";
DROP TYPE IF EXISTS "ArchiveFeature";

