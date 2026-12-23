-- CreateTable
CREATE TABLE "Event" (
    "projectId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "name" VARCHAR(64) NOT NULL,
    "visitorId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "path" VARCHAR(2048) NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL,
    "properties" JSONB,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("projectId","eventId")
);

-- CreateIndex
CREATE INDEX "Event_projectId_occurredAt_idx" ON "Event"("projectId", "occurredAt");

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
