package resources

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/Jame2026/ScholarBot/internal/modules/ingestion"
)

func TestIngestionRunResourceUsesSnakeCaseFields(t *testing.T) {
	started := time.Date(2026, 12, 6, 8, 0, 0, 0, time.UTC)
	finished := started.Add(14 * time.Second)
	summary := "one file skipped"
	run := ingestion.Run{ID: 7, StartedAt: started, FinishedAt: &finished, Status: "partial",
		DocumentsSeen: 3, Created: 1, Updated: 1, Skipped: 1, ErrorSummary: &summary}

	raw, err := json.Marshal(ToIngestionRunResource(run))
	if err != nil {
		t.Fatal(err)
	}
	got := string(raw)
	for _, want := range []string{
		`"id":"7"`, `"status":"partial"`, `"documents_seen":3`, `"created":1`, `"updated":1`,
		`"unchanged":0`, `"skipped":1`, `"error_summary":"one file skipped"`,
		`"started_at":"2026-12-06T08:00:00Z"`, `"finished_at":"2026-12-06T08:00:14Z"`, `"duration_ms":14000`,
	} {
		if !strings.Contains(got, want) {
			t.Errorf("missing %s in %s", want, got)
		}
	}
	if strings.Contains(got, `"DocumentsSeen"`) {
		t.Errorf("leaked Go field names: %s", got)
	}
}

func TestIngestionRunResourceStillRunning(t *testing.T) {
	res := ToIngestionRunResource(ingestion.Run{ID: 1, StartedAt: time.Now(), Status: "running"})
	if res.FinishedAt != nil || res.DurationMS != nil {
		t.Fatalf("running run should have no finish or duration: %+v", res)
	}
}

func TestIngestionRunItemResource(t *testing.T) {
	doc := int64(4)
	msg := "not a .docx"
	got := ToIngestionRunItemResources([]ingestion.RunItem{{ID: 2, SourceDocumentID: &doc, Status: "skipped", Message: &msg}})
	if len(got) != 1 || got[0].ID != "2" || got[0].SourceDocumentID == nil || *got[0].SourceDocumentID != "4" ||
		got[0].Status != "skipped" || got[0].Message == nil || *got[0].Message != msg {
		t.Fatalf("unexpected item: %+v", got)
	}
}
