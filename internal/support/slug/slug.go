// Package slug derives URL-safe identifiers from Khmer or English titles.
package slug

import (
	"strings"
	"unicode"

	"github.com/rivo/uniseg"
)

// Make builds a lowercase, hyphen-separated slug. Khmer letters are preserved
// (the public site serves Khmer URLs with percent-encoding); other scripts fall
// back to "item" when nothing usable remains.
func Make(input string) string {
	var b strings.Builder
	lastHyphen := true
	for _, r := range strings.ToLower(strings.TrimSpace(input)) {
		switch {
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			b.WriteRune(r)
			lastHyphen = false
		case r == '\'' || r == '’':
			// Drop apostrophes so "don't" becomes "dont".
		default:
			if !lastHyphen {
				b.WriteByte('-')
				lastHyphen = true
			}
		}
	}
	out := strings.Trim(b.String(), "-")
	if out == "" {
		return "item"
	}
	// Cap the length in grapheme clusters, never bytes.
	if uniseg.GraphemeClusterCount(out) > 80 {
		g := uniseg.NewGraphemes(out)
		end := 0
		for i := 0; i < 80; i++ {
			if !g.Next() {
				break
			}
			_, end = g.Positions()
		}
		out = strings.Trim(out[:end], "-")
	}
	return out
}
