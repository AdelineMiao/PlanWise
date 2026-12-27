# PlanWise

**AI-powered personal planning, from intent to action.**

PlanWise is a personal time-management product that turns everyday language into structured, conflict-aware schedules and helps users build a planning routine through reflection, personalized suggestions, and habit tracking.

[Product website](https://planwise.day) · [Latest source (v2.9)](https://github.com/AdelineMiao/PlanWise/tree/feature/oura-journal) · [Product changelog](https://github.com/AdelineMiao/PlanWise/blob/feature/oura-journal/CHANGELOG.md)

> **Repository note:** This default branch contains an earlier implementation. The current product overview below describes v2.9; use the [latest development branch](https://github.com/AdelineMiao/PlanWise/tree/feature/oura-journal) for the corresponding code and local setup.

## Product overview

**The problem.** Traditional calendars require users to translate their intentions into individual events, manually reconcile time constraints, and repeatedly rebuild plans as their days change.

**The solution.** PlanWise combines an AI planning assistant with a deterministic scheduling engine. The model interprets natural language; application logic checks availability, deadlines, and conflicts. Users retain control over suggested changes.

**My role.** Independent product owner and developer: product discovery, roadmap, interaction design, AI workflow design, full-stack implementation, evaluation, iteration, and commercialization.

## Explore the product

The [v2.9 homepage](https://planwise.day) includes an interactive preview that does not require an account. Try it in under a minute:

1. Select **Study for an exam** and a duration of **60 min** in the preview.
2. Click **Find time & add to calendar**. The preview places the activity in the available 10:00–11:00 slot.
3. Explore the **Habits** and **Journal** tabs to see the other planning and reflection experiences.

The full signed-in assistant can handle natural-language requests, for example:

> I have a meeting tomorrow from 10 to 11, and need two hours to finish a report by 5.

It is designed to parse multiple tasks, reserve fixed appointments, find open calendar slots for flexible work, and flag conflicting time constraints. Personalized planning suggestions are optional and require user approval before being added.

## Core capabilities

| Product area | What PlanWise supports |
| --- | --- |
| AI calendar assistant | Chinese, English, and mixed-language input; multiple events, flexible tasks, deadlines, travel blocks, conflict detection, and automatic categorization |
| Calendar workspace | Day, week, and month views; drag-and-resize editing; custom categories and colors; conflict-aware manual changes |
| Personalized Today Plan | Goal and preference onboarding; daily suggestions informed by recent journal entries and available calendar time |
| Daily Journal | Conversational check-ins, automatic saving, mood and energy tracking, reflections, and manual notes |
| Habits and streaks | Custom habits, explicit check-ins, current and best streaks, monthly streak calendar, and optional scheduling suggestions |
| Wearable integration | Optional read-only Oura integration, including available sleep, readiness, activity, workout, and stress data; wellness trends |
| Accounts and billing | Supabase authentication and account-scoped synchronization; Basic, monthly Premium, and Lifetime membership; Stripe Checkout and server-verified entitlements |
| Product operations | Owner-only dashboard covering registration, activity, membership, payments, and AI usage; public version history |

## Product decisions and AI architecture

- **LLM + rules:** Use configurable OpenAI or DeepSeek model integration for intent extraction and structured tasks, while deterministic scheduling logic handles hard time constraints and conflict checks. A rule-based fallback provides an additional path when model output is unavailable.
- **Personalization without a cold-start barrier:** Replace the original seven-day journal requirement with an optional goal conversation, allowing eligible users to start personalized planning on day one.
- **User control:** Ask for confirmation on proposed daily tasks or conflicting edits; scheduling a habit never counts as completing it.
- **Privacy by design:** Keep wearable data separate from AI-model inputs, isolate account data with Supabase row-level security, and handle billing entitlements server-side.

```mermaid
flowchart LR
    A["React calendar & assistant"] --> B["Express REST API"]
    B --> C["OpenAI / DeepSeek<br/>Intent extraction"]
    B --> D["Deterministic scheduling<br/>Constraints & conflict checks"]
    B --> E["Supabase Auth + Postgres"]
    B --> F["Stripe Checkout & webhooks"]
    B --> G["Oura read-only integration"]
    C --> D
    D --> A
```

## Evaluation and iteration

| Measure | Result |
| --- | --- |
| Product releases | 14 documented version milestones, through v2.9 |
| AI evaluation set | 150 cases covering 10 core scenarios |
| Task-count recognition | 96% on the project evaluation set |
| Time-conflict detection | 100% on the project evaluation set |
| User-test feedback | Positive feedback increased from 33% to 60% across two rounds |
| Membership QA | Test tooling covers 20 virtual account configurations |

The evaluation and feedback figures describe the project's evaluation and user-testing rounds, not production-wide performance, adoption, retention, or revenue. Virtual accounts are test data, not real users.

## Technology

- **Frontend:** React, responsive web UI
- **Backend:** Node.js, Express, REST API
- **AI:** OpenAI and DeepSeek, structured intent extraction, deterministic scheduling and fallback rules
- **Data and identity:** Supabase Auth, PostgreSQL, row-level security
- **Payments:** Stripe Checkout, verified webhooks and server-side entitlements
- **Integrations and deployment:** Oura, Render, custom domain

## Development

For v2.9, clone the current development branch:

```bash
git clone --branch feature/oura-journal https://github.com/AdelineMiao/PlanWise.git
cd PlanWise
```

Follow the [current setup guide](https://github.com/AdelineMiao/PlanWise/blob/feature/oura-journal/README.md) and [cloud deployment guide](https://github.com/AdelineMiao/PlanWise/blob/feature/oura-journal/DEPLOY_CLOUD.md) for client/server configuration, database migrations, and the release workflow. Never commit real environment files or API keys.

The original prototype's [README and local setup instructions](https://github.com/AdelineMiao/PlanWise/blob/34028f44eca6d6e9e90e031d6335d09e9bd8aff1/README.md) remain available for historical reference.

---

**Built by [Adeline Miao](https://github.com/AdelineMiao).**
