package billing

import "time"

// Subscription status values mirror the subscriptions.status check constraint.
const (
	StatusPending  = "pending"
	StatusActive   = "active"
	StatusPastDue  = "past_due"
	StatusCanceled = "canceled"
	StatusExpired  = "expired"
)

// Price intervals mirror the plan_prices.interval check constraint.
const (
	IntervalMonth   = "month"
	IntervalQuarter = "quarter"
	IntervalYear    = "year"
)

// Currency codes supported by plan prices.
const (
	CurrencyUSD = "USD"
	CurrencyKHR = "KHR"
)

// Entitlement keys. Access checks use these keys, never plan codes, so a plan
// can be repriced or renamed without touching business logic.
const (
	EntitlementAIQuestionsPerDay = "ai_questions_per_day"
	EntitlementChannelAccess     = "channel_access"
	EntitlementGradeScope        = "grade_scope"
	EntitlementLessonAccess      = "lesson_access"
	EntitlementTutorPriority     = "tutor_priority"
)

// Subscription event types recorded in the append-only subscription_events log.
const (
	EventCreated           = "created"
	EventActivated         = "activated"
	EventRenewed           = "renewed"
	EventWentPastDue       = "went_past_due"
	EventRecovered         = "recovered"
	EventCancelScheduled   = "cancel_scheduled"
	EventCanceled          = "canceled"
	EventExpired           = "expired"
	EventManuallyActivated = "manually_activated"
)

// Plan is a subscription product.
type Plan struct {
	ID        int64     `gorm:"column:id;primaryKey;autoIncrement"`
	Code      string    `gorm:"column:code;not null;uniqueIndex"`
	NameKm    string    `gorm:"column:name_km;not null"`
	NameEn    string    `gorm:"column:name_en;not null"`
	Tier      string    `gorm:"column:tier;not null"`
	IsActive  bool      `gorm:"column:is_active;not null;default:true"`
	CreatedAt time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Plan) TableName() string { return "plans" }

// PlanPrice is one purchasable price of a plan. Money is integer minor units
// plus currency, never a float.
type PlanPrice struct {
	ID            int64     `gorm:"column:id;primaryKey;autoIncrement"`
	PlanID        int64     `gorm:"column:plan_id;not null"`
	Currency      string    `gorm:"column:currency;not null"`
	AmountMinor   int64     `gorm:"column:amount_minor;not null"`
	Interval      string    `gorm:"column:interval;not null"`
	IntervalCount int       `gorm:"column:interval_count;not null;default:1"`
	IsActive      bool      `gorm:"column:is_active;not null;default:true"`
	CreatedAt     time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt     time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (PlanPrice) TableName() string { return "plan_prices" }

// PlanEntitlement is one plan capability. Value is JSONB so a limit can be a
// number, a boolean or a scope list without schema churn.
type PlanEntitlement struct {
	ID        int64     `gorm:"column:id;primaryKey;autoIncrement"`
	PlanID    int64     `gorm:"column:plan_id;not null"`
	Key       string    `gorm:"column:key;not null"`
	Value     string    `gorm:"column:value;not null"`
	CreatedAt time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (PlanEntitlement) TableName() string { return "plan_entitlements" }

// Subscription is a student's subscription. Only the billing service writes
// Status; every change also writes a SubscriptionEvent.
type Subscription struct {
	ID                 int64      `gorm:"column:id;primaryKey;autoIncrement"`
	PublicID           string     `gorm:"column:public_id;not null;uniqueIndex"`
	UserID             int64      `gorm:"column:user_id;not null"`
	PlanID             int64      `gorm:"column:plan_id;not null"`
	PlanPriceID        int64      `gorm:"column:plan_price_id;not null"`
	Status             string     `gorm:"column:status;not null;default:pending"`
	CurrentPeriodStart *time.Time `gorm:"column:current_period_start"`
	CurrentPeriodEnd   *time.Time `gorm:"column:current_period_end"`
	CancelAtPeriodEnd  bool       `gorm:"column:cancel_at_period_end;not null;default:false"`
	CanceledAt         *time.Time `gorm:"column:canceled_at"`
	GraceUntil         *time.Time `gorm:"column:grace_until"`
	CreatedAt          time.Time  `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt          time.Time  `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Subscription) TableName() string { return "subscriptions" }

// IsLive reports whether the subscription still grants access or may still be
// paid for.
func (s *Subscription) IsLive() bool {
	return s.Status == StatusPending || s.Status == StatusActive || s.Status == StatusPastDue
}

// GrantsAccessAt reports whether access should be granted at the given time,
// including the grace window after a period ends.
func (s *Subscription) GrantsAccessAt(now time.Time) bool {
	if s.Status != StatusActive && s.Status != StatusPastDue {
		return false
	}
	if s.CurrentPeriodEnd != nil && now.After(*s.CurrentPeriodEnd) {
		if s.GraceUntil == nil || now.After(*s.GraceUntil) {
			return false
		}
	}
	return true
}

// SubscriptionEvent is one append-only state transition record.
type SubscriptionEvent struct {
	ID             int64     `gorm:"column:id;primaryKey;autoIncrement"`
	SubscriptionID int64     `gorm:"column:subscription_id;not null"`
	Type           string    `gorm:"column:type;not null"`
	FromStatus     *string   `gorm:"column:from_status"`
	ToStatus       string    `gorm:"column:to_status;not null"`
	Reason         *string   `gorm:"column:reason"`
	Payload        string    `gorm:"column:payload;not null;default:'{}'"`
	CreatedAt      time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt      time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (SubscriptionEvent) TableName() string { return "subscription_events" }

// Coupon is a discount code.
type Coupon struct {
	ID             int64      `gorm:"column:id;primaryKey;autoIncrement"`
	Code           string     `gorm:"column:code;not null;uniqueIndex"`
	DiscountType   string     `gorm:"column:discount_type;not null"`
	DiscountValue  int64      `gorm:"column:discount_value;not null"`
	ValidFrom      time.Time  `gorm:"column:valid_from;not null"`
	ValidTo        *time.Time `gorm:"column:valid_to"`
	MaxRedemptions *int       `gorm:"column:max_redemptions"`
	CreatedAt      time.Time  `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt      time.Time  `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Coupon) TableName() string { return "coupons" }

// CouponRedemption records that a coupon was applied.
type CouponRedemption struct {
	ID             int64     `gorm:"column:id;primaryKey;autoIncrement"`
	CouponID       int64     `gorm:"column:coupon_id;not null"`
	UserID         int64     `gorm:"column:user_id;not null"`
	SubscriptionID *int64    `gorm:"column:subscription_id"`
	CreatedAt      time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt      time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (CouponRedemption) TableName() string { return "coupon_redemptions" }
