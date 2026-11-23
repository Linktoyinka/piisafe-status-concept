import "server-only";
import { z } from "zod";
import { COMPONENTS } from "@/data/components";

/**
 * Every body the console API accepts. Shapes are strict (unknown keys are
 * rejected), strings and arrays are bounded, ids come from fixed enums.
 * Business rules (who may do what, stage order, major-outage reasons) are
 * enforced afterwards by the workflow reducer.
 */
const componentId = z.enum(COMPONENTS.map((c) => c.id) as [string, ...string[]]);
const region = z.enum(["us", "eu", "uk", "canada", "apac", "global"]);
const status = z.enum(["operational", "maintenance", "degraded", "partial", "major"]);
const text = (max: number) => z.string().max(max);
// Empty is allowed through so the workflow can answer with a field-specific message.
const isoUtc = z.union([
  z.literal(""),
  z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/, "Use an ISO 8601 UTC time."),
  z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/, "Use an ISO 8601 UTC time."),
]);
const draftId = z.string().regex(/^DR-\d{1,8}$/);
const incidentId = z.string().regex(/^[a-z0-9-]{1,80}$/);
const stage = z.enum(["investigating", "identified", "monitoring", "resolved", "scheduled", "in_progress", "completed"]);

const payloadSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("incident"),
    title: text(120),
    impact: z.enum(["degraded", "partial", "major"]),
    regions: z.array(region).max(6),
    components: z.array(componentId).max(COMPONENTS.length),
    stage: z.enum(["investigating", "identified", "monitoring"]),
    body: text(2000),
    customerImpact: text(2000),
  }),
  z.strictObject({
    kind: z.literal("update"),
    incidentId,
    stage,
    body: text(2000),
    impact: z.enum(["degraded", "partial", "major", "maintenance"]),
  }),
  z.strictObject({
    kind: z.literal("report"),
    incidentId,
    customerImpact: text(2000),
    summary: text(1000),
    rootCause: text(2000),
    changes: z.array(text(400)).max(12),
  }),
  z.strictObject({
    kind: z.literal("maintenance"),
    title: text(120),
    regions: z.array(region).max(6),
    components: z.array(componentId).max(COMPONENTS.length),
    startsAt: isoUtc,
    endsAt: isoUtc,
    body: text(2000),
    customerImpact: text(2000),
  }),
  z.strictObject({
    kind: z.literal("status"),
    changes: z.array(z.strictObject({ component: componentId, region, status })).max(60),
    note: text(500),
  }),
]);

export const actionSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("save"), draftId: draftId.optional(), payload: payloadSchema, submit: z.boolean().optional() }),
  z.strictObject({ type: z.literal("submit"), draftId }),
  z.strictObject({ type: z.literal("discard"), draftId }),
  z.strictObject({ type: z.literal("return"), draftId, comment: text(1000) }),
  z.strictObject({ type: z.literal("publish"), draftId, reason: text(1000).optional(), confirmed: z.boolean().optional() }),
]);

export const signInSchema = z.strictObject({ role: z.enum(["editor", "approver"]) });
