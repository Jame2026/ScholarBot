package telegram

import (
	"context"
	"errors"
	"log/slog"
	"strings"
	"time"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/kernel/khmer"
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
	"github.com/Jame2026/ScholarBot/internal/modules/notifications"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
)

// CatalogReader resolves the lesson browsing tree for the /lessons command.
type CatalogReader interface {
	ListGrades(ctx context.Context) ([]GradeRef, error)
	ListSubjects(ctx context.Context) ([]SubjectRef, error)
}

// GradeRef is a grade the bot can show.
type GradeRef struct {
	ID   int64
	Name string
}

// SubjectRef is a subject the bot can show.
type SubjectRef struct {
	ID   int64
	Name string
}

// TutorRunner answers a question asynchronously for the bot.
type TutorRunner interface {
	AskAsync(ctx context.Context, userID int64, question string, gradeID *int64) error
}

// Locale provides the bot's localized strings. Text never lives in handlers.
type Locale interface {
	// Translate returns the message for key in the given locale, with placeholders
	// already substituted.
	Translate(locale, key string, values map[string]string) string
}

// HandlerDeps are the collaborators every bot handler needs.
type HandlerDeps struct {
	Repo       Repository
	Identity   identity.Service
	Client     Client
	Notifier   notifications.Service
	Catalog    CatalogReader
	Tutor      TutorRunner
	Locale     Locale
	Jobs       queue.Queue
	Clock      clock.Clock
	Log        *slog.Logger
	MiniAppURL string
}

// Handler routes inbound Telegram messages and inline callbacks to services.
// Handlers contain no business rules: they parse, call one service method and
// format the reply.
type Handler struct {
	deps HandlerDeps
}

// NewHandler builds the bot handler router.
func NewHandler(deps HandlerDeps) *Handler {
	if deps.Log == nil {
		deps.Log = slog.Default()
	}
	return &Handler{deps: deps}
}

// HandleUpdate dedupes and processes one webhook update. It returns nil for a
// duplicate delivery so the webhook can still acknowledge quickly.
func (h *Handler) HandleUpdate(ctx context.Context, body []byte) error {
	message, err := ParseUpdate(body)
	if err != nil {
		// Malformed updates are acknowledged and dropped: returning an error would
		// make Telegram retry a payload we can never process.
		h.deps.Log.WarnContext(ctx, "telegram: dropping malformed update", slog.String("error", err.Error()))
		return nil
	}

	isNew, err := h.deps.Repo.RecordUpdate(ctx, message.UpdateID, h.deps.Clock.Now())
	if err != nil {
		return err
	}
	if !isNew {
		h.deps.Log.InfoContext(ctx, "telegram: duplicate update ignored",
			slog.Int64("telegram_update_id", message.UpdateID))
		return nil
	}

	if message.Kind == UpdateKindOther {
		_ = h.deps.Repo.MarkUpdateProcessed(ctx, message.UpdateID, UpdateIgnored, h.deps.Clock.Now())
		return nil
	}
	if message.ChatID == 0 {
		_ = h.deps.Repo.MarkUpdateProcessed(ctx, message.UpdateID, UpdateIgnored, h.deps.Clock.Now())
		return nil
	}

	processErr := h.process(ctx, message)
	status := UpdateProcessed
	if processErr != nil {
		status = UpdateFailed
		h.deps.Log.ErrorContext(ctx, "telegram: update failed",
			slog.Int64("telegram_update_id", message.UpdateID),
			slog.String("error", processErr.Error()))
	}
	if err := h.deps.Repo.MarkUpdateProcessed(ctx, message.UpdateID, status, h.deps.Clock.Now()); err != nil {
		h.deps.Log.WarnContext(ctx, "telegram: failed to mark update", slog.String("error", err.Error()))
	}
	// The failure is recorded; returning nil prevents an endless Telegram retry of
	// a deterministic failure.
	return nil
}

// process routes one update to its handler.
func (h *Handler) process(ctx context.Context, message InboundMessage) error {
	user, account, err := h.deps.Identity.EnsureTelegramUser(ctx, identity.TelegramIdentity{
		TelegramUserID: message.TelegramUserID,
		Username:       message.Username,
		FirstName:      message.FirstName,
		LastName:       message.LastName,
		ChatID:         message.ChatID,
		LanguageCode:   message.LanguageCode,
	})
	if err != nil {
		return err
	}
	// Recording activity is best-effort: it must never reject the student's command.
	_ = h.deps.Identity.TouchLastSeen(ctx, user.ID)

	if message.Kind == UpdateKindCallback {
		return h.handleCallback(ctx, user, account, message)
	}

	if message.Command != "" {
		return h.handleCommand(ctx, user, account, message)
	}

	// A plain message inside an active flow continues that flow; otherwise it is
	// treated as a tutor question.
	if state, ok := h.activeState(ctx, account.ID); ok {
		return h.continueFlow(ctx, user, account, state, message.Text)
	}
	if strings.TrimSpace(message.Text) == "" {
		return h.send(ctx, message.ChatID, user.Locale, "bot.help.prompt", nil)
	}
	return h.askTutor(ctx, user, message)
}

// handleCommand dispatches a slash command.
func (h *Handler) handleCommand(ctx context.Context, user *identity.User, account *identity.TelegramAccount, message InboundMessage) error {
	switch message.Command {
	case "start":
		return h.handleStart(ctx, user, account, message)
	case "lessons":
		return h.handleLessons(ctx, user, message)
	case "ask":
		return h.askTutor(ctx, user, message)
	case "subscribe":
		return h.handleSubscribe(ctx, user, message)
	case "account":
		return h.handleAccount(ctx, user, message)
	case "help":
		return h.handleHelp(ctx, user, message)
	default:
		return h.send(ctx, message.ChatID, user.Locale, "bot.command.unknown", map[string]string{
			"command": message.Command,
		})
	}
}

// handleStart greets the student and begins onboarding when the grade is unset.
func (h *Handler) handleStart(ctx context.Context, user *identity.User, account *identity.TelegramAccount, message InboundMessage) error {
	if user.GradeID == nil {
		if err := h.beginGradeOnboarding(ctx, user, account, message); err != nil {
			return err
		}
	}
	return h.send(ctx, message.ChatID, user.Locale, "bot.start.welcome", map[string]string{
		"name":    khmer.EscapeHTML(user.DisplayName),
		"nameapp": h.deps.MiniAppURL,
	})
}

// beginGradeOnboarding stores the onboarding state and asks for the grade. The
// state is keyed by the Telegram account row, which is what identifies the chat.
func (h *Handler) beginGradeOnboarding(ctx context.Context, user *identity.User, account *identity.TelegramAccount, message InboundMessage) error {
	if saveErr := h.deps.Repo.SaveState(ctx, &ConversationState{
		TelegramAccountID: account.ID,
		StateKey:          StateOnboardingGrade,
		Data:              "{}",
		ExpiresAt:         h.deps.Clock.Now().Add(24 * time.Hour),
	}); saveErr != nil {
		h.deps.Log.WarnContext(ctx, "telegram: failed to save onboarding state", slog.String("error", saveErr.Error()))
	}
	return h.send(ctx, message.ChatID, user.Locale, "bot.onboarding.chooseGrade", nil)
}

// handleLessons shows the catalog entry points.
func (h *Handler) handleLessons(ctx context.Context, user *identity.User, message InboundMessage) error {
	if h.deps.Catalog == nil {
		return h.send(ctx, message.ChatID, user.Locale, "bot.lessons.unavailable", nil)
	}
	if h.deps.MiniAppURL != "" {
		return h.send(ctx, message.ChatID, user.Locale, "bot.lessons.openApp", map[string]string{
			"url": khmer.EscapeHTML(h.deps.MiniAppURL),
		})
	}
	grades, err := h.deps.Catalog.ListGrades(ctx)
	if err != nil {
		return err
	}
	if len(grades) == 0 {
		return h.send(ctx, message.ChatID, user.Locale, "bot.lessons.empty", nil)
	}
	var builder strings.Builder
	builder.WriteString(h.deps.Locale.Translate(user.Locale, "bot.lessons.title", nil))
	for _, grade := range grades {
		builder.WriteString("\n• ")
		builder.WriteString(khmer.EscapeHTML(grade.Name))
	}
	return h.sendRaw(ctx, message.ChatID, builder.String())
}

// handleSubscribe sends the pricing entry point.
func (h *Handler) handleSubscribe(ctx context.Context, user *identity.User, message InboundMessage) error {
	return h.send(ctx, message.ChatID, user.Locale, "bot.subscribe.prompt", map[string]string{
		"url": khmer.EscapeHTML(h.deps.MiniAppURL + "/subscription"),
	})
}

// handleAccount shows the student's account summary.
func (h *Handler) handleAccount(ctx context.Context, user *identity.User, message InboundMessage) error {
	return h.send(ctx, message.ChatID, user.Locale, "bot.account.summary", map[string]string{
		"name": khmer.EscapeHTML(user.DisplayName),
		"id":   khmer.EscapeHTML(user.PublicID),
	})
}

// handleHelp lists the available commands.
func (h *Handler) handleHelp(ctx context.Context, user *identity.User, message InboundMessage) error {
	return h.send(ctx, message.ChatID, user.Locale, "bot.help.commands", nil)
}

// askTutor enqueues the question for asynchronous answering. The worker shows the
// typing indicator and sends the answer, so the webhook returns immediately.
func (h *Handler) askTutor(ctx context.Context, user *identity.User, message InboundMessage) error {
	question := strings.TrimSpace(message.Text)
	if message.Command == "ask" {
		question = strings.TrimSpace(message.CommandArguments)
	}
	if question == "" {
		return h.send(ctx, message.ChatID, user.Locale, "bot.ask.empty", nil)
	}
	if h.deps.Tutor == nil {
		return h.send(ctx, message.ChatID, user.Locale, "bot.ask.unavailable", nil)
	}
	if err := h.deps.Tutor.AskAsync(ctx, user.ID, question, user.GradeID); err != nil {
		if apperrors.Is(err, apperrors.CodeQuotaExceeded) {
			return h.send(ctx, message.ChatID, user.Locale, "bot.ask.quotaExceeded", map[string]string{
				"url": khmer.EscapeHTML(h.deps.MiniAppURL + "/subscription"),
			})
		}
		return err
	}
	return h.send(ctx, message.ChatID, user.Locale, "bot.ask.thinking", nil)
}

// handleCallback handles inline keyboard taps.
func (h *Handler) handleCallback(ctx context.Context, user *identity.User, account *identity.TelegramAccount, message InboundMessage) error {
	if h.deps.Client != nil && message.CallbackQueryID != "" {
		if err := h.deps.Client.AnswerCallbackQuery(ctx, message.CallbackQueryID, ""); err != nil {
			h.deps.Log.WarnContext(ctx, "telegram: failed to answer callback", slog.String("error", err.Error()))
		}
	}

	namespace, value, found := strings.Cut(message.CallbackData, ":")
	if !found {
		return nil
	}
	switch namespace {
	case "grade":
		return h.selectGrade(ctx, user, account, message, value)
	case "subject":
		return h.selectSubject(ctx, user, account, message, value)
	case "plan":
		return h.send(ctx, message.ChatID, user.Locale, "bot.subscribe.openCheckout", map[string]string{
			"url": khmer.EscapeHTML(h.deps.MiniAppURL + "/checkout?plan=" + value),
		})
	default:
		return nil
	}
}

// selectGrade stores the student's grade and completes onboarding.
func (h *Handler) selectGrade(ctx context.Context, user *identity.User, account *identity.TelegramAccount, message InboundMessage, value string) error {
	gradeID, parseErr := parseID(value)
	if parseErr != nil {
		return h.send(ctx, message.ChatID, user.Locale, "bot.common.invalidChoice", nil)
	}
	if _, err := h.deps.Identity.UpdateProfile(ctx, user.ID, "", &gradeID, ""); err != nil {
		return err
	}
	_ = h.deps.Repo.ClearState(ctx, account.ID, StateOnboardingGrade)
	return h.send(ctx, message.ChatID, user.Locale, "bot.onboarding.gradeSaved", nil)
}

// selectSubject acknowledges a subject choice.
func (h *Handler) selectSubject(ctx context.Context, user *identity.User, account *identity.TelegramAccount, message InboundMessage, value string) error {
	_ = h.deps.Repo.ClearState(ctx, account.ID, StateChooseSubject)
	return h.send(ctx, message.ChatID, user.Locale, "bot.lessons.subjectSelected", map[string]string{
		"subject": khmer.EscapeHTML(value),
	})
}

// activeState returns the student's current multi-step state, if unexpired.
func (h *Handler) activeState(ctx context.Context, telegramAccountID int64) (*ConversationState, bool) {
	state, err := h.deps.Repo.FindState(ctx, telegramAccountID, StateOnboardingGrade)
	if err != nil {
		return nil, false
	}
	if h.deps.Clock.Now().After(state.ExpiresAt) {
		_ = h.deps.Repo.ClearState(ctx, telegramAccountID, StateOnboardingGrade)
		return nil, false
	}
	return state, true
}

// continueFlow advances an in-progress flow with the student's free text.
func (h *Handler) continueFlow(ctx context.Context, user *identity.User, account *identity.TelegramAccount, state *ConversationState, text string) error {
	switch state.StateKey {
	case StateOnboardingGrade:
		return h.send(ctx, account.ChatID, user.Locale, "bot.onboarding.useButtons", nil)
	default:
		_ = h.deps.Repo.ClearState(ctx, account.ID, state.StateKey)
		return h.send(ctx, account.ChatID, user.Locale, "bot.common.stateReset", nil)
	}
}

// send renders a localized template and delivers it.
func (h *Handler) send(ctx context.Context, chatID int64, locale, key string, values map[string]string) error {
	text := h.deps.Locale.Translate(locale, key, values)
	return h.sendRaw(ctx, chatID, text)
}

// sendRaw delivers pre-rendered text, splitting it if it exceeds the limit.
func (h *Handler) sendRaw(ctx context.Context, chatID int64, text string) error {
	text = strings.TrimSpace(text)
	if text == "" {
		return nil
	}
	if khmer.CountGraphemes(text) <= MaxMessageLength-100 {
		if _, err := h.deps.Client.SendMessage(ctx, chatID, text); err != nil {
			return err
		}
		return nil
	}
	for _, chunk := range khmer.Chunk(text, 1500, 40) {
		if _, err := h.deps.Client.SendMessage(ctx, chatID, chunk); err != nil {
			return err
		}
	}
	return nil
}

// parseID parses a decimal id from callback data.
func parseID(value string) (int64, error) {
	var id int64
	for _, r := range value {
		if r < '0' || r > '9' {
			return 0, errors.New("telegram: invalid id")
		}
		id = id*10 + int64(r-'0')
	}
	if id == 0 {
		return 0, errors.New("telegram: invalid id")
	}
	return id, nil
}
