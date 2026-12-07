// Side-effect module: load .env before any other server module reads process.env.
// Must be imported FIRST in server/index.ts so ES module hoisting doesn't let
// downstream modules (claude.ts, gemini.ts) snapshot env before we've merged .env in.
//
// In dev we pass override: true so an explicit `ANTHROPIC_API_KEY=` (empty) in .env
// actually disables the client even when the user has the key exported in their shell.
// In production (deployment platforms), shell env wins as usual.
import { config as loadDotenv } from "dotenv";

loadDotenv({ override: process.env.NODE_ENV !== "production" });
