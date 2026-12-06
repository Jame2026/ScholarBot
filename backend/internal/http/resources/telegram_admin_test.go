package resources

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/Jame2026/ScholarBot/internal/modules/telegram"
)

func TestChannelPostResourceUsesSnakeCaseFields(t *testing.T) {
	at := time.Date(2026, 12, 6, 7, 0, 0, 0, time.UTC)
	raw, err := json.Marshal(ToChannelPostResources([]telegram.ChannelPost{{
		ID: 3, Kind: "daily_question", BodyKm: "សួស្តី", ScheduledAt: at, Status: "scheduled", CreatedAt: at,
	}}))
	if err != nil {
		t.Fatal(err)
	}
	got := string(raw)
	for _, want := range []string{`"id":"3"`, `"kind":"daily_question"`, `"body_km":"សួស្តី"`,
		`"scheduled_at":"2026-12-06T07:00:00Z"`, `"sent_at":null`, `"status":"scheduled"`} {
		if !strings.Contains(got, want) {
			t.Errorf("missing %s in %s", want, got)
		}
	}
}
