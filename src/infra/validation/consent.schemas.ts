import { z } from "zod";

export const saveConsentSchema = z.object({
  preferences: z.boolean(),
  analytics: z.boolean(),
  marketing: z.boolean(),
});
