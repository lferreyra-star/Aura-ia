import type { Request, Response } from "express";
import { z } from "zod";
import { getAuthUser } from "../auth/middleware.js";
import { asyncHandler, parseBody } from "../middleware/http.js";
import type { Store } from "../store/types.js";

const settingsSchema = z.object({
  agentName: z.string().min(1).max(40),
  persona: z.string().max(4000).default(""),
  model: z.string().max(120).default(""),
  temperature: z.number().min(0).max(2),
  maxTokens: z.number().int().min(256).max(8192),
  extraInstructions: z.string().max(4000).default(""),
});

export function createSettingsController(store: Store) {
  return {
    get: asyncHandler(async (req: Request, res: Response) => {
      res.json({ settings: await store.getSettings(getAuthUser(req).id) });
    }),

    save: asyncHandler(async (req: Request, res: Response) => {
      const body = parseBody(req, settingsSchema);
      const settings = await store.saveSettings(getAuthUser(req).id, body);
      res.json({ settings });
    }),
  };
}

export type SettingsController = ReturnType<typeof createSettingsController>;
