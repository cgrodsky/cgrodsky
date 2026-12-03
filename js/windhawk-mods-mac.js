/* From Uiverse.io by mrhyddenn - https://uiverse.io/mrhyddenn/cuddly-zebra-68
   MIT License, Copyright (c) mrhyddenn

   Windhawk mod "macOS buttons": restyles the simulation's main action buttons (OK, Save, Get, Install,
   Continue …) as the macOS-style blue gradient button above. The original styles a bare `button`; here
   it is scoped to the sim's existing primary-button classes so toolbars, title bars, toggles and
   icon buttons are left alone. Look and focus behaviour are kept: gradient #4faefc → #006bff, 7px
   radius, white 17px sans-serif text, 4px 12px padding, 150px width, and on focus a slightly
   deeper gradient with a 3px #4faefc outline. Turning the mod off removes the stylesheet. */
window.Windhawk && Windhawk.registerMod({
  id: "macos-buttons",
  name: "macOS buttons",
  author: "w12-community",
  version: "1.0.0",
  updated: "2026-12-03",
  category: "Windows",
  description: "Give the main buttons in every app a glossy blue macOS look.",
  installs: 58400,
  rating: 4.6,
  readme: `## macOS buttons

Turns the main action buttons across Windows 12 (OK, Save, Get, Install, Continue and similar) into a macOS-style button: a blue gradient, rounded corners and white text. When a button has keyboard focus it gets a slightly deeper gradient and a light-blue outline.

Only main buttons change. Title bars, toolbars, toggles and icon buttons keep their usual look.

### Settings
- **Original 150 px width**: every main button is exactly 150 px wide, like the original design. Turn it off to let buttons size to their text (never narrower than 150 px).
- **Original 17 px text**: the original's larger text. Turn it off to keep each app's own text size.

### Credits
Button design from Uiverse.io by **mrhyddenn** (https://uiverse.io/mrhyddenn/cuddly-zebra-68), MIT License.`,
  changelog: [{ version: "1.0.0", date: "2026-12-03", notes: "First release." }],
  settings: [
    { key: "fixedWidth", label: "Original 150 px width", type: "boolean", default: false, description: "On: every main button is exactly 150 px wide. Off: buttons are at least 150 px wide and grow to fit their text." },
    { key: "bigText", label: "Original 17 px text", type: "boolean", default: true, description: "Off: keep each app's own text size." },
  ],
  apply(settings, ctx) {
    // The sim's primary-button classes (one per app family).
    const SEL = [
      ".btn-primary", "button.primary", ".btn.primary", ".mss-btn-primary", ".fx-primary", ".fam-btn-primary",
      ".sh2-primary", ".eg-primary", ".vc-primary", ".su-btn-pri", ".rl-primary", ".rc-btn-primary", ".ptz-primary",
      ".pt-primary", ".pr-primary", ".cr-primary", ".cn-primary", ".or-primary", ".gmr-primary", ".gmr-btn-pri",
      ".fh-primary", ".wh-primary",
    ].join(", ");
    const B = `:is(${SEL})`;
    ctx.css(`
      ${B} {
        ${settings.fixedWidth ? "width: 150px !important; min-width: 0 !important; max-width: none !important;" : "min-width: 150px !important;"}
        padding: 4px 12px !important;
        border: none !important;
        border-radius: 7px !important;
        background: linear-gradient(#4faefc, #006bff) !important;
        color: #fff !important;
        ${settings.bigText ? "font-size: 17px !important;" : ""}
        font-family: sans-serif !important;
        box-shadow: none !important;
        text-shadow: none !important;
      }
      ${B} * { color: inherit !important; }
      ${B}:focus {
        background: linear-gradient(#44aefc, #026bff) !important;
        outline: 3px solid #4faefc !important;
      }
      ${B}:disabled, ${B}[disabled] { opacity: .5; }
    `);
    ctx.log("macOS buttons on");
  },
});
