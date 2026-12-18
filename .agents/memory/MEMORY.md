# Memory Index

## Project
- [project] Always create a new dedicated branch for major code changes → project-conventions.md
- [project] ALL MLB data and tables live on GCP Cloud SQL (`x9lab-prod:us-central1:x9lab-db`, 53 tables: 2015-2026 `statcast_pitches`, gzipped `savant_cache_gcp`, all 6 levels `league_*`, all Pitch Shape / Bullpen / Sequencing / Secondary Lab / Core MLB stats tables). Always use `getGcpSqlPool()` (`src/lib/gcp-sql.ts`), never add new Supabase reads/writes.
- [project] AG Kit only supports Gemini CLI and Google Antigravity (not other AI coding tools) → project-conventions.md
- [project] Component metadata uses SemVer while toolkit releases use CalVer → tech-decisions.md

## UI & Anti-Slop Rules (User-Enforced)
- [design] NEVER use rounded pill badges/chips or decorative status dots (`●`/`○`). Use clean editorial inline text, underline tabs, or hairline tables instead.
- [design] NEVER use thick colored left-border stripes (`borderLeft: 3px/4px solid ...`) on rounded cards — it is an AI-slop tell. Use uniform `1px` hairlines and small inline color swatches only when encoding data (e.g., pitch type).
- [design] ZERO em-dashes (`—`) in prose/copy (use hyphens, commas, or periods).
