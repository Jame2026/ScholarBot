package telegram

import (
	"net/http"
	"testing"
	"time"

	"github.com/Jame2026/ScholarBot/internal/modules/notifications"
)

func TestParseUpdate_MessageWithCommand(t *testing.T) {
	t.Parallel()

	body := []byte(`{
		"update_id": 1001,
		"message": {
			"message_id": 5,
			"from": {"id": 4242, "is_bot": false, "first_name": "សុភា", "last_name": "ចន្ថា", "username": "sophea", "language_code": "km"},
			"chat": {"id": 4242},
			"text": "/ask តើអាតូមជាអ្វី?"
		}
	}`)

	message, err := ParseUpdate(body)
	if err != nil {
		t.Fatalf("ParseUpdate() error = %v", err)
	}
	if message.UpdateID != 1001 {
		t.Fatalf("update id = %d", message.UpdateID)
	}
	if message.Kind != UpdateKindMessage {
		t.Fatalf("kind = %q", message.Kind)
	}
	if message.TelegramUserID != 4242 || message.ChatID != 4242 {
		t.Fatalf("ids = %d/%d", message.TelegramUserID, message.ChatID)
	}
	if message.Command != "ask" {
		t.Fatalf("command = %q, want ask", message.Command)
	}
	if message.CommandArguments != "តើអាតូមជាអ្វី?" {
		t.Fatalf("args = %q", message.CommandArguments)
	}
	if message.LanguageCode != "km" {
		t.Fatalf("language = %q", message.LanguageCode)
	}
}

func TestParseUpdate_StripsBotUsernameSuffix(t *testing.T) {
	t.Parallel()

	body := []byte(`{"update_id": 2, "message": {"from": {"id": 1, "is_bot": false}, "chat": {"id": 1}, "text": "/Start@ScholarBot_bot"}}`)
	message, err := ParseUpdate(body)
	if err != nil {
		t.Fatalf("ParseUpdate() error = %v", err)
	}
	if message.Command != "start" {
		t.Fatalf("command = %q, want start (lowercased, suffix stripped)", message.Command)
	}
}

func TestParseUpdate_CallbackQuery(t *testing.T) {
	t.Parallel()

	body := []byte(`{
		"update_id": 3,
		"callback_query": {
			"id": "cb-1",
			"from": {"id": 77, "first_name": "A", "language_code": "en"},
			"message": {"chat": {"id": 77}},
			"data": "grade:12"
		}
	}`)

	message, err := ParseUpdate(body)
	if err != nil {
		t.Fatalf("ParseUpdate() error = %v", err)
	}
	if message.Kind != UpdateKindCallback {
		t.Fatalf("kind = %q", message.Kind)
	}
	if message.CallbackData != "grade:12" {
		t.Fatalf("callback data = %q", message.CallbackData)
	}
	if message.CallbackQueryID != "cb-1" {
		t.Fatalf("callback id = %q", message.CallbackQueryID)
	}
	if message.ChatID != 77 {
		t.Fatalf("chat id = %d", message.ChatID)
	}
}

func TestParseUpdate_RejectsMalformedAndBotMessages(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name string
		body string
	}{
		{"not json", `{`},
		{"no update id", `{"message": {"from": {"id": 1}, "chat": {"id": 1}, "text": "hi"}}`},
		{"from a bot", `{"update_id": 9, "message": {"from": {"id": 1, "is_bot": true}, "chat": {"id": 1}, "text": "hi"}}`},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			if _, err := ParseUpdate([]byte(tc.body)); err == nil {
				t.Fatalf("expected an error for %s", tc.name)
			}
		})
	}
}

func TestParseCommand_NonCommandText(t *testing.T) {
	t.Parallel()

	for _, text := range []string{"hello", "", "  ", "ជំរាបសួរ"} {
		if _, _, ok := parseCommand(text); ok {
			t.Fatalf("parseCommand(%q) reported a command", text)
		}
	}
}

func TestParseCommand_RejectsPunctuationOnly(t *testing.T) {
	t.Parallel()

	if _, _, ok := parseCommand("/???"); ok {
		t.Fatal("a command with no letters or digits must be rejected")
	}
}

func TestVerifySecretToken(t *testing.T) {
	t.Parallel()

	headers := http.Header{}
	headers.Set("X-Telegram-Bot-Api-Secret-Token", "s3cr3t")

	if !VerifySecretToken(headers, "s3cr3t") {
		t.Fatal("valid secret token was rejected")
	}
	if VerifySecretToken(headers, "wrong") {
		t.Fatal("invalid secret token was accepted")
	}
	if VerifySecretToken(headers, "") {
		t.Fatal("an empty configured secret must never verify")
	}
	if VerifySecretToken(http.Header{}, "s3cr3t") {
		t.Fatal("a missing header must not verify")
	}
}

func TestSplitMessage_KeepsPartsUnderTheLimit(t *testing.T) {
	t.Parallel()

	long := ""
	for i := 0; i < 200; i++ {
		long += "ប្រយោគខ្មែរមួយដែលមានប្រវែងគួរឱ្យកត់សម្គាល់។"
	}
	chunks := SplitMessage([]string{long, long, long})
	if len(chunks) == 0 {
		t.Fatal("expected chunks")
	}
	total := 0
	for i, chunk := range chunks {
		if units := messageUnits(chunk); units > MaxMessageLength {
			t.Fatalf("chunk %d is %d message units, over the limit", i, units)
		}
		total += messageUnits(chunk)
	}
	// No content may be dropped while splitting.
	if minimum := messageUnits(long) * 3 / 2; total < minimum {
		t.Fatalf("splitting lost content: %d units produced from %d", total, messageUnits(long)*3)
	}
}

func TestBackoff_GrowsAndIsCapped(t *testing.T) {
	t.Parallel()

	if got := notifications.Backoff(0); got <= 0 {
		t.Fatalf("notifications.Backoff(0) = %v", got)
	}
	if notifications.Backoff(3) <= notifications.Backoff(1) {
		t.Fatal("backoff must grow with attempts")
	}
	if got := notifications.Backoff(50); got > time.Hour {
		t.Fatalf("notifications.Backoff(50) = %v, want it capped at one hour", got)
	}
}

func TestUpdateRetryCap(t *testing.T) {
	t.Parallel()

	message := &notifications.OutboxMessage{Status: notifications.StatusFailed, Attempts: notifications.MaxAttempts}
	if message.CanRetry() {
		t.Fatal("a message at the attempt cap must not retry")
	}
	blocked := &notifications.OutboxMessage{Status: notifications.StatusBlocked, Attempts: 0}
	if blocked.CanRetry() {
		t.Fatal("a blocked recipient must never be retried")
	}
	sent := &notifications.OutboxMessage{Status: notifications.StatusSent, Attempts: 1}
	if sent.CanRetry() {
		t.Fatal("a sent message must not be retried")
	}
}
