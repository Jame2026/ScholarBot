package admin

import "strconv"

const timestampLayout = "2006-01-02T15:04:05Z07:00"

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

// ToAuditLogResources shapes audit rows for the API.
func ToAuditLogResources(entries []AuditLog) []AuditLogResource {
	out := make([]AuditLogResource, 0, len(entries))
	for _, entry := range entries {
		out = append(out, AuditLogResource{
			ID:          strconv.FormatInt(entry.ID, 10),
			Action:      entry.Action,
			SubjectType: entry.SubjectType,
			SubjectID:   entry.SubjectID,
			CreatedAt:   entry.CreatedAt.UTC().Format(timestampLayout),
		})
	}
	return out
}

// RefundRequest is the staff refund payload.
type RefundRequest struct {
	AmountMinor int64  `json:"amount_minor" binding:"required"`
	Reason      string `json:"reason" binding:"required"`
}

// SubscriptionActionRequest is the manual activation/cancellation payload.
type SubscriptionActionRequest struct {
	Reason string `json:"reason" binding:"required"`
}

// LessonReviewRequest is the content review payload.
type LessonReviewRequest struct {
	Publish bool   `json:"publish"`
	Reason  string `json:"reason" binding:"required"`
}

// UserRoleRequest changes a role.
type UserRoleRequest struct {
	Role   string `json:"role" binding:"required"`
	Reason string `json:"reason" binding:"required"`
}

// UserStatusRequest blocks or unblocks an account.
type UserStatusRequest struct {
	Status string `json:"status" binding:"required"`
	Reason string `json:"reason" binding:"required"`
}

func formatID(id int64) string { return strconv.FormatInt(id, 10) }

