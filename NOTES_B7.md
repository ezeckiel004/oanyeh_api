# NOTES_B7 — Module `chat` (Messagerie REST/Curseur & Gateway WebSocket `/realtime`)

## 1. Architecture Clean Architecture
Le module `src/modules/chat/` respecte strictement l'isolation par couches (`domain` / `application` / `infrastructure` / `presentation`) :
- **`domain/`** : TypeScript pur (aucun import NestJS, Prisma, Socket.IO, Redis ou d'un autre module) :
  - `entities/chat-types.ts` : types et snapshots métier (`ConversationRecord`, `MessageRecord`, `ConversationAccessContext`, `JourneyAccessContext`, `MatchRealtimeContext`).
  - `value-objects/uuid.vo.ts`, `value-objects/message-body.vo.ts` : normalisation UUID `.trim().toLowerCase()` et validation stricte du corps de message (`1..2000` caractères).
  - `policies/cursor-pagination.policy.ts` : encodage/décodage base64url opaque du curseur `(createdAt, id)` avec validation stricte, normalisation `limit` (`1..100`, défaut `30`) et construction de page `hasMore` / `nextCursor`.
  - `policies/conversation-access.policy.ts` : contrôle d'appartenance à la conversation/parcours, blocage bidirectionnel (`403 USER_BLOCKED`), lecture seule (`403 FORBIDDEN`), et résolution du destinataire.
  - `policies/partner-summary.policy.ts` : calcul d'âge UTC et distance Haversine arrondie sans exposer `latitude`/`longitude`.
  - `errors/chat.errors.ts` : erreurs typées en français héritant de `DomainError`.
  - `ports/` : interfaces abstraites (`IConversationRepository`, `IMessageRepository`, `IChatUnitOfWork`, `IChatUserStatusReader`, `IChatJourneyReader`, `IChatMatchContextReader`, `IChatRateLimiter`, `IChatRealtimePublisher`).
- **`application/`** :
  - `use-cases/` : `ListConversationsUseCase`, `ListMessagesUseCase`, `SendMessageUseCase`, `MarkMessagesReadUseCase`, `AuthorizeConversationJoinUseCase`, `AuthorizeJourneySubscribeUseCase`, `VerifySocketUserStatusUseCase`, `HandleDomainRealtimeEventsUseCase`.
  - `mappers/chat.mapper.ts`, `dtos/chat.dtos.ts`, `ports/realtime-namespace-registry.port.ts`.
- **`infrastructure/`** :
  - `chat.tokens.ts`, `chat.module.ts` (câblage complet via `useFactory` et tokens `Symbol`).
  - `prisma/` : adaptateurs Prisma pour conversations, messages, unité de travail transactionnelle, lecteurs de statut utilisateur / parcours / contexte match.
  - `adapters/` : `SocketIoRealtimePublisherAdapter` (pont vers le namespace `/realtime`) et `RedisChatRateLimiterAdapter` (limitation 20 messages / 10 secondes par utilisateur avec repli mémoire si Redis indisponible).
  - `processors/chat-domain-event.listener.ts` : écoute `@OnEvent(...)` de `MatchCreatedEvent`, `MatchUnmatchedEvent`, `JourneyPartnerAnsweredEvent`, `JourneyTierRevealedEvent`, `SummaryReadyEvent`, `JourneyStatusChangedEvent`, `AccountBlockedEvent`, `AccountDeletedEvent`, `AccountStatusChangedEvent`.
- **`presentation/`** :
  - `controllers/chat.controller.ts` : `GET /api/v1/conversations`, `GET /api/v1/conversations/:conversationId/messages`, `POST /api/v1/conversations/:conversationId/messages`, `POST /api/v1/conversations/:conversationId/read`.
  - `gateways/realtime.gateway.ts` : gateway Socket.IO sur `/realtime` conforme à `WEBSOCKET_EVENTS.md`.
  - `dtos/` : DTOs `class-validator` + `@ApiProperty` Swagger conformes à `contracts/openapi.yaml`.

## 2. Sécurité & Invariants R1 / R7
- **R1 (Zéro fuite de réponse sur WebSocket)** : `HandleDomainRealtimeEventsUseCase` construit explicitement des objets allow-listés pour `journey.partner_answered` (uniquement progression numérique `actorAnsweredCount`, `totalQuestions`, `actorCompletedTier`), `journey.tier_revealed` et `journey.summary_ready`, sans jamais inclure de texte, option ou résumé.
- **R7 (Zéro token / contenu message en clair dans les logs)** :
  - `RealtimeGateway` lit le JWT exclusivement depuis `handshake.auth.token` (jamais depuis la query string) et vérifie signature, expiration et statut `ACTIVE` en base.
  - `ChatMessageCreatedEvent` n'inclut pas `body` et aucune journalisation du gateway ou du contrôleur ne consigne `body` ou `token` en clair (`PiiRedactingLogger`).
- **Éviction temps réel** : sur `AccountBlockedEvent`, `AccountDeletedEvent`, `AccountStatusChangedEvent` (`SUSPENDED`/`BANNED`/`DELETED`), `MatchUnmatchedEvent` ou `JourneyStatusChangedEvent` (`UNMATCHED`/`BLOCKED`), les sockets sont immédiatement expulsées des rooms `conversation:{id}` / `journey:{id}` (et déconnectées sur suppression/suspension).

## 3. Contrats
Aucune modification n'a été apportée aux contrats Phase 0 (`contracts/*`), à `src/shared/**`, ni aux autres modules.
