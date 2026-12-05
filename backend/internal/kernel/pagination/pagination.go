// Package pagination normalizes the page/per_page query parameters used by
// every list endpoint and renders the meta block returned alongside data.
package pagination

import "math"

const (
	// DefaultPerPage is used when the client omits per_page.
	DefaultPerPage = 20
	// MaxPerPage caps per_page so a single request cannot exhaust the database.
	MaxPerPage = 100
)

// Params is a validated page request.
type Params struct {
	Page    int
	PerPage int
}

// New clamps page and per_page into the supported range. Zero and negative
// values fall back to the defaults rather than failing: paging is a
// presentation concern and a bad page must not break a screen.
func New(page, perPage int) Params {
	if page < 1 {
		page = 1
	}
	if perPage < 1 {
		perPage = DefaultPerPage
	}
	if perPage > MaxPerPage {
		perPage = MaxPerPage
	}
	return Params{Page: page, PerPage: perPage}
}

// Offset returns the SQL OFFSET for the page.
func (p Params) Offset() int {
	return (p.Page - 1) * p.PerPage
}

// Limit returns the SQL LIMIT for the page.
func (p Params) Limit() int {
	return p.PerPage
}

// Meta is the pagination block of the API envelope.
type Meta struct {
	Page       int   `json:"page"`
	PerPage    int   `json:"per_page"`
	Total      int64 `json:"total"`
	TotalPages int   `json:"total_pages"`
}

// BuildMeta renders the meta block for a total row count.
func (p Params) BuildMeta(total int64) Meta {
	totalPages := 0
	if total > 0 {
		totalPages = int(math.Ceil(float64(total) / float64(p.PerPage)))
	}
	return Meta{
		Page:       p.Page,
		PerPage:    p.PerPage,
		Total:      total,
		TotalPages: totalPages,
	}
}
