package policy

import "time"

// todayUTC returns today's date as YYYY-MM-DD, for evaluating suppression expiry.
//
// A package-level variable so a test can pin the clock and assert expiry on the exact
// day. Nothing outside tests reassigns it.
var todayUTC = func() string {
	return time.Now().UTC().Format("2006-01-02")
}
