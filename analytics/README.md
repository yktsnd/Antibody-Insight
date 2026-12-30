# Public Web counts and optional visit steps

The [privacy notice](../web/public/privacy.html) describes the choice and limitations. Normal builds do not collect usage. The public build needs both VITE_PUBLIC_DEMO and the USAGE_ENDPOINT repository variable, and the client checks the deployed origin and path. Remove the variable and rebuild to stop offering counting. Disable the Worker to stop accepting requests from old pages.

## Review and test

The Web client and Worker share [fixed event and source labels](../web/usage-events.mjs). A campaign link can add `&src=x01` to an existing comparison query. Unknown or missing labels fall into `direct`. Tags apply to this page only. Never add identifiers or research data to links.

1. From the repository root run `node --test analytics/worker.test.mjs` on Node 24. The test uses an in-memory SQLite database.
2. From web, build with VITE_PUBLIC_DEMO=true and VITE_USAGE_ENDPOINT=https://test.usage-test.workers.dev/count using `npm run build -- --mode usage-test --outDir ../build/usage-check`.
3. With Edge and playwright-core installed run `node scripts/usage-check.mjs`. The test serves the local build under a simulated public origin and intercepts requests. It does not submit data to the live service.

## Operations

Create a dedicated D1 database, copy wrangler.example.json to wrangler.json locally, set the database ID, apply schema.sql and journey.sql and deploy the Worker from this directory. Keep request logs and traces off. The daily trigger keeps 90 calendar days of counts and 30 of opt-in steps. The ingestion Worker has no read endpoint. The operator dashboard is separately authenticated.

Use the sequence compare_open → compare_ready → compare_visible → compare_switch → compare_follow to inspect the comparison example. Each milestone counts at most once per page. The last step means a sequence position or structure interaction after the switch. Counts are on by default. The optional visit history starts only after the visitor selects Share steps. A 30-minute gap resets the tab visit. The in-browser preference is honored on later visits. Use ?usage=owner or ?usage=dev once per browser profile for a persistent opt-out, and ?usage=test to suppress one visit. Local and Windows editions, automation detected by the client, and Do Not Track or Global Privacy Control requests are excluded. Untagged automation can still be counted. A difference between steps can reflect completion, an interrupted visit or a lost request. These are aggregate observations. Origin checks and a per-instance burst cap reduce noise but cannot authenticate anonymous visits or rule out automation.
