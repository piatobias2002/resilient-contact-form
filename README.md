# resilient-contact-form

![resilient-contact-form](docs/social-preview.png)

[![tests](https://github.com/piatobias2002/resilient-contact-form/actions/workflows/test.yml/badge.svg)](https://github.com/piatobias2002/resilient-contact-form/actions/workflows/test.yml) ![license](https://img.shields.io/badge/license-MIT-c4b5fd) ![dependencies](https://img.shields.io/badge/dependencies-none-c4b5fd)

A website contact form that never loses a message. It saves to Firestore first; if Firestore refuses, it goes through a Google Apps Script web app; if both fail, the visitor gets a ready-written email with their message already in it. Every message reaches the owner's inbox with Reply set to the sender.

## Why

Website forms often fail silently: a hosting setting switched off, a database rule not published, a blocked request. The visitor sees an error, or worse, a "thank you" while the message goes nowhere. This is the contact form of the Tobias Tutorial Center website, rebuilt after exactly that happened.

## How it works

```mermaid
flowchart LR
  A[Visitor sends] --> B{Firestore<br/>strict rules}
  B -->|saved| E[Owner email<br/>+ confirmation]
  B -->|refused or offline| C{Apps Script<br/>web app}
  C -->|same checks,<br/>3 per hour per email| E
  C -->|unreachable| D[Ready-written email<br/>for the visitor]
  B -.->|reason| L[Console: Contact form: ...]
  C -.->|reason| L
```

## Edge cases handled

- Database rules missing or wrong: the script path still delivers.
- Everything down: the visitor gets a mailto link with their message already written; nothing is lost.
- Bots: a hidden honeypot field; a bot is told "success" and nothing is saved.
- Flooding: at most 3 messages per email address per hour through the script.
- Field limits are the same in the browser, the security rules and the script (name 80, email 120, message 3,000).
- HTML in a message is shown as text in the emails.
- A message is forwarded once: it is marked `sent` in the same step.
- Failures write their reason to the console (`Contact form: firestore 403 · script refused`), so they are easy to diagnose.

## Tests

```
node test/run.js
```
8 checks of the server side: save and forward, no double forward, missing fields, honeypot, rate limit, HTML escaping, length limits, forwarding of messages saved directly in Firestore. The browser side was also checked in a real browser in all three situations (Firestore working, Firestore refusing, everything down).

## Setup

1. Publish `firestore.rules` (or add its `messages` block to your rules).
2. Apps Script: add `src/Code.gs` and `src/Firestore.gs` (apps-script-firestore); Script properties `PROJECT_ID`, `SA_JSON`, `OWNER_EMAIL`; deploy as a web app (Anyone); add a 5-minute trigger on `forwardMessages`.
3. Website: copy the form from `example.html` and fill in your project id, web API key, web app link and fallback email.

## Limits

The script's rate limit uses Apps Script's cache, so it resets if the cache is cleared; Firestore's own path relies on the rules and on the forwarding step.

[Changelog](CHANGELOG.md) · MIT License · by [Josepia Tobias](https://josepiatobias.com), Systems Architect
