import { z } from "zod";

export const SafeHttpUrlSchema = z.string().refine(
  (raw) => {
    try {
      const parsed = new URL(raw);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  },
  { message: "URL must use http or https scheme" },
);

export const ProviderIdSchema = z.enum([
  "subtensor-rpc",
  "taostats-api",
  "SN22-Desearch",
  "SN64-Chutes",
  "SN-Third",
]);

export const ProviderExecutionMetaSchema = z.object({
  id: ProviderIdSchema,
  status: z.enum(["ok", "cached", "failed", "skipped"]),
  latencyMs: z.number().nonnegative(),
  note: z.string().optional(),
});
export type ProviderExecutionMeta = z.infer<typeof ProviderExecutionMetaSchema>;

export const SubnetOnChainMetricsSchema = z.object({
  netuid: z.number(),
  subnetName: z.string().optional(),
  ownerAddress: z.string().optional(),
  activeNeurons: z.number(),
  maxNeurons: z.number(),
  emissionSharePct: z.number().optional(),
  totalStakeTao: z.number().optional(),
  topMinerEmissionSharePct: z.number().optional(),
  topValidatorStakeSharePct: z.number().optional(),
  explorerSubnetUrl: SafeHttpUrlSchema,
  explorerOwnerUrl: SafeHttpUrlSchema.optional(),
  source: z.enum(["subtensor-rpc", "taostats-api"]),
  fetchedAt: z.string(),
});
export type SubnetOnChainMetrics = z.infer<typeof SubnetOnChainMetricsSchema>;

export const EvidenceSourceTypeSchema = z.enum(["web", "x", "reddit", "github", "docs"]);

export const EvidenceItemSchema = z.object({
  title: z.string(),
  snippet: z.string(),
  url: SafeHttpUrlSchema,
  sourceType: EvidenceSourceTypeSchema,
  publishedAt: z.string().optional(),
});
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

export const DesearchEvidenceBundleSchema = z.object({
  netuid: z.number(),
  queriesUsed: z.array(z.string()),
  officialLinks: z.array(EvidenceItemSchema),
  socialSignals: z.array(EvidenceItemSchema),
  extractedDocSnippet: z.string().optional(),
  fetchedAt: z.string(),
});
export type DesearchEvidenceBundle = z.infer<typeof DesearchEvidenceBundleSchema>;

export const ProductVsNarrativeVerdictSchema = z.enum([
  "verified-product",
  "early-stage",
  "narrative-heavy",
  "insufficient-data",
]);

export const ChutesSynthesisSchema = z.object({
  plainSummary: z.string().max(1500),
  productVsNarrativeVerdict: ProductVsNarrativeVerdictSchema,
  teamPubliclyIdentified: z.boolean(),
  greenFlags: z.array(z.string().max(400)).max(12),
  redFlags: z.array(z.string().max(400)).max(12),
  keyRisksBeforeStaking: z.array(z.string().max(400)).max(12),
  citationUrls: z.array(z.string().max(2048)).max(50),
});

export const ChutesSynthesisResultSchema = ChutesSynthesisSchema.extend({
  citationUrls: z.array(SafeHttpUrlSchema).max(20),
  modelUsed: z.string(),
});
export type ChutesSynthesisResult = z.infer<typeof ChutesSynthesisResultSchema>;

export const RiskFactorSchema = z.object({
  label: z.string(),
  delta: z.number(),
  reason: z.string(),
});
export type RiskFactor = z.infer<typeof RiskFactorSchema>;

export const RiskLevelSchema = z.enum(["LOW", "MEDIUM", "HIGH"]);

export const RiskAssessmentSchema = z.object({
  score: z.number().min(0).max(100),
  level: RiskLevelSchema,
  breakdown: z.array(RiskFactorSchema),
});
export type RiskAssessment = z.infer<typeof RiskAssessmentSchema>;

export const CacheSourceSchema = z.enum(["live", "redis", "memory", "local-file", "prewarmed"]);
export type CacheSource = z.infer<typeof CacheSourceSchema>;

export const SubnetDueDiligenceReportSchema = z.object({
  netuid: z.number(),
  subnetName: z.string(),
  generatedAt: z.string(),
  cached: z.boolean(),
  cacheSource: CacheSourceSchema,
  rateLimited: z.boolean().optional(),
  retryAfterSeconds: z.number().optional(),
  subnetsUsed: z.array(z.string()),
  providerMeta: z.array(ProviderExecutionMetaSchema),
  warnings: z.array(z.string()),
  risk: RiskAssessmentSchema,
  onChain: SubnetOnChainMetricsSchema.nullable(),
  evidence: DesearchEvidenceBundleSchema.nullable(),
  synthesis: ChutesSynthesisResultSchema.nullable(),
});
export type SubnetDueDiligenceReport = z.infer<typeof SubnetDueDiligenceReportSchema>;

export const SubnetDirectoryItemSchema = z.object({
  netuid: z.number(),
  name: z.string(),
  website: SafeHttpUrlSchema.optional(),
  note: z.string().optional(),
  prewarmed: z.boolean().optional(),
});
export type SubnetDirectoryItem = z.infer<typeof SubnetDirectoryItemSchema>;

export const StrictNetuidSchema = z.number().int().min(1).max(256);
export const NetuidParamSchema = z.coerce.number().int().min(1).max(256);

export const ReportQuerySchema = z.object({
  netuid: NetuidParamSchema,
  refresh: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export const FeedbackCountsSchema = z.object({
  helpful: z.number(),
  total: z.number(),
});
export type FeedbackCounts = z.infer<typeof FeedbackCountsSchema>;

export const FeedbackRequestSchema = z.object({
  netuid: StrictNetuidSchema,
  helpful: z.boolean(),
  note: z.string().max(1000).optional(),
});
export type FeedbackRequest = z.infer<typeof FeedbackRequestSchema>;

export const FeedbackResponseSchema = z.object({
  ok: z.literal(true),
  counts: FeedbackCountsSchema,
});
export type FeedbackResponse = z.infer<typeof FeedbackResponseSchema>;

export const HealthResponseSchema = z.object({
  ok: z.literal(true),
  providers: z.object({
    rpc: z.boolean(),
    sn22Configured: z.boolean(),
    sn64Configured: z.boolean(),
    redisConfigured: z.boolean(),
    taostatsConfigured: z.boolean(),
  }),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const SubnetsResponseSchema = z.object({
  subnets: z.array(SubnetDirectoryItemSchema),
  prewarmedNetuids: z.array(z.number()),
});
export type SubnetsResponse = z.infer<typeof SubnetsResponseSchema>;
