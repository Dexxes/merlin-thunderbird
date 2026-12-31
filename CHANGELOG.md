# Changelog

All notable changes to Merlin for Thunderbird are documented here. Format based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versioning based on
[SemVer](https://semver.org/).

## [Unreleased]

### Changed
- A link to a site Merlin cannot read is reported right away and not sent to
  the server. Saving an open page still works, because its content is sent
  along. Needs the matching merlin-nextcloud or standalone server.

## [1.3.1] - 2026-12-26

### Added
- Reminders have "Open" and "Dismiss" in a small window that opens with the notification. "Dismiss", like opening the article,
  removes the reminder for all devices. A reminder disappears one hour after its
  time. Needs the matching merlin-nextcloud or standalone server.
- Reminders: the "save with tags/reminder" dialog has a "Remind me" row (this
  evening, tomorrow, weekend, next week, own date and time), for links, pages and
  emails. Reminders from all devices are read from the server every few minutes
  while Thunderbird runs and show up as notifications; a click opens the article
  in the Merlin web app. The quick-choice times are set in the options. Needs
  merlin-nextcloud 1.1.4 or the matching standalone server.

### Changed
- "https://" stands fixed in front of the URL field; only the address is typed.
  Plain http:// can no longer be entered, not even for localhost.
- Settings: no more choice between Nextcloud and standalone server. The add-on
  asks the server which of the two it is. An address copied from a logged-in
  Nextcloud (e.g. `…/apps/files`) is shortened to the server URL. Needs a
  server with `/api/capabilities`.
- One button: "Log in" (or Enter in the URL field), and once logged in a red
  "Log out" with the URL field read-only. "Test connection" is gone.

## [1.2.0] - 2026-11-21

### Added
- In tabs that show an email, the context menu offers "Send email content to
  Merlin" (with or without tags) instead of "Save page", which had nothing to
  save there.
- Several selected emails are saved at once, each as its own article (at most
  50), with one summary notification.
- "Save email with tags…" in the message list.
- A button in the message header and the shortcut `Alt+Shift+M` save the
  displayed email (in the 3-pane window: the selected emails).
- Tests (`npm test`) and a GitHub workflow that runs them on pull requests.
- Nested tags (merlin-nextcloud): the "save with tags" dialog lists existing
  tags as an indented tree with sub-tags below their parent instead of a row
  of chips. Selecting a sub-tag also selects its parent tags; deselecting a
  tag also deselects its sub-tags. Servers without nested tags show a flat list.
- Typing in the tag field filters the existing tags by the tag currently being
  typed (the text after the last comma), ignoring case and accents; parent tags
  of a match stay visible, dimmed, for context. Picking a tag from the filtered
  list replaces the typed fragment, so it isn't saved as an extra new tag.
- The "save with tags" window is taller (640 px) and opens centered on the
  screen the Thunderbird window is on.
- Specific error message when the server refuses a site it cannot read
  (`unsupported_site`), and an honest message when tags could not be applied
  on a standalone server.
- Link to the source code on the settings page.

### Changed
- The add-on is now just called "Merlin".
- Notifications show just "Merlin" as the title and the result as the text
  ("Email saved" or "URL saved") instead of repeating it ("Merlin: Saved ✓").
- Settings: the URL field is a normal field prefilled with `https://` instead
  of a fixed prefix, so a full URL can be pasted. A pasted URL replaces the
  prefix instead of being appended to it, and a host name without a scheme is
  saved with `https://` in front. Plain `http://` is only accepted for
  `localhost` (local development).
- A single HTTP 401 no longer logs you out; credentials are cleared after the
  second consecutive 401.
- Page HTML is only sent up to 10 MB; larger pages are saved by URL only.
- Backend labels and all texts synced with merlin-translations.

### Fixed
- Saving now times out after 60 s (tag requests after 10 s) instead of
  waiting forever.
- Standalone server: tags are no longer re-created as duplicates when the tag
  list fails to load.
- Login Flow polling survives Thunderbird suspending the background page
  (`alarms` permission) and no longer leaves the settings page stuck on
  "complete login" after a timeout.
- Several tag dialogs can be open at once without overwriting each other;
  closing a dialog with the window's close button cleans up its pending entry.
- Extension icons now come in the sizes the manifest declares (16, 32, 48, 96
  and 128 px) instead of 32/192 px images.

### Security
- "Test connection" only uses the stored server URL and backend. If another
  URL was typed in, it asks for a new login instead of sending the app
  password to that URL.
- The pending tag-dialog entry no longer stores the app password in plain text
  in `storage.local`; the dialog reads the encrypted credentials itself.
- Login Flow responses are validated: the poll endpoint must be on the entered
  server, the login page must use `https://`, the returned credentials must be
  present, and the server URL in the response may not switch to another origin.
- The background script only accepts messages from the add-on's own pages.

### Internal
- Shared helpers (credentials, URL checks, tag API, notifications) moved to
  `common.js`; the unused in-page toast code was removed (Thunderbird always
  reports via desktop notifications).
- Code comments are now consistently in English.

## [1.1.1]

### Changed
- Improved translation

## [1.1.0]

### Added
- Save the current page from the context menu in content tabs (opened links,
  RSS articles), with or without tags — sends the rendered HTML along so
  paywalled/JS-rendered pages don't need a second server-side fetch. Works
  against both Nextcloud and `merlin-server`.
- Save an email itself as an article from the message-list context menu
  ("Mail an Merlin senden"), using the subject as the article title and the
  sender as the author
  - Support for `merlin-server` as an alternative backend to Nextcloud, with a
  backend-type toggle in the settings UI
- Tag resolution against the standalone server's `/api/tags` endpoint

### Changed
- `messagesRead` permission added (required to read email content for the new mail-save feature)

### Security
- Explicit `content_security_policy` declared in `manifest.json` instead of relying on the implicit MV3 default
- Save dialog status/empty messages now built via DOM APIs instead of `innerHTML`
- Tag input capped at 100 characters per tag / 50 tags


## [1.0.0]

Initial release.

### Added
- Save link and save page from the context menu, with or without tags
- Nextcloud Login Flow for credential setup without manual app-password entry
- AES-GCM encrypted local credential storage (no sync)
- Desktop notifications for save success/failure
- Localization (English, German)
