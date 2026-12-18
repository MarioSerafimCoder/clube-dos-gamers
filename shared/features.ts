import { z } from "zod";
import { featureIds } from "./feature-values.ts";
export * from "./feature-values.ts";
export const featureList = z.array(z.enum(featureIds)).max(featureIds.length);
