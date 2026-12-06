package authz

import (
	"regexp"
	"testing"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// Expectations come from the role matrix in ROLES_PERMISSIONS.md §5.
func TestRoleMatrix(t *testing.T) {
	cases := []struct {
		role    string
		allowed []Permission
		denied  []Permission
	}{
		{
			role:    RoleStudent,
			allowed: []Permission{ProfileReadOwn, TutorAsk, OrderCreateOwn, DataExportOwn, DataDeleteOwn, ProgressReadOwn, ProgressUpdateOwn},
			denied:  []Permission{DashboardRead, LessonReadAny, UserRead, OrderReadAny, RefundCreate, AuditRead},
		},
		{
			role:    RoleSupport,
			allowed: []Permission{TutorAsk, DashboardRead, LessonReadAny, UserRead, UserSuspend, ConversationReadAny, SubscriptionReadAny, OrderReadAny, PaymentRead, SubscriptionCancelAny},
			denied:  []Permission{DataExportOwn, LessonUpdate, LessonPublish, UserReadPII, RefundCreate, SubscriptionGrant, RoleAssign, AuditRead},
		},
		{
			role:    RoleContentEditor,
			allowed: []Permission{TutorAsk, LessonReadAny, LessonCreate, LessonUpdate, LessonReview, LessonPublish, LessonUnpublish, IngestionRead, IngestionRun, PostCreate, PostSchedule},
			denied:  []Permission{LessonDelete, CatalogManage, UserRead, OrderReadAny, PostPublish, RefundCreate},
		},
		{
			role:    RoleAdmin,
			allowed: []Permission{LessonDelete, CatalogManage, UserReadPII, UserDelete, RefundCreate, SubscriptionGrant, PlanManage, BroadcastSend, PromptPublish, RoleRead, RoleAssign, AuditRead, WebhookInspect},
			denied:  []Permission{DataExportOwn, RefundApprove, RoleAssignAdmin},
		},
		{
			role:    RoleOwner,
			allowed: []Permission{RefundApprove, RoleAssign, RoleAssignAdmin, UserReadPII, AuditRead},
			denied:  []Permission{DataExportOwn, DataDeleteOwn},
		},
	}

	for _, tc := range cases {
		t.Run(tc.role, func(t *testing.T) {
			set := PermissionsFor([]string{tc.role})
			for _, p := range tc.allowed {
				if !set.Has(p) {
					t.Errorf("%s should have %s", tc.role, p)
				}
			}
			for _, p := range tc.denied {
				if set.Has(p) {
					t.Errorf("%s must not have %s", tc.role, p)
				}
			}
		})
	}
}

func TestPermissionsAreUnionOfRoles(t *testing.T) {
	set := PermissionsFor([]string{RoleSupport, RoleContentEditor})

	if !set.Has(UserRead) || !set.Has(LessonPublish) {
		t.Fatal("support + content_editor should hold both roles' permissions")
	}
}

func TestUnknownRoleGrantsNothing(t *testing.T) {
	if set := PermissionsFor([]string{"superuser"}); len(set) != 0 {
		t.Fatalf("unknown role granted %d permissions", len(set))
	}
}

func TestBundlesOnlyUseCatalogPermissions(t *testing.T) {
	known := map[Permission]bool{}
	format := regexp.MustCompile(`^[a-z_]+:[a-z_]+(:own|:any|:pii|:admin)?$`)
	for _, def := range Catalog() {
		if known[def.Code] {
			t.Errorf("duplicate catalog entry %s", def.Code)
		}
		if !format.MatchString(string(def.Code)) {
			t.Errorf("%s does not follow resource:action[:scope]", def.Code)
		}
		known[def.Code] = true
	}
	for role, perms := range Bundles() {
		for _, p := range perms {
			if !known[p] {
				t.Errorf("role %s grants %s, which is not in the catalog", role, p)
			}
		}
	}
}

func TestRequireDeniesWithForbidden(t *testing.T) {
	set := PermissionsFor([]string{RoleStudent})

	if err := set.Require(TutorAsk); err != nil {
		t.Fatalf("student should be allowed tutor:ask: %v", err)
	}
	err := set.Require(RefundCreate)
	if !apperrors.Is(err, apperrors.CodeForbidden) {
		t.Fatalf("want forbidden, got %v", err)
	}
}
