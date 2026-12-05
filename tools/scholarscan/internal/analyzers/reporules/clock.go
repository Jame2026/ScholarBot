package reporules

import "time"

// nowUTC returns the current UTC date as YYYY-MM-DD.
//
// It is a package-level variable so a test can pin "today" and assert that a
// suppression expires exactly on the right day. Nothing outside tests reassigns it.
var nowUTC = func() string {
	return time.Now().UTC().Format("2006-01-02")
}
