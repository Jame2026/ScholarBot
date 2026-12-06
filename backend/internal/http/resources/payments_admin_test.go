package resources

import (
	"testing"
	"time"

	"github.com/Jame2026/ScholarBot/internal/modules/payments"
)

func TestAdminOrderSummaryCarriesCreatedAt(t *testing.T) {
	created := time.Date(2026, 12, 1, 9, 30, 0, 0, time.UTC)
	got := ToAdminOrderSummaryResources([]payments.Order{{
		PublicID: "01ORD", Status: "paid", Currency: "USD", AmountMinor: 300,
		ExpiresAt: created.Add(time.Hour), CreatedAt: created,
	}})
	if len(got) != 1 {
		t.Fatalf("want 1 order, got %d", len(got))
	}
	o := got[0]
	if o.OrderPublicID != "01ORD" || o.Status != "paid" || o.AmountMinor != 300 ||
		o.CreatedAt != "2026-12-01T09:30:00Z" || o.ExpiresAt != "2026-12-01T10:30:00Z" {
		t.Fatalf("unexpected summary: %+v", o)
	}
}
