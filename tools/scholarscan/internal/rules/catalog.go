// Package rules holds the rule catalog: stable ID, title, severity, rationale and
// fix guidance for every check scholarscan performs.
//
// A rule's metadata lives here rather than inline at each check site so that
// `scholarscan explain <ID>` and the report can explain a finding without the
// analyzer repeating prose (CODE_SCAN.md §4, §17).
package rules

import "github.com/Jame2026/ScholarBot/tools/scholarscan/internal/findings"

// Rule is one check's documentation.
type Rule struct {
	ID       string            `json:"id"`
	Title    string            `json:"title"`
	Severity findings.Severity `json:"severity"`
	Type     findings.Type     `json:"type"`
	// Why links the rule to the document section it enforces.
	Why string `json:"why"`
	// Fix is the concrete remediation.
	Fix string `json:"fix"`
	// Tags are free-form grouping labels used by reports.
	Tags []string `json:"tags,omitempty"`
}

// catalog is every rule, keyed by ID. IDs are stable: clients, baselines and
// suppressions reference them, so a rename is a breaking change.
var catalog = map[string]Rule{
	// ---------------------------------------------------------- architecture (Go)
	"SCH-GO-001": {
		ID: "SCH-GO-001", Title: "Layer direction violated", Severity: findings.Critical, Type: findings.TypeConvention,
		Why:  "ARCHITECTURE.md §6: dependencies point downward only (routes → controllers → services → repositories → models).",
		Fix:  "Move the code to the layer that owns the dependency, or call the lower layer through its interface.",
		Tags: []string{"architecture", "layering"},
	},
	"SCH-GO-002": {
		ID: "SCH-GO-002", Title: "Module imports another module's internals", Severity: findings.Critical, Type: findings.TypeConvention,
		Why:  "ARCHITECTURE.md §6 and CONVENTIONS.md §3: modules never read another module's tables or internals, only its service interface.",
		Fix:  "Depend on the other module's exported Service interface, or move the shared type into kernel/.",
		Tags: []string{"architecture", "modules"},
	},
	"SCH-GO-003": {
		ID: "SCH-GO-003", Title: "Provider SDK or HTTP client outside adapters/", Severity: findings.Critical, Type: findings.TypeConvention,
		Why:  "ARCHITECTURE.md §6: provider SDKs live only inside modules/*/adapters/; the rest of the code sees internal interfaces.",
		Fix:  "Move the provider call into an adapter that implements the module's interface (PaymentGateway, LLMClient, TelegramClient).",
		Tags: []string{"architecture", "adapters"},
	},
	"SCH-GO-004": {
		ID: "SCH-GO-004", Title: "time.Now() used in business code", Severity: findings.Major, Type: findings.TypeConvention,
		Why:  "CONVENTIONS.md §2: time comes from the clock interface so periods and expiries are testable.",
		Fix:  "Inject clock.Clock and call c.clock.Now(); update tests to use clock.NewFake.",
		Tags: []string{"testability", "time"},
	},
	"SCH-GO-005": {
		ID: "SCH-GO-005", Title: "context.Context is not the first parameter", Severity: findings.Major, Type: findings.TypeConvention,
		Why:  "CONVENTIONS.md §2: context.Context is the first parameter of every service and repository method.",
		Fix:  "Move context.Context to the first parameter position.",
		Tags: []string{"convention"},
	},
	"SCH-GO-006": {
		ID: "SCH-GO-006", Title: "Global mutable state or init() wiring", Severity: findings.Major, Type: findings.TypeConvention,
		Why:  "CONVENTIONS.md §2: no global mutable state and no init() wiring; dependencies are injected in the internal/app composition root.",
		Fix:  "Pass the dependency through a constructor and wire it in the composition root.",
		Tags: []string{"testability", "architecture"},
	},
	"SCH-GO-007": {
		ID: "SCH-GO-007", Title: "Controller or handler touches the database", Severity: findings.Critical, Type: findings.TypeConvention,
		Why:  "CONVENTIONS.md §3: controllers parse input, call one service method and format output; they must not touch the DB.",
		Fix:  "Move the query into the module's repository and call it through the module's service.",
		Tags: []string{"architecture", "layering"},
	},
	"SCH-GO-008": {
		ID: "SCH-GO-008", Title: "Error ignored or returned without context", Severity: findings.Major, Type: findings.TypeBug,
		Why:  "CONVENTIONS.md §2: never ignore errors; wrap with context using fmt.Errorf(\"...: %w\", err).",
		Fix:  "Return or handle the error, wrapping it with the operation that failed.",
		Tags: []string{"errors"},
	},
	"SCH-GO-009": {
		ID: "SCH-GO-009", Title: "panic outside startup", Severity: findings.Major, Type: findings.TypeBug,
		Why:  "CONVENTIONS.md §2: no panic outside startup; a panic in a request path takes down the process.",
		Fix:  "Return an apperrors value and let the HTTP layer render it.",
		Tags: []string{"errors", "reliability"},
	},
	"SCH-GO-010": {
		ID: "SCH-GO-010", Title: "Subscription status assigned outside billing", Severity: findings.Blocker, Type: findings.TypeBug,
		Why:  "ARCHITECTURE.md §8.1 and CONVENTIONS.md §6: only billing.Service changes subscriptions.status, always with an event row.",
		Fix:  "Call billing.Service (Activate/Renew/Cancel/Expire) instead of assigning the status.",
		Tags: []string{"billing", "access-control"},
	},

	// -------------------------------------------------------- money and payments
	"SCH-PAY-001": {
		ID: "SCH-PAY-001", Title: "Money represented as a float", Severity: findings.Blocker, Type: findings.TypeBug,
		Why:  "ARCHITECTURE.md §7 and CONVENTIONS.md §4: money is amount_minor BIGINT plus currency, never a float.",
		Fix:  "Use kernel/money (or int64 minor units) and format at the presentation layer.",
		Tags: []string{"payments", "money"},
	},
	"SCH-PAY-002": {
		ID: "SCH-PAY-002", Title: "Webhook body read before signature verification", Severity: findings.Blocker, Type: findings.TypeVulnerability,
		Why:  "CONVENTIONS.md §7: verify the signature first, then persist the raw event, then enqueue.",
		Fix:  "Verify via the gateway adapter's VerifyWebhook (or the signature middleware) before inspecting body fields.",
		Tags: []string{"payments", "security"},
	},
	"SCH-PAY-003": {
		ID: "SCH-PAY-003", Title: "Payment activation without amount verification", Severity: findings.Blocker, Type: findings.TypeVulnerability,
		Why:  "ARCHITECTURE.md §8.3: verify amount and currency against the order before activating anything.",
		Fix:  "Compare the webhook amount_minor and currency with the order before calling billing.Activate.",
		Tags: []string{"payments", "security"},
	},
	"SCH-PAY-005": {
		ID: "SCH-PAY-005", Title: "Card data or raw payment payload logged", Severity: findings.Blocker, Type: findings.TypeVulnerability,
		Why:  "CONVENTIONS.md §7 and §13: never store card numbers or CVV, never log raw payment payloads.",
		Fix:  "Log the provider reference and status only; store raw payloads in the DB, not in logs.",
		Tags: []string{"payments", "privacy"},
	},

	// ----------------------------------------------------------------- database
	"SCH-DB-001": {
		ID: "SCH-DB-001", Title: "Migration missing a matching .down.sql", Severity: findings.Major, Type: findings.TypeConvention,
		Why:  "CONVENTIONS.md §4: every migration is NNNNNN_description.up.sql with a working .down.sql.",
		Fix:  "Add the reverse migration so a deploy can be rolled back.",
		Tags: []string{"database"},
	},
	"SCH-DB-004": {
		ID: "SCH-DB-004", Title: "Foreign key without index or ON DELETE", Severity: findings.Major, Type: findings.TypeConvention,
		Why:  "ARCHITECTURE.md §7: every FK is indexed and has an explicit ON DELETE.",
		Fix:  "Add CREATE INDEX on the FK column and state ON DELETE explicitly (default RESTRICT).",
		Tags: []string{"database", "performance"},
	},
	"SCH-DB-006": {
		ID: "SCH-DB-006", Title: "Money column is not amount_minor BIGINT + currency", Severity: findings.Critical, Type: findings.TypeBug,
		Why:  "CONVENTIONS.md §4: money is amount_minor BIGINT with a separate currency column.",
		Fix:  "Rename to amount_minor, use BIGINT, and add a currency column with a CHECK constraint.",
		Tags: []string{"database", "money"},
	},
	"SCH-DB-007": {
		ID: "SCH-DB-007", Title: "Destructive migration without a safety annotation", Severity: findings.Critical, Type: findings.TypeSecurityHotspot,
		Why:  "CONVENTIONS.md §4: destructive changes need a PR note and a data-safety check.",
		Fix:  "Add `-- safe: <reason>` explaining why the data loss is intended and recoverable.",
		Tags: []string{"database", "data-safety"},
	},

	// -------------------------------------------------------------------- Khmer
	"SCH-KM-001": {
		ID: "SCH-KM-001", Title: "Text sliced or measured by bytes or runes", Severity: findings.Major, Type: findings.TypeBug,
		Why:  "CONVENTIONS.md §10: never truncate, reverse or index Khmer text by bytes or runes; use grapheme-aware helpers.",
		Fix:  "Use kernel/khmer (Truncate, CountGraphemes) or @scholarbot/utils on the frontend.",
		Tags: []string{"khmer", "unicode"},
	},
	"SCH-KM-002": {
		ID: "SCH-KM-002", Title: "Khmer text stored or hashed without NFC normalization", Severity: findings.Major, Type: findings.TypeBug,
		Why:  "CONVENTIONS.md §10: normalize to NFC before storing or hashing.",
		Fix:  "Call khmer.Normalize before persisting or hashing the text.",
		Tags: []string{"khmer", "unicode"},
	},
	"SCH-KM-005": {
		ID: "SCH-KM-005", Title: "CSS breaks Khmer typography", Severity: findings.Minor, Type: findings.TypeConvention,
		Why:  "CONVENTIONS.md §10 and FRONTEND_ARCHITECTURE.md §7: no letter-spacing, no uppercase, line-height at least 1.6.",
		Fix:  "Remove letter-spacing/uppercase on Khmer text and raise the line height to at least 1.6.",
		Tags: []string{"khmer", "css"},
	},
	"SCH-KM-006": {
		ID: "SCH-KM-006", Title: "Telegram message not split under the 4096 limit", Severity: findings.Major, Type: findings.TypeBug,
		Why:  "CONVENTIONS.md §8: keep messages under 4096 characters and split intelligently.",
		Fix:  "Use telegram.SplitMessage (which splits on grapheme boundaries) instead of sending raw long text.",
		Tags: []string{"telegram", "khmer"},
	},

	// ----------------------------------------------------------------- frontend
	"SCH-TS-001": {
		ID: "SCH-TS-001", Title: "@base-ui/react imported directly in an app", Severity: findings.Major, Type: findings.TypeConvention,
		Why:  "FRONTEND_ARCHITECTURE.md §5: apps import wrapped components from @scholarbot/ui, never Base UI directly.",
		Fix:  "Import the wrapper from @scholarbot/ui; add a wrapper there if the component is missing.",
		Tags: []string{"frontend", "design-system"},
	},
	"SCH-TS-002": {
		ID: "SCH-TS-002", Title: "'use client' in a page or layout", Severity: findings.Major, Type: findings.TypeConvention,
		Why:  "FRONTEND_ARCHITECTURE.md §4: routes stay server components; push the client boundary down.",
		Fix:  "Extract the interactive part into a client component under features/*/components/.",
		Tags: []string{"frontend", "rendering"},
	},
	"SCH-TS-003": {
		ID: "SCH-TS-003", Title: "Raw fetch in a component", Severity: findings.Major, Type: findings.TypeConvention,
		Why:  "FRONTEND_ARCHITECTURE.md §4: no raw fetch in components; always go through api-client.",
		Fix:  "Call @scholarbot/api-client (or a Server Action / server query) instead.",
		Tags: []string{"frontend", "data"},
	},
	"SCH-TS-005": {
		ID: "SCH-TS-005", Title: "Token stored in localStorage or sessionStorage", Severity: findings.Blocker, Type: findings.TypeVulnerability,
		Why:  "FRONTEND_ARCHITECTURE.md §6: never store tokens in localStorage; keep the Mini App token in memory, browsers in an httpOnly cookie.",
		Fix:  "Remove the storage write; hold the token in a module variable or rely on the session cookie.",
		Tags: []string{"frontend", "auth", "security"},
	},
	"SCH-TS-007": {
		ID: "SCH-TS-007", Title: "Raw HTML rendered without sanitization", Severity: findings.Critical, Type: findings.TypeVulnerability,
		Why:  "FRONTEND_ARCHITECTURE.md §13: sanitize any rendered Markdown; never inject backend HTML.",
		Fix:  "Render through @scholarbot/ui Markdown (react-markdown + rehype-sanitize) or remove the HTML injection.",
		Tags: []string{"frontend", "xss"},
	},
	"SCH-TS-009": {
		ID: "SCH-TS-009", Title: "Payment success inferred from a redirect or query param", Severity: findings.Blocker, Type: findings.TypeBug,
		Why:  "FRONTEND_ARCHITECTURE.md §9.3: success is only what the backend reports, never a redirect or return URL.",
		Fix:  "Poll GET /orders/{id} and treat only status=paid as success.",
		Tags: []string{"frontend", "payments"},
	},
	"SCH-TS-010": {
		ID: "SCH-TS-010", Title: "Plan logic instead of entitlements", Severity: findings.Major, Type: findings.TypeConvention,
		Why:  "CONVENTIONS.md §6: check access with entitlements (Can/Limit), never plan.code comparisons.",
		Fix:  "Read the entitlement set from GET /me/entitlements and branch on the capability key.",
		Tags: []string{"frontend", "billing"},
	},

	// ------------------------------------------------------- repository hygiene
	"SCH-REPO-001": {
		ID: "SCH-REPO-001", Title: "Environment variable missing from .env.example", Severity: findings.Major, Type: findings.TypeConvention,
		Why:  "CONVENTIONS.md §16: .env.example documents every key without values.",
		Fix:  "Add the variable and a comment to .env.example.",
		Tags: []string{"config"},
	},
	"SCH-REPO-004": {
		ID: "SCH-REPO-004", Title: "i18n key present in one locale but not the other", Severity: findings.Minor, Type: findings.TypeConvention,
		Why:  "CONVENTIONS.md §8: all user-facing text comes from i18n catalogs, and Khmer is the default locale.",
		Fix:  "Add the missing key to both km and en.",
		Tags: []string{"i18n"},
	},
	"SCH-REPO-900": {
		ID: "SCH-REPO-900", Title: "Invalid suppression", Severity: findings.Major, Type: findings.TypeConvention,
		Why:  "CODE_SCAN.md §9: a suppression without a reason, or past its expiry, becomes a finding.",
		Fix:  "Add a reason (and an expiry) or delete the suppression directive.",
		Tags: []string{"process"},
	},
}

// Get returns a rule by ID.
func Get(id string) (Rule, bool) {
	rule, ok := catalog[id]
	return rule, ok
}

// All returns every rule, sorted by ID.
func All() []Rule {
	out := make([]Rule, 0, len(catalog))
	for _, rule := range catalog {
		out = append(out, rule)
	}
	// Insertion sort: the catalog is small and this avoids an extra import.
	for i := 1; i < len(out); i++ {
		for j := i; j > 0 && out[j].ID < out[j-1].ID; j-- {
			out[j], out[j-1] = out[j-1], out[j]
		}
	}
	return out
}

// NewFinding builds a finding carrying this rule's metadata.
func (r Rule) NewFinding(file string, line int, message string) findings.Finding {
	finding := findings.Finding{
		RuleID:     r.ID,
		Title:      r.Title,
		Severity:   r.Severity,
		Type:       r.Type,
		Confidence: findings.High,
		Layer:      findings.LayerL2,
		File:       file,
		StartLine:  line,
		Message:    message,
		Why:        r.Why,
		Suggestion: r.Fix,
		Tags:       r.Tags,
		Source:     "gorules",
	}
	finding.ComputeFingerprint()
	return finding
}
