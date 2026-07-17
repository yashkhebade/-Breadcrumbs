import { z } from "zod";

export const breadcrumbTypeSchema = z.enum([
  "fact",
  "assumption",
  "dead_end",
  "decision",
  "next_action",
  "risk",
  "question"
]);

export const breadcrumbStatusSchema = z.enum([
  "active",
  "falsified",
  "superseded",
  "resolved"
]);

export const breadcrumbSchema = z.object({
  id: z.string(),
  type: breadcrumbTypeSchema,
  content: z.string(),
  confidence: z.number().min(0).max(1).optional(),
  source: z.string().optional(),
  status: breadcrumbStatusSchema,
  refs: z.array(z.string()).optional(),
  created_by: z.string().optional(),
  created_at: z.string().datetime(), // ISO 8601
  updated_at: z.string().datetime(), // ISO 8601
}).refine(
  (data) => {
    if (data.type === "assumption" && data.confidence === undefined) {
      return false;
    }
    return true;
  },
  {
    message: "confidence is required when type is 'assumption'",
    path: ["confidence"],
  }
);

export const trailStatusSchema = z.enum([
  "active",
  "blocked",
  "completed",
  "abandoned"
]);

export const trailSchema = z.object({
  version: z.literal("1.0"),
  trail_id: z.string().uuid(),
  objective: z.string(),
  created_at: z.string().datetime(), // ISO 8601
  updated_at: z.string().datetime(), // ISO 8601
  status: trailStatusSchema,
  breadcrumbs: z.array(breadcrumbSchema),
});

export type Breadcrumb = z.infer<typeof breadcrumbSchema>;
export type Trail = z.infer<typeof trailSchema>;
