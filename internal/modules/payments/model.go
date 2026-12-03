package payments

import "time"

// Order status values mirror the orders.status check constraint. Orders are the
// payment intent; an order is only ever marked paid from a verified gateway
// signal or an authoritative gateway lookup.
const (
	OrderCreated         = "created"
	OrderAwaitingPayment = "awaiting_payment"
	OrderPaid            = "paid"
	OrderFailed          = "failed"
	OrderExpired         = "expired"
	OrderRefunded        = "refunded"
)

// Payment status values mirror the payments.status check constraint.
const (
	PaymentPending  = "pending"
	PaymentPaid     = "paid"
	PaymentFailed   = "failed"
	PaymentRefunded = "refunded"
)

// Webhook processing status values mirror payment_webhook_events.process_status.
const (
	WebhookPending   = "pending"
	WebhookProcessed = "processed"
	WebhookFailed    = "failed"
	WebhookIgnored   = "ignored"
)

// Refund status values mirror the refunds.status check constraint.
const (
	RefundPending   = "pending"
	RefundSucceeded = "succeeded"
	RefundFailed    = "failed"
)

// Order is a checkout intent for one plan price.
type Order struct {
	ID             int64     `gorm:"column:id;primaryKey;autoIncrement"`
	PublicID       string    `gorm:"column:public_id;not null;uniqueIndex"`
	UserID         int64     `gorm:"column:user_id;not null"`
	SubscriptionID *int64    `gorm:"column:subscription_id"`
	PlanPriceID    int64     `gorm:"column:plan_price_id;not null"`
	CouponID       *int64    `gorm:"column:coupon_id"`
	Currency       string    `gorm:"column:currency;not null"`
	AmountMinor    int64     `gorm:"column:amount_minor;not null"`
	Status         string    `gorm:"column:status;not null;default:created"`
	ExpiresAt      time.Time `gorm:"column:expires_at;not null"`
	IdempotencyKey *string   `gorm:"column:idempotency_key"`
	CreatedAt      time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt      time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Order) TableName() string { return "orders" }

// IsOpen reports whether the order can still be paid.
func (o *Order) IsOpen() bool {
	return o.Status == OrderCreated || o.Status == OrderAwaitingPayment
}

// Expired reports whether the order passed its expiry at the given time.
func (o *Order) Expired(now time.Time) bool { return !now.Before(o.ExpiresAt) }

// Payment is one gateway attempt for an order. provider_ref is unique per
// provider so a replayed gateway event can never create a duplicate payment.
type Payment struct {
	ID           int64      `gorm:"column:id;primaryKey;autoIncrement"`
	OrderID      int64      `gorm:"column:order_id;not null"`
	Provider     string     `gorm:"column:provider;not null"`
	ProviderRef  string     `gorm:"column:provider_ref;not null"`
	Method       *string    `gorm:"column:method"`
	Currency     string     `gorm:"column:currency;not null"`
	AmountMinor  int64      `gorm:"column:amount_minor;not null"`
	Status       string     `gorm:"column:status;not null;default:pending"`
	PaidAt       *time.Time `gorm:"column:paid_at"`
	RawResponse  string     `gorm:"column:raw_response;not null;default:'{}'"`
	CreatedAt    time.Time  `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt    time.Time  `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Payment) TableName() string { return "payments" }

// WebhookEventRecord is the raw provider callback, persisted before processing
// for idempotency and audit. It is distinct from the Gateway's verified
// WebhookEvent value object in gateway.go.
type WebhookEventRecord struct {
	ID             int64      `gorm:"column:id;primaryKey;autoIncrement"`
	Provider       string     `gorm:"column:provider;not null"`
	EventID        string     `gorm:"column:event_id;not null"`
	SignatureValid bool       `gorm:"column:signature_valid;not null"`
	Payload        string     `gorm:"column:payload;not null"`
	ReceivedAt     time.Time  `gorm:"column:received_at;not null;default:now()"`
	ProcessedAt    *time.Time `gorm:"column:processed_at"`
	ProcessStatus  string     `gorm:"column:process_status;not null;default:pending"`
	Error          *string    `gorm:"column:error"`
	CreatedAt      time.Time  `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt      time.Time  `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (WebhookEventRecord) TableName() string { return "payment_webhook_events" }

// Refund records money returned to a student. Only admins create refunds, and
// every one writes an audit log.
type Refund struct {
	ID          int64     `gorm:"column:id;primaryKey;autoIncrement"`
	PaymentID   int64     `gorm:"column:payment_id;not null"`
	AmountMinor int64     `gorm:"column:amount_minor;not null"`
	Reason      string    `gorm:"column:reason;not null"`
	Status      string    `gorm:"column:status;not null;default:pending"`
	ProviderRef *string   `gorm:"column:provider_ref"`
	CreatedAt   time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt   time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Refund) TableName() string { return "refunds" }
