// Package authz is the permission catalog and the default role bundles
// (ROLES_PERMISSIONS.md). Code checks permissions, never role names.
package authz

import (
	"sort"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// Permission is a `resource:action[:scope]` code.
type Permission string

// Role codes. These are the system roles; their bundles below are the only
// source of their permissions (the database stores membership only).
const (
	RoleStudent       = "student"
	RoleSupport       = "support"
	RoleContentEditor = "content_editor"
	RoleAdmin         = "admin"
	RoleOwner         = "owner"
)

// Student (own data, plus entitlement-controlled features).
const (
	ProfileReadOwn        Permission = "profile:read:own"
	ProfileUpdateOwn      Permission = "profile:update:own"
	LessonRead            Permission = "lesson:read"
	TutorAsk              Permission = "tutor:ask"
	ConversationReadOwn   Permission = "conversation:read:own"
	FeedbackCreate        Permission = "feedback:create"
	SubscriptionReadOwn   Permission = "subscription:read:own"
	OrderCreateOwn        Permission = "order:create:own"
	OrderReadOwn          Permission = "order:read:own"
	SubscriptionCancelOwn Permission = "subscription:cancel:own"
	DataExportOwn         Permission = "data:export:own"
	DataDeleteOwn         Permission = "data:delete:own"
	ProgressReadOwn       Permission = "progress:read:own"
	ProgressUpdateOwn     Permission = "progress:update:own"
)

// Content and ingestion.
const (
	LessonReadAny   Permission = "lesson:read:any"
	LessonCreate    Permission = "lesson:create"
	LessonUpdate    Permission = "lesson:update"
	LessonReview    Permission = "lesson:review"
	LessonPublish   Permission = "lesson:publish"
	LessonUnpublish Permission = "lesson:unpublish"
	LessonDelete    Permission = "lesson:delete"
	IngestionRead   Permission = "ingestion:read"
	IngestionRun    Permission = "ingestion:run"
	CatalogManage   Permission = "catalog:manage"
)

// Users and support.
const (
	UserRead            Permission = "user:read"
	UserReadPII         Permission = "user:read:pii"
	UserUpdate          Permission = "user:update"
	UserSuspend         Permission = "user:suspend"
	UserUnsuspend       Permission = "user:unsuspend"
	UserExport          Permission = "user:export"
	UserDelete          Permission = "user:delete"
	ConversationReadAny Permission = "conversation:read:any"
)

// Billing and payments.
const (
	SubscriptionReadAny   Permission = "subscription:read:any"
	SubscriptionGrant     Permission = "subscription:grant"
	SubscriptionCancelAny Permission = "subscription:cancel:any"
	PlanManage            Permission = "plan:manage"
	CouponManage          Permission = "coupon:manage"
	OrderReadAny          Permission = "order:read:any"
	PaymentRead           Permission = "payment:read"
	RefundCreate          Permission = "refund:create"
	RefundApprove         Permission = "refund:approve"
	ReconciliationRun     Permission = "reconciliation:run"
)

// Telegram and communication.
const (
	ChannelManage Permission = "channel:manage"
	PostCreate    Permission = "post:create"
	PostSchedule  Permission = "post:schedule"
	PostPublish   Permission = "post:publish"
	BroadcastSend Permission = "broadcast:send"
)

// AI operations.
const (
	AIUsageRead         Permission = "ai_usage:read"
	PromptRead          Permission = "prompt:read"
	PromptManage        Permission = "prompt:manage"
	PromptPublish       Permission = "prompt:publish"
	EvalRun             Permission = "eval:run"
	ModelSettingsManage Permission = "model_settings:manage"
)

// Platform administration.
const (
	DashboardRead     Permission = "dashboard:read"
	RoleRead          Permission = "role:read"
	RoleAssign        Permission = "role:assign"
	RoleAssignAdmin   Permission = "role:assign:admin"
	AuditRead         Permission = "audit:read"
	FeatureFlagManage Permission = "feature_flag:manage"
	SettingsManage    Permission = "settings:manage"
	WebhookInspect    Permission = "webhook:inspect"
)

// Definition describes one catalog entry. Sensitive permissions need a reason
// and write an audit_logs row.
type Definition struct {
	Code        Permission
	Description string
	Sensitive   bool
}

var catalog = []Definition{
	{ProfileReadOwn, "View own profile, grade, language", false},
	{ProfileUpdateOwn, "Update own profile, grade, language", false},
	{LessonRead, "Read published lessons", false},
	{TutorAsk, "Ask the AI tutor", false},
	{ConversationReadOwn, "See own chat history", false},
	{FeedbackCreate, "Rate tutor answers", false},
	{SubscriptionReadOwn, "See own plan and renewal", false},
	{OrderCreateOwn, "Start or cancel own checkout", false},
	{OrderReadOwn, "View own orders", false},
	{SubscriptionCancelOwn, "Cancel own subscription", false},
	{DataExportOwn, "Request own data export", false},
	{DataDeleteOwn, "Request own data deletion", false},
	{ProgressReadOwn, "See own lesson progress", false},
	{ProgressUpdateOwn, "Record own lesson opened or done", false},

	{LessonReadAny, "Read drafts and published lessons", false},
	{LessonCreate, "Create lesson content", false},
	{LessonUpdate, "Edit lesson content", false},
	{LessonReview, "Approve or reject a draft", false},
	{LessonPublish, "Make a lesson live", false},
	{LessonUnpublish, "Hide a live lesson", false},
	{LessonDelete, "Delete a lesson", false},
	{IngestionRead, "View ingestion runs and skipped documents", false},
	{IngestionRun, "Start or retry an ingestion run", false},
	{CatalogManage, "Edit grades, subjects, curricula", false},

	{UserRead, "See user records with personal fields masked", false},
	{UserReadPII, "See unmasked personal data", true},
	{UserUpdate, "Edit user profile fields", false},
	{UserSuspend, "Block a user", false},
	{UserUnsuspend, "Restore a blocked user", false},
	{UserExport, "Export a user's data (privacy request)", true},
	{UserDelete, "Delete a user's data (privacy request)", true},
	{ConversationReadAny, "Read a student's AI conversation (break-glass)", true},

	{SubscriptionReadAny, "View subscriptions and events", false},
	{SubscriptionGrant, "Manually activate or extend a subscription", true},
	{SubscriptionCancelAny, "Cancel a subscription on behalf of a user", true},
	{PlanManage, "Create and edit plans, prices, entitlements", false},
	{CouponManage, "Create and edit coupons", false},
	{OrderReadAny, "View any order", false},
	{PaymentRead, "View payments", false},
	{RefundCreate, "Issue a refund", true},
	{RefundApprove, "Approve a refund above the threshold", true},
	{ReconciliationRun, "Trigger payment reconciliation", false},

	{ChannelManage, "Configure channels and access rules", false},
	{PostCreate, "Draft channel posts and view the post queue", false},
	{PostSchedule, "Schedule channel posts", false},
	{PostPublish, "Publish a channel post immediately", false},
	{BroadcastSend, "Mass message users", true},

	{AIUsageRead, "View AI usage, cost, latency, feedback", false},
	{PromptRead, "View prompts and versions", false},
	{PromptManage, "Change prompts", false},
	{PromptPublish, "Release prompts", false},
	{EvalRun, "Run the Khmer evaluation set", false},
	{ModelSettingsManage, "Change provider, model, limits", false},

	{DashboardRead, "View the staff dashboard overview", false},
	{RoleRead, "See roles and who holds them", false},
	{RoleAssign, "Grant or revoke non-admin roles", true},
	{RoleAssignAdmin, "Grant or revoke the admin and owner roles", true},
	{AuditRead, "View the audit log", false},
	{FeatureFlagManage, "Toggle features", false},
	{SettingsManage, "Change system settings", false},
	{WebhookInspect, "View raw webhook events (secrets redacted)", false},
}

// ownData is held by every human role.
var ownData = []Permission{
	ProfileReadOwn, ProfileUpdateOwn, LessonRead, TutorAsk, ConversationReadOwn,
	FeedbackCreate, SubscriptionReadOwn, OrderCreateOwn, OrderReadOwn, SubscriptionCancelOwn,
	ProgressReadOwn, ProgressUpdateOwn,
}

// Support omits subscription:grant and refund:create until the spec's [TBD]
// caps (days, amount) exist.
var bundles = map[string][]Permission{
	RoleStudent: with(ownData, DataExportOwn, DataDeleteOwn),
	RoleSupport: with(ownData,
		DashboardRead, LessonReadAny,
		UserRead, UserUpdate, UserSuspend, UserUnsuspend, ConversationReadAny,
		SubscriptionReadAny, OrderReadAny, PaymentRead, SubscriptionCancelAny,
	),
	RoleContentEditor: with(ownData,
		DashboardRead, LessonReadAny, LessonCreate, LessonUpdate, LessonReview,
		LessonPublish, LessonUnpublish, IngestionRead, IngestionRun, PostCreate, PostSchedule,
	),
	RoleAdmin: allExcept(DataExportOwn, DataDeleteOwn, RefundApprove, RoleAssignAdmin),
	RoleOwner: allExcept(DataExportOwn, DataDeleteOwn),
}

func with(base []Permission, extra ...Permission) []Permission {
	out := make([]Permission, 0, len(base)+len(extra))
	out = append(out, base...)
	return append(out, extra...)
}

func allExcept(excluded ...Permission) []Permission {
	skip := make(map[Permission]bool, len(excluded))
	for _, p := range excluded {
		skip[p] = true
	}
	out := make([]Permission, 0, len(catalog))
	for _, def := range catalog {
		if !skip[def.Code] {
			out = append(out, def.Code)
		}
	}
	return out
}

// Catalog returns every known permission.
func Catalog() []Definition {
	return append([]Definition(nil), catalog...)
}

// Bundles returns the system roles and their permissions.
func Bundles() map[string][]Permission {
	out := make(map[string][]Permission, len(bundles))
	for role, perms := range bundles {
		out[role] = append([]Permission(nil), perms...)
	}
	return out
}

// IsSystemRole reports whether code is one of the roles defined above.
func IsSystemRole(code string) bool {
	_, ok := bundles[code]
	return ok
}

// IsPrivilegedRole reports whether granting code requires role:assign:admin.
func IsPrivilegedRole(code string) bool {
	return code == RoleAdmin || code == RoleOwner
}

// IsBaseRole reports whether code is the role every user holds and keeps.
func IsBaseRole(code string) bool { return code == RoleStudent }

// MustKeepOne reports whether the last holder of code may not lose it, so the
// platform is never left without an owner.
func MustKeepOne(code string) bool { return code == RoleOwner }

// PermissionsFor is the union of the default bundles of roles. Unknown roles
// grant nothing.
func PermissionsFor(roles []string) Set {
	set := Set{}
	for _, role := range roles {
		for _, p := range bundles[role] {
			set[p] = struct{}{}
		}
	}
	return set
}

// Set is a resolved permission set.
type Set map[Permission]struct{}

// NewSet builds a set from permission codes.
func NewSet(codes ...string) Set {
	set := make(Set, len(codes))
	for _, code := range codes {
		set[Permission(code)] = struct{}{}
	}
	return set
}

// Has reports whether p is in the set.
func (s Set) Has(p Permission) bool {
	_, ok := s[p]
	return ok
}

// Require returns a forbidden error when p is missing.
func (s Set) Require(p Permission) error {
	if s.Has(p) {
		return nil
	}
	return apperrors.Forbidden("missing permission %s", p).WithDetail("permission", string(p))
}

// Codes returns the set as sorted strings.
func (s Set) Codes() []string {
	out := make([]string, 0, len(s))
	for p := range s {
		out = append(out, string(p))
	}
	sort.Strings(out)
	return out
}
