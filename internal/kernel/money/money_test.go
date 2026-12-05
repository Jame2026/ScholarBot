package money

import (
	"errors"
	"testing"
)

func TestAddRejectsCurrencyMismatch(t *testing.T) {
	t.Parallel()

	_, err := New(100, USD).Add(New(100, KHR))
	if !errors.Is(err, ErrCurrencyMismatch) {
		t.Fatalf("Add() error = %v, want ErrCurrencyMismatch", err)
	}
}

func TestArithmeticStaysExact(t *testing.T) {
	t.Parallel()

	sum, err := New(150, USD).Add(New(250, USD))
	if err != nil {
		t.Fatalf("Add() error = %v", err)
	}
	if sum.Minor() != 400 {
		t.Fatalf("sum = %d, want 400", sum.Minor())
	}

	diff, err := sum.Sub(New(100, USD))
	if err != nil {
		t.Fatalf("Sub() error = %v", err)
	}
	if diff.Minor() != 300 {
		t.Fatalf("diff = %d, want 300", diff.Minor())
	}

	if _, err := New(1, USD).Mul(0); err != nil {
		t.Fatalf("Mul() error = %v", err)
	}
}

func TestOverflowIsDetected(t *testing.T) {
	t.Parallel()

	huge := New(1<<62, USD)
	if _, err := huge.Add(huge); !errors.Is(err, ErrOverflow) {
		t.Fatalf("Add() error = %v, want ErrOverflow", err)
	}
}

func TestParseMajor(t *testing.T) {
	t.Parallel()

	cases := []struct {
		input    string
		currency Currency
		want     int64
		wantErr  bool
	}{
		{"1.50", USD, 150, false},
		{"0.01", USD, 1, false},
		{"12", USD, 1200, false},
		{"1,500", KHR, 1500, false},
		{"1500.00", KHR, 1500, false},
		{"1.005", USD, 0, true},
		{"-2.25", USD, -225, false},
		{"abc", USD, 0, true},
		{"", USD, 0, true},
	}

	for _, tc := range cases {
		t.Run(tc.input, func(t *testing.T) {
			t.Parallel()
			got, err := ParseMajor(tc.input, tc.currency)
			if tc.wantErr {
				if err == nil {
					t.Fatalf("expected an error for %q", tc.input)
				}
				return
			}
			if err != nil {
				t.Fatalf("ParseMajor(%q) error = %v", tc.input, err)
			}
			if got.Minor() != tc.want {
				t.Fatalf("ParseMajor(%q) = %d, want %d", tc.input, got.Minor(), tc.want)
			}
		})
	}
}

func TestFormat(t *testing.T) {
	t.Parallel()

	if got := New(150, USD).Format("en"); got != "$1.50" {
		t.Fatalf("USD format = %q", got)
	}
	if got := New(150000, USD).Format("km"); got != "$1,500.00" {
		t.Fatalf("USD grouping = %q", got)
	}
	if got := New(1500, KHR).Format("km"); got != "1,500៛" {
		t.Fatalf("KHR format = %q", got)
	}
	if got := New(-250, USD).Format("en"); got != "-$2.50" {
		t.Fatalf("negative format = %q", got)
	}
}

func TestCurrencyValidation(t *testing.T) {
	t.Parallel()

	if !USD.Valid() || !KHR.Valid() {
		t.Fatal("USD and KHR must be valid")
	}
	if Currency("EUR").Valid() {
		t.Fatal("EUR must not be accepted")
	}
	if _, err := New(1, Currency("EUR")).Add(New(1, Currency("EUR"))); !errors.Is(err, ErrUnsupportedCurrency) {
		t.Fatalf("Add() error = %v, want ErrUnsupportedCurrency", err)
	}
}
