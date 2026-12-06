import type { Request, Response } from "express";
import { z } from "zod";
import { getAuthUser } from "../auth/middleware.js";
import { asyncHandler, parseWith } from "../middleware/http.js";
import type { Store } from "../store/types.js";

const searchSchema = z.object({
  q: z.string().min(2).max(200),
  limit: z.coerce.number().int().min(1).max(20).default(8),
});

export function createSearchController(store: Store) {
  return {
    search: asyncHandler(async (req: Request, res: Response) => {
      const user = getAuthUser(req);
      const { q, limit } = parseWith(searchSchema, req.query);
      const results = await store.search(user.id, q, limit);
      res.json({
        results: results.map(({ content: _content, ...rest }) => rest),
      });
    }),

    stats: asyncHandler(async (req: Request, res: Response) => {
      res.json({ stats: await store.getStats(getAuthUser(req).id) });
    }),
  };
}

export type SearchController = ReturnType<typeof createSearchController>;
