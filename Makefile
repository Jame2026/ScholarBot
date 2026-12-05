SHELL := /bin/sh

APP_NAME := scholarbot
GO ?= go
BIN_DIR := bin

.PHONY: help
help: ## Show available targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-22s\033[0m %s\n", $$1, $$2}'

.PHONY: tidy
tidy: ## Resolve and prune module dependencies
	$(GO) mod tidy

.PHONY: fmt
fmt: ## Format Go code with gofmt
	gofmt -l -w $$(find . -name '*.go' -not -path './web/*')

.PHONY: vet
vet: ## Run go vet
	$(GO) vet ./...

.PHONY: lint
lint: ## Run golangci-lint (skips with a notice when not installed)
	@if command -v golangci-lint >/dev/null 2>&1; then golangci-lint run; else echo "golangci-lint not installed; skipping"; fi

.PHONY: build
build: ## Build every process binary into ./bin
	@mkdir -p $(BIN_DIR)
	@for cmd in api bot worker scheduler migrate ingest; do \
		echo "building cmd/$$cmd"; \
		$(GO) build -trimpath -o $(BIN_DIR)/$(APP_NAME)-$$cmd ./cmd/$$cmd || exit 1; \
	done

.PHONY: test
test: ## Run unit tests
	$(GO) test ./...

.PHONY: test-integration
test-integration: ## Run integration tests (requires Docker for testcontainers)
	$(GO) test -tags=integration ./tests/integration/...

.PHONY: test-evals
test-evals: ## Run LLM eval suite against the configured provider (never in CI unit tests)
	$(GO) test -tags=evals ./tests/evals/...

.PHONY: cover
cover: ## Run tests with coverage
	$(GO) test -coverprofile=coverage.out ./... && $(GO) tool cover -func=coverage.out

.PHONY: migrate-up
migrate-up: ## Apply all pending migrations
	$(GO) run ./cmd/migrate -direction=up

.PHONY: migrate-down
migrate-down: ## Roll back the most recent migration
	$(GO) run ./cmd/migrate -direction=down

.PHONY: seed
seed: ## Load reference data (idempotent)
	@for f in database/seeders/*.sql; do echo "seeding $$f"; psql "$${DATABASE_URL}" -v ON_ERROR_STOP=1 -f "$$f"; done

.PHONY: run-api
run-api: ## Run the HTTP API
	$(GO) run ./cmd/api

.PHONY: run-bot
run-bot: ## Run the Telegram webhook receiver
	$(GO) run ./cmd/bot

.PHONY: run-worker
run-worker: ## Run background jobs
	$(GO) run ./cmd/worker

.PHONY: run-scheduler
run-scheduler: ## Run scheduled jobs
	$(GO) run ./cmd/scheduler

.PHONY: ingest
ingest: ## Ingest lesson documents (GRADE=grade_12 SUBJECT=chemistry YEAR=2026 [DIR=./uploads/sources])
	$(GO) run ./cmd/ingest -grade=$(GRADE) -subject=$(SUBJECT) -year=$(YEAR) $(if $(DIR),-dir=$(DIR),)

.PHONY: check
check: fmt vet lint test ## Run the full local gate

.PHONY: scan
scan: ## Run scholarscan (L1 + L2) and the quality gate
	$(GO) run ./tools/scholarscan/cmd/scholarscan scan $(SCAN_ARGS)

.PHONY: scan-l2
scan-l2: ## Run only the project-specific rules (fast, no external tools)
	$(GO) run ./tools/scholarscan/cmd/scholarscan scan --layer l2 $(SCAN_ARGS)

.PHONY: scan-diff
scan-diff: ## Scan only code changed since origin/main
	$(GO) run ./tools/scholarscan/cmd/scholarscan scan --diff origin/main $(SCAN_ARGS)

.PHONY: scan-full
scan-full: ## Run every enabled layer over the whole repository
	$(GO) run ./tools/scholarscan/cmd/scholarscan scan --full $(SCAN_ARGS)

.PHONY: scan-baseline
scan-baseline: ## Snapshot current findings as accepted pre-existing debt
	$(GO) run ./tools/scholarscan/cmd/scholarscan baseline create

.PHONY: scan-rules
scan-rules: ## List every scholarscan rule with its severity
	$(GO) run ./tools/scholarscan/cmd/scholarscan rules list

.PHONY: scan-sarif
scan-sarif: ## Produce a SARIF report for code-scanning upload
	$(GO) run ./tools/scholarscan/cmd/scholarscan scan --format sarif --out scholarscan.sarif $(SCAN_ARGS)

.PHONY: web-install
web-install: ## Install frontend dependencies
	cd web && pnpm install --frozen-lockfile || cd web && pnpm install

.PHONY: web-check
web-check: ## Typecheck, lint and test the frontend
	cd web && pnpm -r typecheck && pnpm -r lint && pnpm -r test
