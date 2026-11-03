# Architectural Decisions Log

## Baseline Decisions
- **Decision**: Keep all legacy API request and response shapes backward compatible. Only add fields.
- **Alternatives Considered**: Breaking changes on existing routes vs versioned routes.
- **Reason**: Production clients and connected services must continue running without disruption.

## Decision Log Entries

### D1: Adaptive Bayesian Shrinkage K(n)
- **Decision**: Replace static K=5 and multi-source override with sample-information adaptive Bayesian shrinkage: $K(n) = \max(1.0, 4.0 - 0.75 \times (n - 1))$. Prior mean is fixed at 50%.
- **Alternatives Considered**:
  1. *Static $K=5$ (or $K=4$)*: Caps $n=5$ with 100% accuracy at 75%–78%, mathematically preventing any student from ever reaching MASTERED (≥85%).
  2. *D1 workaround ($K=1$ whenever distinctSources ≥ 2)*: Fails because 2 correct answers across 2 sources immediately achieved ~83%, falsely reaching PROFICIENT (70) and near-MASTERED on sparse evidence.
  3. *Beta-posterior Lower Credible Bound (LCB)*: $\mu - z\sigma$ with $z=1.0$ is excessively conservative for small formative quizzes, yielding only 65% at $n=5$ with 100% accuracy.
- **Reason**: $K(n)$ models the progressive reduction of epistemic uncertainty as empirical sample size grows.
  - At $n=1$: $K(1)=4.0$, single correct answer yields $(1/5)\times 100 + (4/5)\times 50 = 60 \le 62$ (never overclaims mastery).
  - At $n=2$: $K(2)=3.25$, two correct answers yield $(2/5.25)\times 100 + (3.25/5.25)\times 50 = 69 < 70$ (strictly prevents false PROFICIENT or premature MASTERED).
  - At $n=5$: $K(5)=1.0$, five correct answers yield $(5/6)\times 100 + (1/6)\times 50 = 92 \ge 85$ (MASTERED fully achievable with multi-source evidence).
  - Monotonicity: Verified across 1,700 property-based testing runs.
- **Empirical Score Matrix $(n, \text{Accuracy}) \to \text{Score}$**:

| $n$ | 0% | 20% | 40% | 50% | 60% | 70% | 80% | 90% | 100% | $K(n)$ |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 40 | 44 | 48 | 50 | 52 | 54 | 56 | 58 | 60 | 4.00 |
| 2 | 31 | 39 | 46 | 50 | 54 | 58 | 61 | 65 | 69 | 3.25 |
| 3 | 23 | 34 | 45 | 50 | 55 | 61 | 66 | 72 | 77 | 2.50 |
| 4 | 15 | 29 | 43 | 50 | 57 | 64 | 71 | 78 | 85 | 1.75 |
| 5 |  8 | 25 | 42 | 50 | 58 | 67 | 75 | 83 | 92 | 1.00 |
| 6 |  7 | 24 | 41 | 50 | 59 | 67 | 76 | 84 | 93 | 1.00 |
| 7 |  6 | 24 | 41 | 50 | 59 | 68 | 76 | 85 | 94 | 1.00 |
| 8 |  6 | 23 | 41 | 50 | 59 | 68 | 77 | 86 | 94 | 1.00 |
| 9 |  5 | 23 | 41 | 50 | 59 | 68 | 77 | 86 | 95 | 1.00 |
| 10|  5 | 23 | 41 | 50 | 59 | 68 | 77 | 86 | 95 | 1.00 |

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

### D8: 80/20 Prerequisite Bucketing Design Parameter
- **Decision**: Enforce deterministic 80% primary / 20% prerequisite ratio with verified anchor resolution from class ledger entries.
- **Alternatives**: Dynamic ratio based on student mastery, 100% primary with optional prerequisites, teacher-configurable ratio.
- **Reason**: 80/20 is an engineering and instructional design parameter chosen for curriculum progress scaffolding. 80% primary content ensures alignment with current lecture objectives, while 20% prerequisite interleaving provides spaced recall without overwhelming students with historical material. (Note: Not an empirical natural constant).

### D9: PII Scrubbing Scope (Indian Education Context)
- **Decision**: Scrub Indian full names, +91 phone numbers, email addresses, and college roll numbers (e.g. 21BCE1042, 1MS19CS042) before sending any text to LLM providers.
- **Alternatives**: No scrubbing (trust provider DPAs), scrub all proper nouns.
- **Reason**: Indian student roll numbers are uniquely identifiable PII that standard NER models miss. Purpose-built regex patterns catch VTU/JNTU/autonomous college formats.

### D10: Synthetic Benchmark Labeling
- **Decision**: All evaluation benchmarks run on synthetic datasets are explicitly labeled "SYNTHETIC_STANDARDIZED" in output JSON. No synthetic metric is presented as empirical real-world performance.
- **Alternatives**: Run benchmarks only on real data (unavailable in this environment), present synthetic results without qualification.
- **Reason**: Scientific honesty. Synthetic benchmarks validate algorithmic correctness and relative comparisons. External validity claims require real classroom data.
