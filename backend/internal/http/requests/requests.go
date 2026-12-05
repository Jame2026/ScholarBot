// Package requests holds the validated inbound payloads for the API and admin
// surfaces. Validation lives here so controllers only parse, call one service
// method and format output.
package requests

import (
	"strings"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// ValidationError accumulates field-level problems so a client receives every
// issue at once instead of one at a time.
type ValidationError map[string]string

// Validate returns an apperror carrying the field map, or nil when clean.
func (v ValidationError) Validate() error {
	if len(v) == 0 {
		return nil
	}
	details := make(map[string]any, len(v))
	for field, message := range v {
		details[field] = message
	}
	return apperrors.Validation("request validation failed").WithDetails(details)
}

// Validator is implemented by every request type so handlers can validate after
// JSON binding without repeating the plumbing.
type Validator interface {
	Validate() error
}

// LoginRequest starts a staff session.
type LoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	// OneTimeCode is used by the bot-issued browser login flow.
	OneTimeCode string `json:"one_time_code"`
}

// Validate checks the login payload.
func (r *LoginRequest) Validate() error {
	problems := ValidationError{}
	if strings.TrimSpace(r.Email) == "" && strings.TrimSpace(r.OneTimeCode) == "" {
		problems["email"] = "email or one_time_code is required"
	}
	if strings.TrimSpace(r.Email) != "" && !strings.Contains(r.Email, "@") {
		problems["email"] = "must be a valid email"
	}
	if strings.TrimSpace(r.OneTimeCode) == "" && strings.TrimSpace(r.Password) == "" {
		problems["password"] = "password is required"
	}
	return problems.Validate()
}

// TelegramWebAppRequest is the Mini App login payload. initData is untrusted
// until the backend verifies its signature.
type TelegramWebAppRequest struct {
	InitData string `json:"init_data"`
}

// Validate checks the Mini App login payload.
func (r *TelegramWebAppRequest) Validate() error {
	problems := ValidationError{}
	if strings.TrimSpace(r.InitData) == "" {
		problems["init_data"] = "init_data is required"
	}
	if len(r.InitData) > 8192 {
		problems["init_data"] = "init_data is too large"
	}
	// Telegram initData is a query string; it must carry a hash and auth_date.
	if r.InitData != "" {
		if !strings.Contains(r.InitData, "hash=") {
			problems["init_data"] = "init_data is missing the signature"
		}
		if !strings.Contains(r.InitData, "auth_date=") {
			problems["init_data"] = "init_data is missing auth_date"
		}
	}
	return problems.Validate()
}

// CreateOrderRequest starts a checkout.
type CreateOrderRequest struct {
	PlanPriceID int64  `json:"plan_price_id"`
	Provider    string `json:"provider"`
	Method      string `json:"method"`
	ReturnURL   string `json:"return_url"`
}

// Validate checks the checkout payload. The client never sends an amount: the
// backend derives it from plan_prices.
func (r *CreateOrderRequest) Validate() error {
	problems := ValidationError{}
	if r.PlanPriceID <= 0 {
		problems["plan_price_id"] = "plan_price_id is required"
	}
	if len(r.Provider) > 32 {
		problems["provider"] = "provider name is too long"
	}
	if len(r.ReturnURL) > 2048 {
		problems["return_url"] = "return_url is too long"
	}
	return problems.Validate()
}

// UpdateProfileRequest changes student-editable fields.
type UpdateProfileRequest struct {
	DisplayName string `json:"display_name"`
	GradeID     *int64 `json:"grade_id"`
	Locale      string `json:"locale"`
}

// Validate checks the profile payload.
func (r *UpdateProfileRequest) Validate() error {
	problems := ValidationError{}
	if r.Locale != "" && r.Locale != "km" && r.Locale != "en" {
		problems["locale"] = "must be km or en"
	}
	if len(r.DisplayName) > 512 {
		problems["display_name"] = "display_name is too long"
	}
	return problems.Validate()
}

// AskTutorRequest is a tutor question from the web app.
type AskTutorRequest struct {
	Question  string `json:"question"`
	GradeID   *int64 `json:"grade_id"`
	SubjectID *int64 `json:"subject_id"`
}

// Validate checks the tutor payload.
func (r *AskTutorRequest) Validate() error {
	problems := ValidationError{}
	if strings.TrimSpace(r.Question) == "" {
		problems["question"] = "question is required"
	}
	return problems.Validate()
}

// FeedbackRequest is a thumbs up/down.
type FeedbackRequest struct {
	Rating  string `json:"rating"`
	Comment string `json:"comment"`
}

// Validate checks the feedback payload.
func (r *FeedbackRequest) Validate() error {
	problems := ValidationError{}
	if r.Rating != "up" && r.Rating != "down" {
		problems["rating"] = "must be up or down"
	}
	if len(r.Comment) > 1000 {
		problems["comment"] = "comment is too long"
	}
	return problems.Validate()
}
