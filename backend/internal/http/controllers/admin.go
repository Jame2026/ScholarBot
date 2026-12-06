package controllers

import (
	"context"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/http/requests"
	"github.com/Jame2026/ScholarBot/internal/http/resources"
	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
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
	admin     admin.Service
	identity  identity.Service
	billing   billing.Service
	payments  payments.Service
	ai        ai.Service
	ingestion ingestion.Service
	telegram  telegram.Repository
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
		resources.Fail(c, h.deps.Log, apperrors.Unauthorized("authentication required"))
		return admin.Actor{}, false
	}
	return admin.Actor{UserID: raw.UserID, PublicID: raw.PublicID, Roles: raw.Roles, Permissions: raw.Permissions}, true
}

// Overview returns the dashboard counters.
func (h *AdminController) Overview(c *gin.Context) {
	overview, err := h.admin.Overview(c.Request.Context())
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OK(c, resources.ToOverviewResource(overview))
}

// Users lists users with pagination and filters.
func (h *AdminController) Users(c *gin.Context) {
	params := resources.Pagination(c)
	users, total, err := h.identity.ListUsers(c.Request.Context(), identity.UserFilter{
		Search:  c.Query("q"),
		Role:    c.Query("role"),
		Status:  c.Query("status"),
		Page:    params.Page,
		PerPage: params.PerPage,
	})
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	ids := make([]int64, 0, len(users))
	for i := range users {
		ids = append(ids, users[i].ID)
	}
	roles, err := h.identity.RolesOfUsers(c.Request.Context(), ids)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	out := make([]resources.ProfileResponse, 0, len(users))
	for i := range users {
		out = append(out, resources.ToProfileResponse(&users[i], roles[users[i].ID]))
	}
	resources.OKMeta(c, out, params.BuildMeta(total))
}

// User returns one user by public id.
func (h *AdminController) User(c *gin.Context) {
	publicID, ok := resources.ParamPublicID(c, "userId")
	if !ok {
		resources.Fail(c, h.deps.Log, apperrors.Validation("invalid user id"))
		return
	}
	user, err := h.identity.GetByPublicID(c.Request.Context(), publicID)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	roles, err := h.identity.RolesOf(c.Request.Context(), user.ID)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OK(c, resources.ToProfileResponse(user, roles))
}

// GrantRole handles PUT /admin/v1/users/:userId/roles/:role.
func (h *AdminController) GrantRole(c *gin.Context) {
	h.changeRole(c, h.admin.GrantUserRole)
}

// RevokeRole handles DELETE /admin/v1/users/:userId/roles/:role.
func (h *AdminController) RevokeRole(c *gin.Context) {
	h.changeRole(c, h.admin.RevokeUserRole)
}

func (h *AdminController) changeRole(c *gin.Context, change func(context.Context, admin.Actor, string, string, admin.Reason) error) {
	actor, ok := h.actorOf(c)
	if !ok {
		return
	}
	userID, ok := resources.ParamPublicID(c, "userId")
	if !ok {
		resources.Fail(c, h.deps.Log, apperrors.Validation("invalid user id"))
		return
	}
	body, ok := bind[requests.ReasonRequest](c)
	if !ok {
		return
	}
	if err := change(c.Request.Context(), actor, userID, c.Param("role"), admin.Reason(body.Reason)); err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.NoContent(c)
}

// Subscriptions lists subscriptions for support triage.
func (h *AdminController) Subscriptions(c *gin.Context) {
	params := resources.Pagination(c)
	filter := billing.SubscriptionFilter{
		Status:  c.Query("status"),
		Page:    params.Page,
		PerPage: params.PerPage,
	}
	subscriptions, total, err := h.billing.ListSubscriptions(c.Request.Context(), filter)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OKMeta(c, resources.ToSubscriptionResources(subscriptions), params.BuildMeta(total))
}

// Orders lists orders.
func (h *AdminController) Orders(c *gin.Context) {
	params := resources.Pagination(c)
	filter := payments.OrderFilter{
		Status:  c.Query("status"),
		Page:    params.Page,
		PerPage: params.PerPage,
	}
	orders, total, err := h.payments.ListOrders(c.Request.Context(), filter)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OKMeta(c, resources.ToAdminOrderSummaryResources(orders), params.BuildMeta(total))
}

// Order returns one order with payments and refunds.
func (h *AdminController) Order(c *gin.Context) {
	publicID, ok := resources.ParamPublicID(c, "orderId")
	if !ok {
		resources.Fail(c, h.deps.Log, apperrors.Validation("invalid order id"))
		return
	}
	order, orderPayments, refunds, err := h.payments.AdminOrder(c.Request.Context(), publicID)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	userPublicID := ""
	if user, userErr := h.identity.GetByID(c.Request.Context(), order.UserID); userErr == nil {
		userPublicID = user.PublicID
	}
	resources.OK(c, resources.ToAdminOrderResource(order, orderPayments, refunds, userPublicID))
}

// Refund refunds a paid order. The reason is mandatory and the action is
// audit-logged.
func (h *AdminController) Refund(c *gin.Context) {
	actor, ok := h.actorOf(c)
	if !ok {
		return
	}
	orderPublicID, ok := resources.ParamPublicID(c, "orderId")
	if !ok {
		resources.Fail(c, h.deps.Log, apperrors.Validation("invalid order id"))
		return
	}
	body, ok := bind[requests.RefundRequest](c)
	if !ok {
		return
	}
	refund, err := h.admin.RefundOrder(c.Request.Context(), actor, orderPublicID, body.AmountMinor, admin.Reason(body.Reason))
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.Created(c, resources.ToRefundResource(*refund))
}

// ActivateSubscription grants access manually.
func (h *AdminController) ActivateSubscription(c *gin.Context) {
	actor, ok := h.actorOf(c)
	if !ok {
		return
	}
	subscriptionID, ok := resources.ParamPublicID(c, "subscriptionId")
	if !ok {
		resources.Fail(c, h.deps.Log, apperrors.Validation("invalid subscription id"))
		return
	}
	body, ok := bind[requests.SubscriptionActionRequest](c)
	if !ok {
		return
	}
	if err := h.admin.ActivateSubscription(c.Request.Context(), actor, subscriptionID, admin.Reason(body.Reason)); err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.NoContent(c)
}

// CancelSubscription cancels on the student's behalf.
func (h *AdminController) CancelSubscription(c *gin.Context) {
	actor, ok := h.actorOf(c)
	if !ok {
		return
	}
	subscriptionID, ok := resources.ParamPublicID(c, "subscriptionId")
	if !ok {
		resources.Fail(c, h.deps.Log, apperrors.Validation("invalid subscription id"))
		return
	}
	body, ok := bind[requests.SubscriptionActionRequest](c)
	if !ok {
		return
	}
	if err := h.admin.CancelSubscription(c.Request.Context(), actor, subscriptionID, admin.Reason(body.Reason)); err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.NoContent(c)
}

// Lessons lists lessons for the content review queue.
func (h *AdminController) Lessons(c *gin.Context) {
	params := resources.Pagination(c)
	filter := catalog.LessonFilter{
		Status:  c.Query("status"),
		Page:    params.Page,
		PerPage: params.PerPage,
		Search:  c.Query("q"),
	}
	lessons, total, err := h.deps.Catalog.ListLessons(c.Request.Context(), filter)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OKMeta(c, resources.ToLessonResources(lessons), params.BuildMeta(total))
}

// Lesson returns a lesson with sections for review, including drafts.
func (h *AdminController) Lesson(c *gin.Context) {
	lessonID, err := pathID(c, "lessonId")
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	lesson, sections, err := h.deps.Catalog.GetLesson(c.Request.Context(), lessonID, true)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OK(c, resources.ToLessonDetailResource(*lesson, sections))
}

// ReviewLesson publishes or holds a lesson. A reason is required.
func (h *AdminController) ReviewLesson(c *gin.Context) {
	actor, ok := h.actorOf(c)
	if !ok {
		return
	}
	lessonID, err := pathID(c, "lessonId")
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	body, ok := bind[requests.LessonReviewRequest](c)
	if !ok {
		return
	}
	if err := h.admin.SetLessonStatus(c.Request.Context(), actor, lessonID, body.Publish, admin.Reason(body.Reason)); err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.NoContent(c)
}

// IngestionRuns lists ingestion runs.
func (h *AdminController) IngestionRuns(c *gin.Context) {
	params := resources.Pagination(c)
	runs, total, err := h.ingestion.ListRuns(c.Request.Context(), params.Page, params.PerPage)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OKMeta(c, resources.ToIngestionRunResources(runs), params.BuildMeta(total))
}

// IngestionRun returns one run with its items.
func (h *AdminController) IngestionRun(c *gin.Context) {
	runID, err := pathID(c, "runId")
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	run, items, err := h.ingestion.GetRun(c.Request.Context(), runID)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OK(c, resources.IngestionRunDetailResource{
		Run:   resources.ToIngestionRunResource(*run),
		Items: resources.ToIngestionRunItemResources(items),
	})
}

// LLMRequests lists tutor model calls for cost and quality review.
func (h *AdminController) LLMRequests(c *gin.Context) {
	params := resources.Pagination(c)
	filter := ai.LLMRequestFilter{Status: c.Query("status"), Page: params.Page, PerPage: params.PerPage}
	requestsRows, total, err := h.ai.ListRequests(c.Request.Context(), filter)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OKMeta(c, resources.ToLLMRequestResources(requestsRows), params.BuildMeta(total))
}

// Feedback lists student feedback on tutor answers.
func (h *AdminController) Feedback(c *gin.Context) {
	params := resources.Pagination(c)
	filter := ai.FeedbackFilter{Rating: c.Query("rating"), Page: params.Page, PerPage: params.PerPage}
	rows, total, err := h.ai.ListFeedback(c.Request.Context(), filter)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OKMeta(c, resources.ToFeedbackResources(rows), params.BuildMeta(total))
}

// ChannelPosts lists scheduled and sent channel posts.
func (h *AdminController) ChannelPosts(c *gin.Context) {
	params := resources.Pagination(c)
	posts, total, err := h.telegram.ListPosts(c.Request.Context(), params.Page, params.PerPage)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OKMeta(c, resources.ToChannelPostResources(posts), params.BuildMeta(total))
}

// AuditLogs lists the append-only audit trail.
func (h *AdminController) AuditLogs(c *gin.Context) {
	params := resources.Pagination(c)
	filter := admin.LogFilter{
		Action:      c.Query("action"),
		SubjectType: c.Query("subject_type"),
		SubjectID:   c.Query("subject_id"),
		Page:        params.Page,
		PerPage:     params.PerPage,
	}
	logs, total, err := h.admin.ListLogs(c.Request.Context(), filter)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OKMeta(c, resources.ToAuditLogResources(logs), params.BuildMeta(total))
}
