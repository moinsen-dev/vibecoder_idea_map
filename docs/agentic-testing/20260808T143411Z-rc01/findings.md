# Findings

## AT-001 — Modal dialogs allow keyboard focus to escape into the background page

- Category: `accessibility problem`
- Severity: `MAJOR`
- Confidence: `CONFIRMED`
- Coverage: `COV-008`
- Affected route: "/"
- Affected function: "Account and idea modal keyboard focus management"
- Affected personas: []
- Expected: "Keyboard focus remains within the open modal dialog until the user closes it, consistent with the A9 keyboard-access requirement."
- Observed: "In both account and idea dialogs, repeated Tab presses moved focus to the page footer behind the modal, including Impressum, Datenschutz, and Nutzungsbedingungen links."
- Reproduction steps: ["Open the account dialog on the public home route.","Press Tab repeatedly through the account controls without closing the dialog.","Observe focus move to the background footer links while the account dialog remains open.","Close the account dialog, open an idea interpretation dialog, and repeat the Tab sequence.","Observe focus again move from the open idea dialog to the background footer links."]
- Evidence: ["evidence/AT-001.txt"]
- Expected-state sources: ["docs/03-acceptance.md#A9 — Browser usability and accessibility","docs/05-design-system.md#Approved V2 extension boundary"]
- User impact: "Keyboard and screen-reader users can interact with hidden background navigation while a modal remains open, causing loss of context and an unreliable dialog experience."
