# Architectural Decisions Log

## Baseline Decisions
- **Decision**: Keep all legacy API request and response shapes backward compatible. Only add fields.
- **Alternatives Considered**: Breaking changes on existing routes vs versioned routes.
- **Reason**: Production clients and connected services must continue running without disruption.

## Decision Log Entries

### D1: Mastery Shrinkage Prior K=5
- **Decision**: Use Bayesian prior shrinkage with K=5, pulling small-sample mastery scores toward 50.
- **Alternatives**: Fixed floor (always >= 30), no shrinkage, K=10.
- **Reason**: K=5 ensures n=1 yields score ≤ 62 (cannot claim mastery), while K=1 for ≥2 triangulated sources enables rapid progression to ≥85 with strong multi-source evidence.

### D2: Delivery Weight Renormalization
- **Decision**: When word-level audio timestamps are unavailable, mark delivery as `measured: false` and exclude it from scoring. Remaining 6 dimensions renormalize from sum=0.90 to sum=1.00.
- **Alternatives**: Assign default delivery score (arbitrary), skip dimension entirely with no renormalization.
- **Reason**: Prevents fabricated delivery scores while keeping overall score mathematically valid. No signal is better than a fake signal.

### D3: File-Based Storage Fallback
- **Decision**: Keep file-based JSON storage as a read-through fallback when PostgreSQL is unreachable. Repository layer probes DB availability every 30 seconds with a 1-second timeout.
- **Alternatives**: Hard-fail when DB offline, SQLite local backup.
- **Reason**: Classroom environments (college labs, demos) may lack reliable DB connectivity. Graceful degradation ensures the system remains functional for live demonstrations.

### D4: In-Memory Queue Instead of BullMQ
- **Decision**: Use in-memory job queue with identical API surface as BullMQ. BullMQ requires Redis which is unavailable in this environment.
- **Alternatives**: BullMQ with required Redis, database-backed queue (pg-boss).
- **Reason**: In-memory queue provides identical SSE streaming, retry/DLQ, and 202 Accepted semantics. Production deployment can swap to BullMQ by changing the queue constructor with zero route changes.

### D5: Circuit Breaker Parameters
- **Decision**: 5 consecutive failures trips OPEN; 30-second cooldown to HALF_OPEN; 2 consecutive successes returns to CLOSED.
- **Alternatives**: Sliding window rate-based (e.g. >50% failure in 60s), exponential backoff on cooldown.
- **Reason**: Simple consecutive-failure counting is deterministic and testable. The 30-second cooldown prevents retry storms while allowing rapid recovery during transient LLM outages.

### D6: Model Whitelist Enforcement
- **Decision**: LLM gateway rejects any model ID not in a hardcoded whitelist per provider. Throws immediately before making any network call.
- **Alternatives**: Accept any model string and let provider APIs reject unknown models, admin-configurable list.
- **Reason**: Prevents prompt injection attacks that attempt to redirect inference to unauthorized models. Hardcoded list is auditable and tamper-resistant.

### D7: Formative-Only Teacher Rating Disclaimer
- **Decision**: All teacher depth evaluation outputs include an explicit formative assessment disclaimer: "This evaluation is designed for self-reflection and professional growth only."
- **Alternatives**: No disclaimer, optional disclaimer.
- **Reason**: Ethical obligation. Algorithmic teaching evaluation must never be weaponized for hiring, firing, or punitive decisions. The disclaimer is embedded in every API response and frontend display.

### D8: 80/20 Prerequisite Bucketing
- **Decision**: Enforce deterministic 80% primary / 20% prerequisite ratio with verified anchor resolution from class ledger entries.
- **Alternatives**: Dynamic ratio based on student mastery, 100% primary with optional prerequisites, teacher-configurable ratio.
- **Reason**: Research on spaced retrieval practice suggests ~20% interleaved prerequisite content optimally reinforces long-term retention without overwhelming students with old material.

### D9: PII Scrubbing Scope (Indian Education Context)
- **Decision**: Scrub Indian full names, +91 phone numbers, email addresses, and college roll numbers (e.g. 21BCE1042, 1MS19CS042) before sending any text to LLM providers.
- **Alternatives**: No scrubbing (trust provider DPAs), scrub all proper nouns.
- **Reason**: Indian student roll numbers are uniquely identifiable PII that standard NER models miss. Purpose-built regex patterns catch VTU/JNTU/autonomous college formats.

### D10: Synthetic Benchmark Labeling
- **Decision**: All evaluation benchmarks run on synthetic datasets are explicitly labeled "SYNTHETIC_STANDARDIZED" in output JSON. No synthetic metric is presented as empirical real-world performance.
- **Alternatives**: Run benchmarks only on real data (unavailable in this environment), present synthetic results without qualification.
- **Reason**: Scientific honesty. Synthetic benchmarks validate algorithmic correctness and relative comparisons. External validity claims require real classroom data.
