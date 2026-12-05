package khmer

import (
	"strings"
	"testing"
	"unicode/utf8"
)

const sample = "ជំពូកទី១៖ សេចក្តីផ្តើម។ មេរៀននេះពន្យល់អំពីគីមីវិទ្យា។ សិស្សត្រូវអានដោយយកចិត្តទុកដាក់៕"

func TestNormalizeRejectsInvalidUTF8(t *testing.T) {
	t.Parallel()

	if _, err := Normalize(string([]byte{0xff, 0xfe})); err == nil {
		t.Fatal("expected an error for invalid UTF-8")
	}
	got, err := Normalize("ក")
	if err != nil {
		t.Fatalf("Normalize() error = %v", err)
	}
	if got != "ក" {
		t.Fatalf("Normalize() = %q", got)
	}
}

func TestGraphemeCountingGroupsSubscripts(t *testing.T) {
	t.Parallel()

	// "ក្ស" is one visible cluster (base + coeng + subscript), not three runes.
	if got := CountGraphemes("ក្ស"); got != 1 {
		t.Fatalf("CountGraphemes(ក្ស) = %d, want 1", got)
	}
	if got := CountGraphemes(sample); got < 10 {
		t.Fatalf("CountGraphemes(sample) = %d, expected a real sentence", got)
	}
	// Latin text keeps combining sequences together as well.
	if got := CountGraphemes("e\u0301"); got != 1 {
		t.Fatalf("CountGraphemes(combining) = %d, want 1", got)
	}
}

func TestTruncateNeverSplitsACluster(t *testing.T) {
	t.Parallel()

	input := "ក្សក្សក្ស"
	for limit := 0; limit <= 4; limit++ {
		out := Truncate(input, limit)
		if !utf8.ValidString(out) {
			t.Fatalf("Truncate(%d) produced invalid UTF-8: %q", limit, out)
		}
		if out != "" && !strings.HasPrefix(input, out) {
			t.Fatalf("Truncate(%d) = %q, not a prefix of input", limit, out)
		}
		if CountGraphemes(out) > limit {
			t.Fatalf("Truncate(%d) returned %d clusters", limit, CountGraphemes(out))
		}
	}

	if got := TruncateEllipsis(input, 2); !strings.HasSuffix(got, "…") {
		t.Fatalf("TruncateEllipsis() = %q, want ellipsis", got)
	}
	if got := TruncateEllipsis("ខ្លី", 10); got != "ខ្លី" {
		t.Fatalf("TruncateEllipsis() should not change short text: %q", got)
	}
}

func TestSplitSentencesUsesKhmerTerminators(t *testing.T) {
	t.Parallel()

	sentences := SplitSentences(sample)
	if len(sentences) != 3 {
		t.Fatalf("SplitSentences() returned %d sentences: %#v", len(sentences), sentences)
	}
	joined := strings.Join(sentences, " ")
	if !strings.Contains(joined, "គីមីវិទ្យា") {
		t.Fatalf("sentences lost content: %q", joined)
	}
}

func TestChunkCoversAllTextWithoutWhitespace(t *testing.T) {
	t.Parallel()

	long := strings.Repeat(sample+" ", 20)
	chunks := Chunk(long, 40, 8)
	if len(chunks) < 2 {
		t.Fatalf("expected multiple chunks, got %d", len(chunks))
	}
	for i, chunk := range chunks {
		if strings.TrimSpace(chunk) == "" {
			t.Fatalf("chunk %d is empty", i)
		}
		if !utf8.ValidString(chunk) {
			t.Fatalf("chunk %d is not valid UTF-8", i)
		}
	}
	// Every chunk must stay within roughly the requested budget.
	for i, chunk := range chunks {
		if got := EstimateTokens(chunk); got > 60 {
			t.Fatalf("chunk %d has %d tokens, budget 40 (+overlap)", i, got)
		}
	}
}

func TestEstimateTokensIsConservative(t *testing.T) {
	t.Parallel()

	if got := EstimateTokens(""); got != 1 {
		t.Fatalf("EstimateTokens(\"\") = %d, want 1", got)
	}
	if got := EstimateTokens(sample); got < 5 {
		t.Fatalf("EstimateTokens(sample) = %d, expected more", got)
	}
}

func TestIsBlank(t *testing.T) {
	t.Parallel()

	if !IsBlank(" \n\u200b\ufeff") {
		t.Fatal("zero-width space should count as blank")
	}
	if IsBlank("ក") {
		t.Fatal("Khmer letter is not blank")
	}
}

func TestEscapeHTML(t *testing.T) {
	t.Parallel()

	got := EscapeHTML("<b>ក</b> & ១")
	if strings.Contains(got, "<b>") {
		t.Fatalf("EscapeHTML() = %q", got)
	}
}
