-- CreateEnum
CREATE TYPE "PipelineType" AS ENUM ('PUSH', 'PULL');

-- CreateEnum
CREATE TYPE "ArchiveRole" AS ENUM ('BACKOFFICE', 'CEO', 'OWNER');

-- CreateEnum
CREATE TYPE "ArchiveFeature" AS ENUM ('ARCHIVE_LEAD');

-- CreateTable
CREATE TABLE "PipelineMembership" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "pipelineType" "PipelineType" NOT NULL,
    "stage" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "activatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deactivatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PipelineMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactStatusHistory" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "changedByUserId" TEXT,
    "fromStatus" TEXT,
    "toStatus" TEXT,
    "pipelineType" "PipelineType" NOT NULL,
    "stage" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContactStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArchivePermission" (
    "id" TEXT NOT NULL,
    "role" "ArchiveRole" NOT NULL,
    "feature" "ArchiveFeature" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArchivePermission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PipelineMembership_contactId_pipelineType_key" ON "PipelineMembership"("contactId", "pipelineType");

-- CreateIndex
CREATE UNIQUE INDEX "ArchivePermission_role_feature_key" ON "ArchivePermission"("role", "feature");

-- AddForeignKey
ALTER TABLE "PipelineMembership" ADD CONSTRAINT "PipelineMembership_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactStatusHistory" ADD CONSTRAINT "ContactStatusHistory_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactStatusHistory" ADD CONSTRAINT "ContactStatusHistory_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
