package app

import (
	"context"
	"fmt"
	"strings"

	"github.com/Jame2026/ScholarBot/internal/config"
	"github.com/Jame2026/ScholarBot/internal/modules/admin"
	"github.com/Jame2026/ScholarBot/internal/modules/ai"
	"github.com/Jame2026/ScholarBot/internal/modules/billing"
	"github.com/Jame2026/ScholarBot/internal/modules/catalog"
	"github.com/Jame2026/ScholarBot/internal/modules/ingestion"
	"github.com/Jame2026/ScholarBot/internal/modules/ingestion/parser"
	"github.com/Jame2026/ScholarBot/internal/modules/notifications"
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
	"github.com/Jame2026/ScholarBot/internal/modules/telegram"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
)

// wireRemaining finishes wiring the modules that depend on the AI and ingestion
// graph, which is built last in New.
func (c *Container) wireRemaining(cfg *config.Config) error {
	ingestionRepo := ingestion.NewRepository(c.DB)
	parserRegistry := parser.NewRegistry(parser.Docx{})

	ingestionService := ingestion.NewService(
		ingestionRepo,
		ingestion.GormTransactor{DB: c.DB, Repo: ingestionRepo},
		func(filename string) (ingestion.FileParser, error) { return parserRegistry.For(filename) },
		&embeddingEnqueuer{jobs: c.Queue},
		ingestion.Config{AutoPublish: cfg.Ingest.AutoPublish},
		c.Clock,
		c.Log,
	)
	c.Ingestion = ingestionService

	// The bot handler enqueues tutor answers so the webhook returns in milliseconds.
	telegramRepo := telegram.NewRepository(c.DB)
	c.Telegram = telegram.NewHandler(telegram.HandlerDeps{
		Repo:       telegramRepo,
		Identity:   c.Identity,
		Client:     c.TelegramBot,
		Notifier:   c.Notifications,
		Catalog:    &catalogReader{service: c.Catalog},
		Tutor:      &tutorEnqueuer{jobs: c.Queue},
		Locale:     &localeTranslator{},
		Jobs:       c.Queue,
		Clock:      c.Clock,
		Log:        c.Log,
		MiniAppURL: cfg.Telegram.MiniAppURL,
	})

	// Payments notifies billing when an order is paid: activation never happens
	// inside the payments module.
	paymentsRepo := payments.NewRepository(c.DB)
	paymentsService := payments.NewService(
		paymentsRepo,
		payments.GormTransactor{DB: c.DB, Repo: paymentsRepo},
		c.Gateways,
		&priceQuoter{billing: c.Billing},
		&paidOrderHandler{billing: c.Billing},
		c.Queue,
		c.IDs,
		c.Clock,
		c.Log,
		cfg.Payments.OrderTTL,
	)
	c.Payments = paymentsService

	c.Admin = admin.NewService(admin.NewRepository(c.DB), admin.Collaborators{
		Users:         admin.IdentityAdapter{Service: c.Identity},
		Billing:       admin.BillingAdapter{Service: c.Billing},
		Payments:      admin.PaymentAdapter{Service: paymentsService},
		Catalog:       admin.CatalogAdapter{Service: c.Catalog},
		AI:            admin.AIAdapter{Service: c.AI},
		Notifications: admin.NotificationsAdapter{Service: c.Notifications},
	}, c.Log)

	return nil
}

// catalogReader adapts the catalog service for bot browsing.
type catalogReader struct {
	service catalog.Service
}

// ListGrades returns grades for the bot.
func (r *catalogReader) ListGrades(ctx context.Context) ([]telegram.GradeRef, error) {
	grades, err := r.service.ListGrades(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]telegram.GradeRef, 0, len(grades))
	for _, grade := range grades {
		name := grade.NameKm
		if name == "" {
			name = grade.NameEn
		}
		out = append(out, telegram.GradeRef{ID: grade.ID, Name: name})
	}
	return out, nil
}

// ListSubjects returns subjects for the bot.
func (r *catalogReader) ListSubjects(ctx context.Context) ([]telegram.SubjectRef, error) {
	subjects, err := r.service.ListSubjects(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]telegram.SubjectRef, 0, len(subjects))
	for _, subject := range subjects {
		name := subject.NameKm
		if name == "" {
			name = subject.NameEn
		}
		out = append(out, telegram.SubjectRef{ID: subject.ID, Name: name})
	}
	return out, nil
}

// tutorEnqueuer hands a question to the worker so the bot webhook never waits on
// a model call.
type tutorEnqueuer struct {
	jobs queue.Queue
}

// tutorAnswerPayload is the job payload: ids and the question only.
type tutorAnswerPayload struct {
	UserID   int64  `json:"user_id"`
	Question string `json:"question"`
	GradeID  *int64 `json:"grade_id,omitempty"`
	ChatID   int64  `json:"chat_id"`
}

// AskAsync queues a tutor answer job.
func (t *tutorEnqueuer) AskAsync(ctx context.Context, userID int64, question string, gradeID *int64) error {
	_, err := t.jobs.Enqueue(ctx, queue.JobTutorAnswer, tutorAnswerPayload{
		UserID:   userID,
		Question: question,
		GradeID:  gradeID,
	})
	return err
}

// embeddingEnqueuer queues lesson embeddings after ingestion commits.
type embeddingEnqueuer struct {
	jobs queue.Queue
}

// EnqueueLessonEmbedding queues an embedding job for one lesson.
func (e *embeddingEnqueuer) EnqueueLessonEmbedding(ctx context.Context, lessonID int64) error {
	_, err := e.jobs.Enqueue(ctx, queue.JobEmbedLesson, map[string]any{"lesson_id": lessonID})
	return err
}

// priceQuoter adapts billing for the payments module.
type priceQuoter struct {
	billing billing.Service
}

// QuotePrice resolves the authoritative price for a plan price id.
func (q *priceQuoter) QuotePrice(ctx context.Context, planPriceID int64) (int64, string, int64, bool, error) {
	plan, price, err := q.billing.ResolvePrice(ctx, planPriceID)
	if err != nil {
		return 0, "", 0, false, err
	}
	return price.AmountMinor, price.Currency, plan.ID, plan.IsActive && price.IsActive, nil
}

// paidOrderHandler activates or renews the subscription for a paid order. Both
// billing transitions are idempotent, so a replayed webhook is harmless.
type paidOrderHandler struct {
	billing billing.Service
}

// HandleOrderPaid activates the pending subscription or renews an active one.
func (h *paidOrderHandler) HandleOrderPaid(ctx context.Context, event payments.PaidEvent) error {
	if event.SubscriptionID == nil {
		// An order with no subscription means the checkout never linked one; the
		// payment is still recorded and reconciliation can flag it for support.
		return nil
	}
	sub, err := h.billing.SubscriptionByID(ctx, *event.SubscriptionID)
	if err != nil {
		return err
	}
	if sub.Status == billing.StatusActive {
		_, err = h.billing.Renew(ctx, sub.ID, "renewal payment "+event.OrderPublicID)
		return err
	}
	_, err = h.billing.Activate(ctx, sub.ID, "payment "+event.OrderPublicID)
	return err
}

// localeTranslator renders bot text from the embedded Khmer/English catalogs.
type localeTranslator struct{}

// Translate returns the localized message for a key.
func (l *localeTranslator) Translate(locale, key string, values map[string]string) string {
	return botCopy(locale, key, values)
}

// botCopy is the bot's message catalog. Bot text lives here rather than inside
// handlers so no user-facing string is hard-coded in logic, per CONVENTIONS.md §8.
func botCopy(locale, key string, values map[string]string) string {
	khmerCopy := map[string]string{
		"bot.start.welcome":            "សួស្តី {{name}}! សូមស្វាគមន៍មកកាន់ ScholarBot។ ចុចតំណដើម្បីបើកកម្មវិធី៖ {{nameapp}}",
		"bot.onboarding.chooseGrade":   "សូមជ្រើសរើសថ្នាក់របស់អ្នក ដើម្បីឱ្យខ្ញុំណែនាំមេរៀនត្រឹមត្រូវ។",
		"bot.onboarding.gradeSaved":    "អរគុណ! ថ្នាក់របស់អ្នកត្រូវបានរក្សាទុក។",
		"bot.onboarding.useButtons":    "សូមចុចប៊ូតុងខាងក្រោម ដើម្បីជ្រើសរើសថ្នាក់។",
		"bot.lessons.title":            "មេរៀនដែលមាន៖",
		"bot.lessons.empty":            "មិនទាន់មានមេរៀននៅឡើយទេ។",
		"bot.lessons.unavailable":      "សេវាមេរៀនមិនទាន់អាចប្រើបានទេ។",
		"bot.lessons.openApp":          "បើកកម្មវិធីដើម្បីអានមេរៀន៖ {{url}}",
		"bot.lessons.subjectSelected":  "មុខវិជ្ជាដែលបានជ្រើសរើស៖ {{subject}}",
		"bot.subscribe.prompt":         "សូមមើលគម្រោងជាវ និងរង្វាន់៖ {{url}}",
		"bot.subscribe.openCheckout":   "បន្តទូទាត់៖ {{url}}",
		"bot.account.summary":          "គណនី៖ {{name}}\nលេខសម្គាល់៖ {{id}}",
		"bot.help.commands":            "ពាក្យបញ្ជា៖ /start /lessons /ask /subscribe /account /help",
		"bot.help.prompt":              "សូមសួរសំណួរអំពីមេរៀន ឬវាយ /help ដើម្បីមើលពាក្យបញ្ជា។",
		"bot.ask.empty":                "សូមសរសេរសំណួររបស់អ្នកបន្ទាប់ពី /ask។",
		"bot.ask.unavailable":          "សេវាគ្រូ AI មិនទាន់អាចប្រើបានទេ។",
		"bot.ask.thinking":             "កំពុងគិត... សូមរង់ចាំបន្តិច។",
		"bot.ask.quotaExceeded":        "អ្នកបានប្រើសំណួរប្រចាំថ្ងៃអស់ហើយ។ សូមធ្វើឱ្យប្រសើរ៖ {{url}}",
		"bot.command.unknown":          "ពាក្យបញ្ជា /{{command}} មិនស្គាល់ទេ។ វាយ /help ដើម្បីមើលពាក្យបញ្ជា។",
		"bot.common.invalidChoice":     "ជម្រើសមិនត្រឹមត្រូវ។ សូមព្យាយាមម្តងទៀត។",
		"bot.common.stateReset":        "សូមចាប់ផ្តើមឡើងវិញដោយ /start។",
	}
	englishCopy := map[string]string{
		"bot.start.welcome":           "Hello {{name}}! Welcome to ScholarBot. Open the app: {{nameapp}}",
		"bot.onboarding.chooseGrade":  "Choose your grade so I can show the right lessons.",
		"bot.onboarding.gradeSaved":   "Thanks! Your grade has been saved.",
		"bot.onboarding.useButtons":   "Please use the buttons below to choose your grade.",
		"bot.lessons.title":           "Available lessons:",
		"bot.lessons.empty":           "No lessons yet.",
		"bot.lessons.unavailable":     "Lessons are not available yet.",
		"bot.lessons.openApp":         "Open the app to read lessons: {{url}}",
		"bot.lessons.subjectSelected": "Selected subject: {{subject}}",
		"bot.subscribe.prompt":        "See plans and entitlements: {{url}}",
		"bot.subscribe.openCheckout":  "Continue to payment: {{url}}",
		"bot.account.summary":         "Account: {{name}}\nID: {{id}}",
		"bot.help.commands":           "Commands: /start /lessons /ask /subscribe /account /help",
		"bot.help.prompt":             "Ask a question about a lesson, or type /help for commands.",
		"bot.ask.empty":               "Please write your question after /ask.",
		"bot.ask.unavailable":         "The AI tutor is not available yet.",
		"bot.ask.thinking":            "Thinking... one moment please.",
		"bot.ask.quotaExceeded":       "You have reached today's question limit. Upgrade: {{url}}",
		"bot.command.unknown":         "Unknown command /{{command}}. Type /help for the list.",
		"bot.common.invalidChoice":    "Invalid choice. Please try again.",
		"bot.common.stateReset":       "Please start again with /start.",
	}

	catalog := khmerCopy
	if strings.HasPrefix(strings.ToLower(locale), "en") {
		catalog = englishCopy
	}
	template, ok := catalog[key]
	if !ok {
		template = khmerCopy[key]
	}
	if template == "" {
		return ""
	}
	out := template
	for name, value := range values {
		out = strings.ReplaceAll(out, "{{"+name+"}}", value)
	}
	return out
}

// ensure notifications stays referenced by the container contract.
var _ notifications.Service = nil
var _ fmt.Stringer = nil
var _ ai.Service = nil
