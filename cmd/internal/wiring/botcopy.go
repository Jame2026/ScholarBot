package wiring

import "strings"

// botCopy is the bot's message catalog.
//
// Bot text lives here rather than inside handlers so no user-facing string is
// hard-coded in business logic (CONVENTIONS.md §8). The same keys exist in
// `i18n/km.yaml` and `i18n/en.yaml`; this table is the process-local copy the bot
// renders with so it does not need a filesystem read per message.
func botCopy(locale, key string, values map[string]string) string {
	khmer := map[string]string{
		"bot.start.welcome":           "សួស្តី {{name}}! សូមស្វាគមន៍មកកាន់ ScholarBot។ ចុចតំណដើម្បីបើកកម្មវិធី៖ {{nameapp}}",
		"bot.onboarding.chooseGrade":  "សូមជ្រើសរើសថ្នាក់របស់អ្នក ដើម្បីឱ្យខ្ញុំណែនាំមេរៀនត្រឹមត្រូវ។",
		"bot.onboarding.gradeSaved":   "អរគុណ! ថ្នាក់របស់អ្នកត្រូវបានរក្សាទុក។",
		"bot.onboarding.useButtons":   "សូមចុចប៊ូតុងខាងក្រោម ដើម្បីជ្រើសរើសថ្នាក់។",
		"bot.lessons.title":           "មេរៀនដែលមាន៖",
		"bot.lessons.empty":           "មិនទាន់មានមេរៀននៅឡើយទេ។",
		"bot.lessons.unavailable":     "សេវាមេរៀនមិនទាន់អាចប្រើបានទេ។",
		"bot.lessons.openApp":         "បើកកម្មវិធីដើម្បីអានមេរៀន៖ {{url}}",
		"bot.lessons.subjectSelected": "មុខវិជ្ជាដែលបានជ្រើសរើស៖ {{subject}}",
		"bot.subscribe.prompt":        "សូមមើលគម្រោងជាវ និងរង្វាន់៖ {{url}}",
		"bot.subscribe.openCheckout":  "បន្តទូទាត់៖ {{url}}",
		"bot.account.summary":         "គណនី៖ {{name}}\nលេខសម្គាល់៖ {{id}}",
		"bot.help.commands":           "ពាក្យបញ្ជា៖ /start /lessons /ask /subscribe /account /help",
		"bot.help.prompt":             "សូមសួរសំណួរអំពីមេរៀន ឬវាយ /help ដើម្បីមើលពាក្យបញ្ជា។",
		"bot.ask.empty":               "សូមសរសេរសំណួររបស់អ្នកបន្ទាប់ពី /ask។",
		"bot.ask.unavailable":         "សេវាគ្រូ AI មិនទាន់អាចប្រើបានទេ។",
		"bot.ask.thinking":            "កំពុងគិត… សូមរង់ចាំបន្តិច។",
		"bot.ask.quotaExceeded":       "អ្នកបានប្រើសំណួរប្រចាំថ្ងៃអស់ហើយ។ សូមធ្វើឱ្យប្រសើរ៖ {{url}}",
		"bot.command.unknown":         "ពាក្យបញ្ជា /{{command}} មិនស្គាល់ទេ។ វាយ /help ដើម្បីមើលពាក្យបញ្ជា។",
		"bot.common.invalidChoice":    "ជម្រើសមិនត្រឹមត្រូវ។ សូមព្យាយាមម្តងទៀត។",
		"bot.common.stateReset":       "សូមចាប់ផ្តើមឡើងវិញដោយ /start។",
	}
	english := map[string]string{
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
		"bot.ask.thinking":            "Thinking… one moment please.",
		"bot.ask.quotaExceeded":       "You have reached today's question limit. Upgrade: {{url}}",
		"bot.command.unknown":         "Unknown command /{{command}}. Type /help for the list.",
		"bot.common.invalidChoice":    "Invalid choice. Please try again.",
		"bot.common.stateReset":       "Please start again with /start.",
	}

	catalog := khmer
	if strings.HasPrefix(strings.ToLower(locale), "en") {
		catalog = english
	}
	template, ok := catalog[key]
	if !ok {
		template = khmer[key]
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
