# ScholarBot: Project Overview

> **Read this first.** It explains what the project is, who it is for, and why it exists.
> Then read the technical docs listed in §10.
>
> Legend: **[Stated]** = told by the project owner. **[Proposed]** = suggested default, please
> confirm or change. **[TBD]** = unknown, must be decided.

## 1. One-Line Purpose

ScholarBot is a **subscription study assistant for Cambodian high school students**: Khmer
lessons plus an AI tutor, delivered mainly through Telegram. **[Stated]**

## 2. The Problem

**[Proposed, confirm]**
- Quality study help in **Khmer** is hard to find, and most AI tools answer poorly in Khmer or
  ignore the Cambodian curriculum.
- Students mostly use phones with limited data and storage, and already use Telegram daily.
- Lesson material exists in documents but is not searchable, interactive, or available on demand.

## 3. Who It Is For

| User | Needs |
|---|---|
| **High school students (all grades)** [Stated] | Understand lessons, ask questions in Khmer, study anytime from a phone |
| **Parents** [Proposed] | Pay for a plan, trust the content and the safety of the tool |
| **Staff / admins** [Proposed] | Review lesson content, support users, manage plans and payments, watch AI quality and cost |

Most students are **minors**, which affects privacy, safety, and consent decisions.

## 4. What the Product Does

1. **Lesson library**: lessons in Khmer, organized by grade → subject → chapter → lesson,
   built by **ingesting lesson data from documents**. [Stated]
2. **AI tutor ("LLM brain")**: a bot that answers student questions in Khmer, grounded in the
   lessons (retrieval-augmented), with usage limits per plan. [Stated]
3. **Telegram bot**: main entry point: onboarding, browse lessons, ask questions, subscribe,
   manage account. [Stated]
4. **Telegram channel(s)**: broadcast content, and subscriber-only access. [Stated]
5. **Subscriptions and payments**: plans, a payment gateway, access based on entitlements. [Stated]
6. **Web surfaces** (Next.js): student Mini App/web app, admin dashboard, public site. [Stated]
7. **"More than this"**: the owner expects further features. [Stated] Candidates, **[Proposed]**:
   quizzes and exercises, progress tracking, daily questions, parent reports, offline packs.

## 5. Product Principles

**[Proposed, confirm]**
1. **Khmer first**: Khmer UI, Khmer answers, correct Unicode handling everywhere.
2. **Grounded and honest**: answers come from the curriculum first; if unsure, say so.
3. **Safe for minors**: minimal data, content safety, no unsafe or off-topic answers.
4. **Low-bandwidth, low-end devices**: small pages, fast responses, offline reading where possible.
5. **Affordable and simple**: easy payment with local methods, clear plans.
6. **Reliable money and access**: payments are verified, never double-charged, access follows
   the subscription exactly.

## 6. Business Model

- **Subscription** [Stated]. Plans, prices, currencies (USD/KHR), free tier, trials, and coupons
  are **[TBD]**. The system stores plans and entitlements as data, so these can change without
  code changes.

## 7. Scope by Phase

**[Proposed order, matches the build plan]**

| Phase | Goal | Contents |
|---|---|---|
| **1. Content foundation** | Lessons stored and browsable | Schema (grades, subjects, chapters, lessons), ingestion from documents, Khmer normalization, admin review (draft → published) |
| **2. Telegram bot** | Students can use it | Onboarding, browse lessons, basic commands, Khmer messages, channel broadcast |
| **3. AI tutor** | The "brain" | Embeddings, retrieval, prompts, Khmer answers, quotas, feedback, evals |
| **4. Subscription and payments** | Revenue | Plans, checkout, gateway webhooks, entitlements, subscriber-only channel, reconciliation |
| **5. Web apps** | Richer experience | Mini App, student web app, admin dashboard, public site |
| **6. Growth** | More value | Quizzes, progress, parent reports, analytics |

## 8. Content and Curriculum

- Lessons are **in Khmer**, for **all high school grades**. [Stated]
- Source: lesson **documents** (formats such as Word, PDF, Google Docs). [Stated: docs; formats Proposed]
- Which grades/subjects first, the official curriculum source, and content licensing/permission
  are **[TBD]** and should be settled early, because they decide what can legally be ingested
  and shown.

## 9. Success Measures

**[Proposed]**
- Activation: students who ask a first question or finish a first lesson.
- Retention: weekly active students; subscription renewal rate.
- Quality: share of answers rated helpful, grounded-answer rate on the Khmer eval set.
- Business: paying subscribers, revenue, cost per answered question (LLM cost).
- Reliability: payment success rate, time from payment to activation, bot response time.

## 10. Documentation Map

| File | Read it for |
|---|---|
| `PROJECT.md` (this file) | Purpose, users, scope, principles |
| `ARCHITECTURE.md` | Backend: modules, data model, payments, Telegram, LLM, ingestion, security |
| `FRONTEND_ARCHITECTURE.md` | Next.js + Base UI structure, Mini App, Khmer typography |
| `CONVENTIONS.md` | Coding, database, API, testing, Git rules (also for AI agents) |
| `CODE_SCAN.md` | The `scholarscan` code scanner and its rules |
| `skills/` | Agent skills: `scholarbot-scan-fix`, `scholarbot-debug` |

## 11. Glossary

| Term | Meaning |
|---|---|
| Khmer | Language of Cambodia; script has stacked consonants/vowels and no spaces between words |
| Lesson / Chapter / Curriculum | Content hierarchy: grade + subject (curriculum) → chapters → lessons → sections |
| Ingestion | Reading source documents and storing structured lessons |
| RAG | Retrieval-augmented generation: the tutor looks up lesson text before answering |
| Entitlement | A permission or limit given by a plan (e.g., questions per day) |
| Mini App | A web app opened inside Telegram |
| KHQR / Bakong | Cambodian QR payment standard/network (candidate payment method, **[TBD]**) |

## 12. Open Questions (please answer)

1. Which grades and subjects launch first? What is the official curriculum source and do you
   have permission to use it?
2. Plans and prices (USD, KHR, or both)? Free tier or trial? Which payment methods and gateway?
3. Is the Telegram bot the **only** student channel at launch, or also a web app?
4. How many students do you expect in the first 3, 6, 12 months?
5. Which LLM/embedding provider will you evaluate for Khmer quality?
6. Who reviews lesson content before it is published?
7. Legal and privacy: age rules, parental consent, data retention, terms of service?
8. Is the backend Go (assumed) or Laravel (PHP)?

## 13. How to Use This File

- Humans: update it when product decisions change; keep **[TBD]** items current.
- AI agents: read it before any task to understand intent, then follow `ARCHITECTURE.md` and
  `CONVENTIONS.md`. When a task conflicts with the principles here, stop and ask.
