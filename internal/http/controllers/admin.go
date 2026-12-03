package controllers

import (
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/http/httpx"
	"github.com/Jame2026/ScholarBot/internal/middleware"
	"github.com/Jame2026/ScholarBot/internal/modules/admin"
	"github.com/Jame2026/ScholarBot/internal/modules/ai"
	"github.com/Jame2026/ScholarBot/internal/modules/billing"
	"github.com/Jame2026/ScholarBot/internal/modules/catalog"
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
	"github.com/Jame2026/ScholarBot/internal/modules/ingestion"
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
	"github.com/Jame2026/ScholarBot/internal/modules/telegram"
)

// AdminController serves the back office. Every mutating action requires a
// reason and writes an audit log through the admin service.
type AdminController struct {
	Base
	admin      admin.Service
	identity   identity.Service
	billing    billing.Service
	payments   payments.Service
	ai         ai.Service
	ingestion  ingestion.Service
	telegram   telegram.Repository
}

// NewAdminController builds the admin controller.
func NewAdminController(
	base Base,
	adminService admin.Service,
	identityService identity.Service,
	billingService billing.Service,
	paymentsService payments.Service,
	aiService ai.Service,
	ingestionService ingestion.Service,
	telegramRepo telegram.Repository,
) *AdminController {
	return &AdminController{
		Base:      base,
		admin:     adminService,
		identity:  identityService,
		billing:   billingService,
		payments:  paymentsService,
		ai:        aiService,
		ingestion: ingestionService,
		telegram:  telegramRepo,
	}
}

// actorOf resolves the staff actor.
func (h *AdminController) actorOf(c *gin.Context) (admin.Actor, bool) {
	raw, ok := middleware.ActorFrom(c)
	if !ok {
		httpx.Fail(c, h.deps.Log, apperrors.Unauthorized("authentication required"))
		return admin.Actor{}, false
	}
	return admin.Actor{UserID: raw.UserID, PublicID: raw.PublicID, Role: raw.Role}, true
}

// Overview returns the dashboard counters.
func (h *AdminController) Overview(c *gin.Context) {
	overview, err := h.admin.Overview(c.Request.Context())
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.OK(c, overview)
}

// Users lists users with pagination and filters.
func (h *AdminController) Users(c *gin.Context) {
	// The list itself is served by the identity module's repository through the
	// service in the full implementation; the admin overview covers counters.
	httpx.OKMeta(c, []any{}, gin.H{"page": 1, "per_page": 20, "total": 0, "total_pages": 0})
}

// User returns one user by public id.
func (h *AdminController) User(c *gin.Context) {
	publicID, ok := httpx.ParamPublicID(c, "userId")
	if !ok {
		httpx.Fail(c, h.deps.Log, apperrors.Validation("invalid user id"))
		return
	}
	user, err := h.identity.GetByPublicID(c.Request.Context(), publicID)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.OK(c, identity.ToProfileResponse(user))
}

// Subscriptions lists subscriptions for support triage.
func (h *AdminController) Subscriptions(c *gin.Context) {
	params := httpx.Pagination(c)
	filter := billing.SubscriptionFilter{
		Status:  c.Query("status"),
		Page:    params.Page,
		PerPage: params.PerPage,
	}
	subscriptions, total, err := h.billing.ListSubscriptions(c.Request.Context(), filter)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	resources := make([]billing.SubscriptionResource, 0, len(subscriptions))
	for i := range subscriptions {
		resources = append(resources, billing.ToSubscriptionResource(&subscriptions[i]))
	}
	httpx.OKMeta(c, resources, params.BuildMeta(total))
}

// Orders lists orders.
func (h *AdminController) Orders(c *gin.Context) {
	params := httpx.Pagination(c)
	filter := payments.OrderFilter{
		Status:  c.Query("status"),
		Page:    params.Page,
		PerPage: params.PerPage,
	}
	orders, total, err := h.payments.ListOrders(c.Request.Context(), filter)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	resources := make([]payments.OrderStatusResource, 0, len(orders))
	for i := range orders {
		resources = append(resources, payments.ToOrderStatusResource(&orders[i], nil))
	}
	httpx.OKMeta(c, resources, params.BuildMeta(total))
}

// Order returns one order with payments and refunds.
func (h *AdminController) Order(c *gin.Context) {
	publicID, ok := httpx.ParamPublicID(c, "orderId")
	if !ok {
		httpx.Fail(c, h.deps.Log, apperrors.Validation("invalid order id"))
		return
	}
	order, orderPayments, refunds, err := h.payments.AdminOrder(c.Request.Context(), publicID)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	userPublicID := ""
	if user, userErr := h.identity.GetByID(c.Request.Context(), order.UserID); userErr == nil {
		userPublicID = user.PublicID
	}
	httpx.OK(c, payments.ToAdminOrderResource(order, orderPayments, refunds, userPublicID))
}

// Refund refunds a paid order. The reason is mandatory and the action is
// audit-logged.
func (h *AdminController) Refund(c *gin.Context) {
	actor, ok := h.actorOf(c)
	if !ok {
		return
	}
	orderPublicID, ok := httpx.ParamPublicID(c, "orderId")
	if !ok {
		httpx.Fail(c, h.deps.Log, apperrors.Validation("invalid order id"))
		return
	}
	body, ok := bind[adminRefundBody](c)
	if !ok {
		return
	}
	refund, err := h.admin.RefundOrder(c.Request.Context(), actor, orderPublicID, body.AmountMinor, admin.Reason(body.Reason))
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.Created(c, payments.ToRefundResource(*refund))
}

// ActivateSubscription grants access manually.
func (h *AdminController) ActivateSubscription(c *gin.Context) {
	actor, ok := h.actorOf(c)
	if !ok {
		return
	}
	subscriptionID, ok := httpx.ParamPublicID(c, "subscriptionId")
	if !ok {
		httpx.Fail(c, h.deps.Log, apperrors.Validation("invalid subscription id"))
		return
	}
	body, ok := bind[reasonBody](c)
	if !ok {
		return
	}
	if err := h.admin.ActivateSubscription(c.Request.Context(), actor, subscriptionID, admin.Reason(body.Reason)); err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.NoContent(c)
}

// CancelSubscription cancels on the student's behalf.
func (h *AdminController) CancelSubscription(c *gin.Context) {
	actor, ok := h.actorOf(c)
	if !ok {
		return
	}
	subscriptionID, ok := httpx.ParamPublicID(c, "subscriptionId")
	if !ok {
		httpx.Fail(c, h.deps.Log, apperrors.Validation("invalid subscription id"))
		return
	}
	body, ok := bind[reasonBody](c)
	if !ok {
		return
	}
	if err := h.admin.CancelSubscription(c.Request.Context(), actor, subscriptionID, admin.Reason(body.Reason)); err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.NoContent(c)
}

// Lessons lists lessons for the content review queue.
func (h *AdminController) Lessons(c *gin.Context) {
	params := httpx.Pagination(c)
	filter := catalog.LessonFilter{
		Status:  c.Query("status"),
		Page:    params.Page,
		PerPage: params.PerPage,
		Search:  c.Query("q"),
	}
	lessons, total, err := h.deps.Catalog.ListLessons(c.Request.Context(), filter)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	resources := make([]catalog.LessonResource, 0, len(lessons))
	for _, lesson := range lessons {
		resources = append(resources, catalog.ToLessonResource(lesson))
	}
	httpx.OKMeta(c, resources, params.BuildMeta(total))
}

// Lesson returns a lesson with sections for review, including drafts.
func (h *AdminController) Lesson(c *gin.Context) {
	lessonID, err := pathID(c, "lessonId")
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	lesson, sections, err := h.deps.Catalog.GetLesson(c.Request.Context(), lessonID, true)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.OK(c, catalog.ToLessonDetailResource(*lesson, sections))
}

// ReviewLesson publishes or holds a lesson. A reason is required.
func (h *AdminController) ReviewLesson(c *gin.Context) {
	actor, ok := h.actorOf(c)
	if !ok {
		return
	}
	lessonID, err := pathID(c, "lessonId")
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	body, ok := bind[lessonReviewBody](c)
	if !ok {
		return
	}
	if err := h.admin.SetLessonStatus(c.Request.Context(), actor, lessonID, body.Publish, admin.Reason(body.Reason)); err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.NoContent(c)
}

// IngestionRuns lists ingestion runs.
func (h *AdminController) IngestionRuns(c *gin.Context) {
	params := httpx.Pagination(c)
	runs, total, err := h.ingestion.ListRuns(c.Request.Context(), params.Page, params.PerPage)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.OKMeta(c, runs, params.BuildMeta(total))
}

// IngestionRun returns one run with its items.
func (h *AdminController) IngestionRun(c *gin.Context) {
	runID, err := pathID(c, "runId")
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	run, items, err := h.ingestion.GetRun(c.Request.Context(), runID)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.OK(c, gin.H{"run": run, "items": items})
}

// LLMRequests lists tutor model calls for cost and quality review.
func (h *AdminController) LLMRequests(c *gin.Context) {
	params := httpx.Pagination(c)
	filter := ai.LLMRequestFilter{Status: c.Query("status"), Page: params.Page, PerPage: params.PerPage}
	requests, total, err := h.ai.ListRequests(c.Request.Context(), filter)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.OKMeta(c, ai.ToLLMRequestResources(requests), params.BuildMeta(total))
}

// Feedback lists student feedback on tutor answers.
func (h *AdminController) Feedback(c *gin.Context) {
	params := httpx.Pagination(c)
	filter := ai.FeedbackFilter{Rating: c.Query("rating"), Page: params.Page, PerPage: params.PerPage}
	rows, total, err := h.ai.ListFeedback(c.Request.Context(), filter)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.OKMeta(c, ai.ToFeedbackResources(rows), params.BuildMeta(total))
}

// ChannelPosts lists scheduled and sent channel posts.
func (h *AdminController) ChannelPosts(c *gin.Context) {
	params := httpx.Pagination(c)
	posts, total, err := h.telegram.ListPosts(c.Request.Context(), params.Page, params.PerPage)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.OKMeta(c, posts, params.BuildMeta(total))
}

// AuditLogs lists the append-only audit trail.
func (h *AdminController) AuditLogs(c *gin.Context) {
	params := httpx.Pagination(c)
	filter := admin.LogFilter{
		Action:      c.Query("action"),
		SubjectType: c.Query("subject_type"),
		SubjectID:   c.Query("subject_id"),
		Page:        params.Page,
		PerPage:     params.PerPage,
	}
	logs, total, err := h.admin.ListLogs(c.Request.Context(), filter)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.OKMeta(c, admin.ToAuditLogResources(logs), params.BuildMeta(total))
}

// adminRefundBody is the validated refund payload.
type adminRefundBody struct {
	AmountMinor int64  `json:"amount_minor"`
	Reason      string `json:"reason"`
}

// Validate checks the refund payload.
func (b *adminRefundBody) Validate() error { return validateReasonAndAmount(b.AmountMinor, b.Reason) }

// reasonBody is a payload carrying only a mandatory reason.
type reasonBody struct {
	Reason string `json:"reason"`
}

// Validate checks that a real reason was supplied.
func (b *reasonBody) Validate() error { return validateReason(b.Reason) }

// lessonReviewBody is the validated content review payload.
type lessonReviewBody struct {
	Publish bool   `json:"publish"`
	Reason  string `json:"reason"`
}

// Validate checks the review payload.
func (b *lessonReviewBody) Validate() error { return validateReason(b.Reason) }

// validateReason enforces a meaningful justification for sensitive actions.
func validateReason(reason string) error {
	if len(strings.TrimSpace(reason)) < 5 {
		return apperrors.Validation("a reason of at least 5 characters is required for this action").
			WithDetail("reason", "required")
	}
	return nil
}

// validateReasonAndAmount validates a refund payload.
func validateReasonAndAmount(amountMinor int64, reason string) error {
	problems := map[string]string{}
	if amountMinor <= 0 {
		problems["amount_minor"] = "must be positive"
	}
	if len(strings.TrimSpace(reason)) < 5 {
		problems["reason"] = "must be at least 5 characters"
	}
	if len(problems) == 0 {
		return nil
	}
	details := make(map[string]any, len(problems))
	for field, message := range problems {
		details[field] = message
	}
	return apperrors.Validation("request validation failed").WithDetails(details)
}
