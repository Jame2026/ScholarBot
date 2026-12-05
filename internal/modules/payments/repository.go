package payments

import (
	"context"
	"errors"
	"fmt"
	"time"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// OrderFilter narrows an admin order list.
type OrderFilter struct {
	Status  string
	UserID  *int64
	Page    int
	PerPage int
}

// Repository is the persistence boundary for orders, payments, webhook events
// and refunds.
type Repository interface {
	FindOrderByPublicID(ctx context.Context, publicID string) (*Order, error)
	FindOrderByID(ctx context.Context, id int64) (*Order, error)
	FindOpenOrderByUser(ctx context.Context, userID int64) (*Order, error)
	FindOrderByIdempotencyKey(ctx context.Context, userID int64, key string) (*Order, error)
	CreateOrder(ctx context.Context, order *Order) error
	UpdateOrder(ctx context.Context, order *Order) error
	ListOrders(ctx context.Context, filter OrderFilter) ([]Order, int64, error)
	ListOpenOrders(ctx context.Context, before time.Time, limit int) ([]Order, error)
	CountOrdersByStatus(ctx context.Context, status string) (int64, error)

	FindPaymentByProviderRef(ctx context.Context, provider, ref string) (*Payment, error)
	FindPaymentsByOrder(ctx context.Context, orderID int64) ([]Payment, error)
	CreatePayment(ctx context.Context, payment *Payment) error
	UpdatePayment(ctx context.Context, payment *Payment) error

	CreateWebhookEvent(ctx context.Context, event *WebhookEventRecord) error
	FindWebhookEvent(ctx context.Context, provider, eventID string) (*WebhookEventRecord, error)
	FindWebhookEventByID(ctx context.Context, id int64) (*WebhookEventRecord, error)
	UpdateWebhookEvent(ctx context.Context, event *WebhookEventRecord) error
	CountUnprocessedWebhooks(ctx context.Context) (int64, error)
	ListPendingWebhookEvents(ctx context.Context, limit int) ([]WebhookEventRecord, error)

	CreateRefund(ctx context.Context, refund *Refund) error
	UpdateRefund(ctx context.Context, refund *Refund) error
	ListRefundsByPayment(ctx context.Context, paymentID int64) ([]Refund, error)

	// WithTx returns a repository bound to tx so order/payment/webhook updates
	// and their side effects commit atomically.
	WithTx(tx *gorm.DB) Repository
}

// NewRepository builds the GORM-backed payments repository.
func NewRepository(db *gorm.DB) Repository { return &repository{db: db} }

type repository struct {
	db *gorm.DB
}

// WithTx returns a repository bound to tx.
func (r *repository) WithTx(tx *gorm.DB) Repository {
	if tx == nil {
		return r
	}
	return &repository{db: tx}
}

func (r *repository) FindOrderByPublicID(ctx context.Context, publicID string) (*Order, error) {
	var order Order
	err := r.db.WithContext(ctx).Where("public_id = ?", publicID).Take(&order).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("order not found")
	}
	if err != nil {
		return nil, fmt.Errorf("payments: find order: %w", err)
	}
	return &order, nil
}

func (r *repository) FindOrderByID(ctx context.Context, id int64) (*Order, error) {
	var order Order
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&order).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("order not found")
	}
	if err != nil {
		return nil, fmt.Errorf("payments: find order: %w", err)
	}
	return &order, nil
}

func (r *repository) FindOpenOrderByUser(ctx context.Context, userID int64) (*Order, error) {
	var order Order
	err := r.db.WithContext(ctx).
		Where("user_id = ? AND status IN ?", userID, []string{OrderCreated, OrderAwaitingPayment}).
		Order("id DESC").Take(&order).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("order not found")
	}
	if err != nil {
		return nil, fmt.Errorf("payments: find open order: %w", err)
	}
	return &order, nil
}

func (r *repository) FindOrderByIdempotencyKey(ctx context.Context, userID int64, key string) (*Order, error) {
	var order Order
	err := r.db.WithContext(ctx).Where("user_id = ? AND idempotency_key = ?", userID, key).Take(&order).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("order not found")
	}
	if err != nil {
		return nil, fmt.Errorf("payments: find order by idempotency key: %w", err)
	}
	return &order, nil
}

func (r *repository) CreateOrder(ctx context.Context, order *Order) error {
	if err := r.db.WithContext(ctx).Create(order).Error; err != nil {
		return fmt.Errorf("payments: create order: %w", err)
	}
	return nil
}

func (r *repository) UpdateOrder(ctx context.Context, order *Order) error {
	err := r.db.WithContext(ctx).Model(&Order{}).Where("id = ?", order.ID).
		Updates(map[string]any{
			"subscription_id": order.SubscriptionID,
			"status":          order.Status,
			"updated_at":      gorm.Expr("now()"),
		}).Error
	if err != nil {
		return fmt.Errorf("payments: update order %d: %w", order.ID, err)
	}
	return nil
}

func (r *repository) ListOrders(ctx context.Context, filter OrderFilter) ([]Order, int64, error) {
	query := r.db.WithContext(ctx).Model(&Order{})
	if filter.Status != "" {
		query = query.Where("status = ?", filter.Status)
	}
	if filter.UserID != nil {
		query = query.Where("user_id = ?", *filter.UserID)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("payments: count orders: %w", err)
	}

	page, perPage := filter.Page, filter.PerPage
	if page < 1 {
		page = 1
	}
	if perPage < 1 {
		perPage = 20
	}

	var orders []Order
	err := query.Order("id DESC").Offset((page - 1) * perPage).Limit(perPage).Find(&orders).Error
	if err != nil {
		return nil, 0, fmt.Errorf("payments: list orders: %w", err)
	}
	return orders, total, nil
}

func (r *repository) ListOpenOrders(ctx context.Context, before time.Time, limit int) ([]Order, error) {
	if limit <= 0 {
		limit = 100
	}
	var orders []Order
	err := r.db.WithContext(ctx).
		Where("status IN ? AND created_at <= ?", []string{OrderCreated, OrderAwaitingPayment}, before).
		Order("created_at ASC").Limit(limit).Find(&orders).Error
	if err != nil {
		return nil, fmt.Errorf("payments: list open orders: %w", err)
	}
	return orders, nil
}

func (r *repository) CountOrdersByStatus(ctx context.Context, status string) (int64, error) {
	var total int64
	if err := r.db.WithContext(ctx).Model(&Order{}).Where("status = ?", status).Count(&total).Error; err != nil {
		return 0, fmt.Errorf("payments: count orders: %w", err)
	}
	return total, nil
}

func (r *repository) FindPaymentByProviderRef(ctx context.Context, provider, ref string) (*Payment, error) {
	var payment Payment
	err := r.db.WithContext(ctx).Where("provider = ? AND provider_ref = ?", provider, ref).Take(&payment).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("payment not found")
	}
	if err != nil {
		return nil, fmt.Errorf("payments: find payment: %w", err)
	}
	return &payment, nil
}

func (r *repository) FindPaymentsByOrder(ctx context.Context, orderID int64) ([]Payment, error) {
	var payments []Payment
	err := r.db.WithContext(ctx).Where("order_id = ?", orderID).Order("id ASC").Find(&payments).Error
	if err != nil {
		return nil, fmt.Errorf("payments: list payments: %w", err)
	}
	return payments, nil
}

func (r *repository) CreatePayment(ctx context.Context, payment *Payment) error {
	if err := r.db.WithContext(ctx).Create(payment).Error; err != nil {
		return fmt.Errorf("payments: create payment: %w", err)
	}
	return nil
}

func (r *repository) UpdatePayment(ctx context.Context, payment *Payment) error {
	err := r.db.WithContext(ctx).Model(&Payment{}).Where("id = ?", payment.ID).
		Updates(map[string]any{
			"status":       payment.Status,
			"paid_at":      payment.PaidAt,
			"method":       payment.Method,
			"raw_response": payment.RawResponse,
			"updated_at":   gorm.Expr("now()"),
		}).Error
	if err != nil {
		return fmt.Errorf("payments: update payment %d: %w", payment.ID, err)
	}
	return nil
}

func (r *repository) CreateWebhookEvent(ctx context.Context, event *WebhookEventRecord) error {
	if err := r.db.WithContext(ctx).Create(event).Error; err != nil {
		return fmt.Errorf("payments: create webhook event: %w", err)
	}
	return nil
}

func (r *repository) FindWebhookEvent(ctx context.Context, provider, eventID string) (*WebhookEventRecord, error) {
	var event WebhookEventRecord
	err := r.db.WithContext(ctx).Where("provider = ? AND event_id = ?", provider, eventID).Take(&event).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("webhook event not found")
	}
	if err != nil {
		return nil, fmt.Errorf("payments: find webhook event: %w", err)
	}
	return &event, nil
}

func (r *repository) FindWebhookEventByID(ctx context.Context, id int64) (*WebhookEventRecord, error) {
	var event WebhookEventRecord
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&event).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("webhook event not found")
	}
	if err != nil {
		return nil, fmt.Errorf("payments: find webhook event by id: %w", err)
	}
	return &event, nil
}

func (r *repository) ListPendingWebhookEvents(ctx context.Context, limit int) ([]WebhookEventRecord, error) {
	if limit <= 0 {
		limit = 50
	}
	var events []WebhookEventRecord
	err := r.db.WithContext(ctx).Where("process_status = ?", WebhookPending).
		Order("received_at ASC").Limit(limit).Find(&events).Error
	if err != nil {
		return nil, fmt.Errorf("payments: list pending webhook events: %w", err)
	}
	return events, nil
}

func (r *repository) UpdateWebhookEvent(ctx context.Context, event *WebhookEventRecord) error {
	err := r.db.WithContext(ctx).Model(&WebhookEventRecord{}).Where("id = ?", event.ID).
		Updates(map[string]any{
			"process_status": event.ProcessStatus,
			"processed_at":   event.ProcessedAt,
			"error":          event.Error,
			"updated_at":     gorm.Expr("now()"),
		}).Error
	if err != nil {
		return fmt.Errorf("payments: update webhook event %d: %w", event.ID, err)
	}
	return nil
}

func (r *repository) CountUnprocessedWebhooks(ctx context.Context) (int64, error) {
	var total int64
	err := r.db.WithContext(ctx).Model(&WebhookEventRecord{}).
		Where("process_status IN ?", []string{WebhookPending}).Count(&total).Error
	if err != nil {
		return 0, fmt.Errorf("payments: count unprocessed webhooks: %w", err)
	}
	return total, nil
}

func (r *repository) CreateRefund(ctx context.Context, refund *Refund) error {
	if err := r.db.WithContext(ctx).Create(refund).Error; err != nil {
		return fmt.Errorf("payments: create refund: %w", err)
	}
	return nil
}

func (r *repository) UpdateRefund(ctx context.Context, refund *Refund) error {
	err := r.db.WithContext(ctx).Model(&Refund{}).Where("id = ?", refund.ID).
		Updates(map[string]any{
			"status":       refund.Status,
			"provider_ref": refund.ProviderRef,
			"updated_at":   gorm.Expr("now()"),
		}).Error
	if err != nil {
		return fmt.Errorf("payments: update refund %d: %w", refund.ID, err)
	}
	return nil
}

func (r *repository) ListRefundsByPayment(ctx context.Context, paymentID int64) ([]Refund, error) {
	var refunds []Refund
	err := r.db.WithContext(ctx).Where("payment_id = ?", paymentID).Order("id DESC").Find(&refunds).Error
	if err != nil {
		return nil, fmt.Errorf("payments: list refunds: %w", err)
	}
	return refunds, nil
}

// GormTransactor adapts a *gorm.DB to the Transactor contract, so transaction
// ownership stays in the service layer.
type GormTransactor struct {
	DB   *gorm.DB
	Repo Repository
}
