package resources

import (
	"encoding/json"

	"github.com/Jame2026/ScholarBot/internal/modules/admin"
)

// AuditLogResource is the API shape of an audit entry.
type AuditLogResource struct {
	ID            string         `json:"id"`
	ActorPublicID *string        `json:"actor_public_id"`
	Action        string         `json:"action"`
	SubjectType   string         `json:"subject_type"`
	SubjectID     string         `json:"subject_id"`
	Metadata      map[string]any `json:"metadata"`
	CreatedAt     string         `json:"created_at"`
}

// OverviewResource is the dashboard payload. Each counter comes from the module
// that owns it, so the admin module never reads another module's tables.
type OverviewResource struct {
	Users         OverviewUsersResource    `json:"users"`
	Subscriptions map[string]int64         `json:"subscriptions"`
	Payments      OverviewPaymentsResource `json:"payments"`
	Catalog       OverviewCatalogResource  `json:"catalog"`
	AI            OverviewAIResource       `json:"ai"`
	RecentLogs    []AuditLogResource       `json:"recent_audit_logs"`
}

// OverviewUsersResource holds the user counters.
type OverviewUsersResource struct {
	Total    int64 `json:"total"`
	Students int64 `json:"students"`
	Admins   int64 `json:"admins"`
}

// OverviewPaymentsResource holds the payment counters.
type OverviewPaymentsResource struct {
	PaidOrders      int64 `json:"paid_orders"`
	AwaitingPayment int64 `json:"awaiting_payment_orders"`
	ExpiredOrders   int64 `json:"expired_orders"`
}

// OverviewCatalogResource holds the content counters.
type OverviewCatalogResource struct {
	PublishedLessons int64 `json:"published_lessons"`
	DraftLessons     int64 `json:"draft_lessons"`
}

// OverviewAIResource holds the tutor counters.
type OverviewAIResource struct {
	RequestsToday int64 `json:"requests_today"`
	FailedToday   int64 `json:"failed_today"`
}

// ToOverviewResource shapes the dashboard summary.
func ToOverviewResource(overview admin.Overview) OverviewResource {
	return OverviewResource{
		Users: OverviewUsersResource{
			Total:    overview.Users.Total,
			Students: overview.Users.Students,
			Admins:   overview.Users.Admins,
		},
		Subscriptions: overview.Subscriptions,
		Payments: OverviewPaymentsResource{
			PaidOrders:      overview.Payments.PaidOrders,
			AwaitingPayment: overview.Payments.AwaitingPayment,
			ExpiredOrders:   overview.Payments.ExpiredOrders,
		},
		Catalog: OverviewCatalogResource{
			PublishedLessons: overview.Catalog.PublishedLessons,
			DraftLessons:     overview.Catalog.DraftLessons,
		},
		AI: OverviewAIResource{
			RequestsToday: overview.AI.RequestsToday,
			FailedToday:   overview.AI.FailedToday,
		},
		RecentLogs: ToAuditLogResources(overview.RecentLogs),
	}
}

// ToAuditLogResources shapes audit rows for the API. The stored metadata is a
// JSON blob, so it is decoded here rather than leaking a string into the payload.
func ToAuditLogResources(entries []admin.AuditLog) []AuditLogResource {
	out := make([]AuditLogResource, 0, len(entries))
	for _, entry := range entries {
		metadata := map[string]any{}
		if entry.Metadata != "" {
			// A malformed blob must not break the audit listing; an empty object is
			// still a faithful "metadata unavailable" signal.
			_ = json.Unmarshal([]byte(entry.Metadata), &metadata)
		}
		out = append(out, AuditLogResource{
			ID:          itoa(entry.ID),
			Action:      entry.Action,
			SubjectType: entry.SubjectType,
			SubjectID:   entry.SubjectID,
			Metadata:    metadata,
			CreatedAt:   formatTime(entry.CreatedAt),
		})
	}
	return out
}
