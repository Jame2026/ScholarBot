// Package money is the only place that performs arithmetic on prices and
// payment amounts. Amounts are always integer minor units plus an ISO 4217
// currency; floating point is never used so that no rounding error can ever
// change what a student is charged.
package money

import (
	"errors"
	"fmt"
	"math"
	"strconv"
	"strings"
)

// Currency is an ISO 4217 code supported by the platform.
type Currency string

const (
	// USD is the US dollar, stored in cents.
	USD Currency = "USD"
	// KHR is the Cambodian riel, stored in whole riel (exponent 0).
	KHR Currency = "KHR"
)

// ErrCurrencyMismatch is returned when two amounts in different currencies are
// combined.
var ErrCurrencyMismatch = errors.New("currency mismatch")

// ErrOverflow is returned when arithmetic would exceed the int64 range.
var ErrOverflow = errors.New("amount overflow")

// Amount is an exact monetary value.
type Amount struct {
	minor    int64
	currency Currency
}

// New builds an Amount from minor units.
func New(minor int64, currency Currency) Amount {
	return Amount{minor: minor, currency: currency}
}

// Zero returns a zero amount in the given currency.
func Zero(currency Currency) Amount { return Amount{currency: currency} }

// Minor returns the integer minor units.
func (a Amount) Minor() int64 { return a.minor }

// Currency returns the ISO 4217 code.
func (a Amount) Currency() Currency { return a.currency }

// IsZero reports whether the amount is exactly zero.
func (a Amount) IsZero() bool { return a.minor == 0 }

// IsPositive reports whether the amount is greater than zero.
func (a Amount) IsPositive() bool { return a.minor > 0 }

// IsNegative reports whether the amount is below zero.
func (a Amount) IsNegative() bool { return a.minor < 0 }

// Add returns a+b, refusing to mix currencies or overflow.
func (a Amount) Add(b Amount) (Amount, error) {
	if err := a.check(b); err != nil {
		return Amount{}, err
	}
	sum := a.minor + b.minor
	if (b.minor > 0 && sum < a.minor) || (b.minor < 0 && sum > a.minor) {
		return Amount{}, ErrOverflow
	}
	return Amount{minor: sum, currency: a.currency}, nil
}

// Sub returns a-b, refusing to mix currencies or overflow.
func (a Amount) Sub(b Amount) (Amount, error) {
	if err := a.check(b); err != nil {
		return Amount{}, err
	}
	diff := a.minor - b.minor
	if (b.minor < 0 && diff < a.minor) || (b.minor > 0 && diff > a.minor) {
		return Amount{}, ErrOverflow
	}
	return Amount{minor: diff, currency: a.currency}, nil
}

// Mul returns a scaled by n.
func (a Amount) Mul(n int64) (Amount, error) {
	if a.minor != 0 && n != 0 && math.Abs(float64(a.minor)) > float64(math.MaxInt64)/math.Abs(float64(n)) {
		return Amount{}, ErrOverflow
	}
	return Amount{minor: a.minor * n, currency: a.currency}, nil
}

// Equal reports whether both amounts are the same value in the same currency.
func (a Amount) Equal(b Amount) bool {
	return a.currency == b.currency && a.minor == b.minor
}

func (a Amount) check(b Amount) error {
	if a.currency != b.currency {
		return fmt.Errorf("%w: %s vs %s", ErrCurrencyMismatch, a.currency, b.currency)
	}
	if !a.currency.Valid() {
		return fmt.Errorf("%w: %q", ErrUnsupportedCurrency, a.currency)
	}
	return nil
}

// ErrUnsupportedCurrency marks an unknown ISO code.
var ErrUnsupportedCurrency = errors.New("unsupported currency")

// Valid reports whether the currency is supported.
func (c Currency) Valid() bool {
	switch c {
	case USD, KHR:
		return true
	default:
		return false
	}
}

// Exponent returns the number of decimal places for the currency.
func (c Currency) Exponent() int {
	if c == KHR {
		return 0
	}
	return 2
}

// String renders a stable, machine-oriented representation such as "1500 USD".
func (a Amount) String() string {
	return fmt.Sprintf("%d %s", a.minor, a.currency)
}

// Format renders the amount for display, e.g. "$1.50" or "1,500៛". Grouping is
// applied without relying on the host locale so server output is stable.
func (a Amount) Format(locale string) string {
	major, minor := a.parts()
	if a.currency == KHR {
		return groupDigits(major) + "៛"
	}
	sign := ""
	if major < 0 || minor < 0 {
		sign = "-"
		major, minor = abs64(major), abs64(minor)
	}
	_ = locale // locale-specific symbols can be layered on without changing storage
	return fmt.Sprintf("%s$%s.%02d", sign, groupDigits(major), minor)
}

func (a Amount) parts() (major, minor int64) {
	exp := a.currency.Exponent()
	if exp == 0 {
		return a.minor, 0
	}
	div := int64(1)
	for i := 0; i < exp; i++ {
		div *= 10
	}
	return a.minor / div, a.minor % div
}

func abs64(v int64) int64 {
	if v < 0 {
		return -v
	}
	return v
}

func groupDigits(v int64) string {
	s := strconv.FormatInt(v, 10)
	negative := strings.HasPrefix(s, "-")
	s = strings.TrimPrefix(s, "-")
	var b strings.Builder
	for i, r := range s {
		if i > 0 && (len(s)-i)%3 == 0 {
			b.WriteByte(',')
		}
		b.WriteRune(r)
	}
	if negative {
		return "-" + b.String()
	}
	return b.String()
}

// ParseMajor converts a decimal major-unit string ("1.50", "1500") into an
// Amount without ever parsing into a float.
func ParseMajor(input string, currency Currency) (Amount, error) {
	if !currency.Valid() {
		return Amount{}, fmt.Errorf("%w: %q", ErrUnsupportedCurrency, currency)
	}
	input = strings.TrimSpace(strings.ReplaceAll(input, ",", ""))
	if input == "" {
		return Amount{}, errors.New("amount is empty")
	}
	negative := strings.HasPrefix(input, "-")
	input = strings.TrimPrefix(input, "-")

	whole, frac, _ := strings.Cut(input, ".")
	if whole == "" && frac == "" {
		return Amount{}, fmt.Errorf("invalid amount %q", input)
	}
	if whole == "" {
		whole = "0"
	}
	exp := currency.Exponent()
	// Trailing zeros carry no value, so "1500.00" is a valid KHR amount while
	// "1.005" remains invalid for USD (there is no sub-cent precision).
	frac = strings.TrimRight(frac, "0")
	if len(frac) > exp {
		return Amount{}, fmt.Errorf("amount %q has more than %d decimal places for %s", input, exp, currency)
	}
	for len(frac) < exp {
		frac += "0"
	}
	wholeMinor, err := strconv.ParseInt(whole, 10, 64)
	if err != nil {
		return Amount{}, fmt.Errorf("invalid amount %q: %w", input, err)
	}
	fracMinor := int64(0)
	if frac != "" {
		fracMinor, err = strconv.ParseInt(frac, 10, 64)
		if err != nil {
			return Amount{}, fmt.Errorf("invalid amount %q: %w", input, err)
		}
	}
	div := int64(1)
	for i := 0; i < exp; i++ {
		div *= 10
	}
	minor, err := New(wholeMinor, currency).Mul(div)
	if err != nil {
		return Amount{}, err
	}
	minor, err = minor.Add(New(fracMinor, currency))
	if err != nil {
		return Amount{}, err
	}
	if negative {
		minor = New(-minor.Minor(), currency)
	}
	return minor, nil
}
