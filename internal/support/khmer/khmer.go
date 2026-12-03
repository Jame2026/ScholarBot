// Package khmer implements the Khmer-aware text handling the conventions
// require: NFC normalization, grapheme-safe truncation, sentence splitting on
// Khmer terminators and chunking that never relies on whitespace, because Khmer
// does not separate words with spaces.
package khmer

import (
	"fmt"
	"html"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/rivo/uniseg"
	"golang.org/x/text/unicode/norm"
)

// KhmerBlockStart and KhmerBlockEnd bound the Khmer Unicode block.
const (
	KhmerBlockStart = '\u1780'
	KhmerBlockEnd   = '\u17FF'
)

// Normalize converts text to Unicode NFC, which is the canonical form stored
// and hashed. Invalid UTF-8 is rejected rather than silently replaced.
func Normalize(s string) (string, error) {
	if !utf8.ValidString(s) {
		return "", fmt.Errorf("khmer: text is not valid UTF-8")
	}
	return norm.NFC.String(s), nil
}

// IsNormalized reports whether s is already NFC.
func IsNormalized(s string) bool {
	return norm.NFC.IsNormalString(s)
}

// HasKhmer reports whether s contains at least one Khmer character.
func HasKhmer(s string) bool {
	for _, r := range s {
		if r >= KhmerBlockStart && r <= KhmerBlockEnd {
			return true
		}
	}
	return false
}

// CoengSign is the Khmer sign coeng (U+17D2). It joins a base consonant to a
// subscript consonant, forming one orthographic cluster that must never be
// split by truncation.
const CoengSign rune = '\u17D2'

// clusterRange is a byte range of one Khmer-aware user-perceived character.
type clusterRange struct {
	start int
	end   int
}

// splitClusters segments text into Khmer-aware grapheme clusters.
//
// Unicode's grapheme cluster algorithm does not merge a subscript consonant into
// the cluster of its base: "ក្ស" (base + coeng + subscript) is two standard
// clusters. Khmer renders them as one visible unit, so truncating there would
// detach the subscript. Standard clusters are therefore merged whenever a
// cluster ends with the coeng sign.
func splitClusters(s string) []clusterRange {
	if s == "" {
		return nil
	}
	base := make([]clusterRange, 0, len(s))
	g := uniseg.NewGraphemes(s)
	for g.Next() {
		start, end := g.Positions()
		base = append(base, clusterRange{start: start, end: end})
	}

	merged := make([]clusterRange, 0, len(base))
	for _, current := range base {
		if len(merged) > 0 {
			last := &merged[len(merged)-1]
			lastRunes := []rune(s[last.start:last.end])
			if len(lastRunes) > 0 && lastRunes[len(lastRunes)-1] == CoengSign {
				last.end = current.end
				continue
			}
		}
		merged = append(merged, current)
	}
	return merged
}

// CountGraphemes counts user-perceived characters. Khmer stacked vowels and
// subscript consonants count as one cluster, so a rune count would overstate the
// visible length.
func CountGraphemes(s string) int {
	return len(splitClusters(s))
}

// Truncate shortens s to at most maxGraphemes clusters without splitting a
// cluster. It never pads and never adds an ellipsis.
func Truncate(s string, maxGraphemes int) string {
	if maxGraphemes <= 0 {
		return ""
	}
	clusters := splitClusters(s)
	if len(clusters) <= maxGraphemes {
		return s
	}
	return s[:clusters[maxGraphemes-1].end]
}

// TruncateEllipsis truncates and appends a single ellipsis when content was
// dropped.
func TruncateEllipsis(s string, maxGraphemes int) string {
	if CountGraphemes(s) <= maxGraphemes || maxGraphemes <= 0 {
		return s
	}
	if maxGraphemes == 1 {
		return "…"
	}
	return Truncate(s, maxGraphemes-1) + "…"
}

// SplitSentences splits Khmer (or mixed) text at sentence terminators and
// newlines. Terminators are kept with the sentence they close so that rejoining
// the result reproduces the input.
func SplitSentences(s string) []string {
	var sentences []string
	var b strings.Builder
	for _, r := range s {
		b.WriteRune(r)
		switch r {
		case '។', '៕', '!', '?', '.', '\n':
			if text := strings.TrimSpace(b.String()); text != "" {
				sentences = append(sentences, text)
			}
			b.Reset()
		}
	}
	if text := strings.TrimSpace(b.String()); text != "" {
		sentences = append(sentences, text)
	}
	return sentences
}

// EstimateTokens approximates the model token count. Modern Khmer
// tokenizers emit roughly two tokens per grapheme cluster, so this is
// deliberately conservative; real usage is recorded from the provider response.
func EstimateTokens(s string) int {
	tokens := CountGraphemes(s) / 2
	if tokens < 1 {
		return 1
	}
	return tokens
}

// Chunk splits text into pieces of about targetTokens, overlapping by
// overlapTokens and preferring sentence boundaries. Chunking by whitespace would
// fail for Khmer, which has none.
func Chunk(text string, targetTokens, overlapTokens int) []string {
	if targetTokens < 2 {
		targetTokens = 2
	}
	if overlapTokens < 0 || overlapTokens >= targetTokens {
		overlapTokens = 0
	}

	text = strings.TrimSpace(text)
	if text == "" {
		return nil
	}

	// A chunk of targetTokens is roughly targetTokens*2 grapheme clusters.
	maxClusters := targetTokens * 2
	overlapClusters := overlapTokens * 2

	clusters := splitClusters(text)

	var chunks []string
	for start := 0; start < len(clusters); {
		end := start + maxClusters
		if end > len(clusters) {
			end = len(clusters)
		}
		// Prefer to finish at a sentence terminator shortly before the limit.
		if end < len(clusters) {
			for i := end; i > start+maxClusters/2; i-- {
				if isSentenceEnd(text[clusters[i-1].start:clusters[i-1].end]) {
					end = i
					break
				}
			}
		}
		piece := strings.TrimSpace(text[clusters[start].start:clusters[end-1].end])
		if piece != "" {
			chunks = append(chunks, piece)
		}
		if end == len(clusters) {
			break
		}
		next := end - overlapClusters
		if next <= start {
			next = end
		}
		start = next
	}
	return chunks
}

func isSentenceEnd(cluster string) bool {
	switch cluster {
	case "។", "៕", "!", "?", ".", "\n":
		return true
	default:
		return false
	}
}

// EscapeHTML escapes text for inclusion in Telegram HTML parse mode or any
// HTML rendering.
func EscapeHTML(s string) string { return html.EscapeString(s) }

// IsBlank reports whether s contains only whitespace (including zero-width
// space, which Khmer text sometimes carries).
func IsBlank(s string) bool {
	for _, r := range s {
		if !unicode.IsSpace(r) && r != '\u200B' && r != '\uFEFF' {
			return false
		}
	}
	return true
}
