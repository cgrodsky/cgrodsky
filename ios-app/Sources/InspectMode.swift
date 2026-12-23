import SwiftUI
import WebKit

/// Something tapped inside Windows 12 while the pencil (inspect) mode is on.
struct InspectHit: Identifiable, Equatable {
    var id = UUID()
    var tag: String          // "img", "button", "div"…
    var text: String         // visible text, trimmed
    var src: String?         // image source (path inside the repo when it is a repo file)
    var alt: String?
    var selector: String     // a CSS-ish path to the element
    var windowTitle: String? // title of the Windows 12 window it sits in
    var isImage: Bool { tag == "img" || src != nil }
    /// True when the image is a file in the repo (not a data: URL or an outside link).
    var isRepoImage: Bool {
        guard let s = src?.lowercased() else { return false }
        return !(s.hasPrefix("data:") || s.hasPrefix("blob:") || s.hasPrefix("http") || s.hasPrefix("//"))
    }
    var label: String {
        if isImage { return (src.map { ($0 as NSString).lastPathComponent } ?? "picture") }
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return t.isEmpty ? "<\(tag)>" : (t.count > 60 ? String(t.prefix(57)) + "…" : t)
    }
    /// How the element is described to Claude.
    var description: String {
        var s = "Element: <\(tag)> at \(selector)"
        if let w = windowTitle, !w.isEmpty { s += " in the window \u{201C}\(w)\u{201D}" }
        if let src = src { s += "\nImage: \(src)" }
        if let a = alt, !a.isEmpty { s += "\nAlt text: \(a)" }
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if !t.isEmpty { s += "\nText: \u{201C}\(t.count > 300 ? String(t.prefix(300)) + "…" : t)\u{201D}" }
        return s
    }
}

/// Script for the Windows 12 web view: when inspect mode is on, taps are caught (not passed to the
/// page), the element is outlined and sent to the app.
enum InspectScript {
    static let source = """
    (function () {
      if (window.__w12InspectSet) return;
      var on = false, last = null, timer = null, picked = false;
      function path(el) {
        var parts = [];
        while (el && el.nodeType === 1 && parts.length < 6) {
          var p = el.tagName.toLowerCase();
          if (el.id) { p += '#' + el.id; parts.unshift(p); break; }
          var cls = (el.className && typeof el.className === 'string') ? el.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2) : [];
          if (cls.length) p += '.' + cls.join('.');
          parts.unshift(p);
          el = el.parentElement;
        }
        return parts.join(' > ');
      }
      function clear() { if (last) { last.style.outline = last.__w12o || ''; last = null; } }
      function pick(x, y, target) {
        if (!on) return;
        var el = document.elementFromPoint(x, y) || target;
        if (!el || el === document.documentElement || el === document.body) return;
        // It is a picture only if the finger is on the image itself (or the element is just a wrapper around one).
        var img = null;
        if (el.tagName === 'IMG') { img = el; }
        else if (el.children && el.children.length === 1 && el.children[0].tagName === 'IMG' && !(el.textContent || '').trim()) { img = el.children[0]; }
        var bg = null;
        if (!img) { var cs = getComputedStyle(el); var m = /url\\(["']?([^"')]+)["']?\\)/.exec(cs.backgroundImage || ''); if (m && !(el.textContent || '').trim()) bg = m[1]; }
        clear(); if (timer) { clearTimeout(timer); timer = null; }
        last = el; el.__w12o = el.style.outline; el.style.outline = '3px solid #D0BCFF';
        var win = el.closest && (el.closest('.win') || el.closest('.window'));
        var title = win ? (win.querySelector('.title, .titlebar, .win-title, .ttl') || {}).innerText : '';
        var src = img ? (img.getAttribute('src') || '') : (bg || '');
        if (src.length > 200) { src = src.slice(0, 60) + '… (inline image, ' + Math.round(src.length / 1024) + ' KB)'; }
        var msg = {
          tag: img ? 'img' : el.tagName.toLowerCase(),
          text: (el.innerText || el.value || el.getAttribute('aria-label') || el.title || '').trim().slice(0, 400),
          src: src, alt: img ? (img.alt || '') : '',
          selector: path(el), windowTitle: (title || '').trim().slice(0, 80)
        };
        try { window.webkit.messageHandlers.inspect.postMessage(msg); } catch (err) {}
        timer = setTimeout(clear, 1500);
      }
      // A tap is picked on pointerup (finger, pencil and mouse all send it); the click that may follow is swallowed.
      ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'dblclick', 'contextmenu'].forEach(function (ev) {
        window.addEventListener(ev, function (e) {
          if (!on) return;
          e.stopPropagation(); e.stopImmediatePropagation();
          if (ev !== 'touchstart' && ev !== 'touchend') { e.preventDefault(); }
          if (ev === 'pointerup') { picked = true; pick(e.clientX, e.clientY, e.target); setTimeout(function () { picked = false; }, 600); }
          else if (ev === 'click' && !picked) { pick(e.clientX, e.clientY, e.target); }
        }, { capture: true, passive: false });
      });
      window.__w12InspectSet = function (v) { on = !!v; if (!on) clear(); document.documentElement.style.cursor = on ? 'crosshair' : ''; };
    })();
    """
}

/// Android-style switch: eye (just use Windows 12) or pencil (tap things to edit, ask, report).
struct M3SwitchStyle: ToggleStyle {
    var offIcon = "eye.fill"
    var onIcon = "pencil"
    func makeBody(configuration: Configuration) -> some View {
        Button { withAnimation(.spring(response: 0.25, dampingFraction: 0.8)) { configuration.isOn.toggle() } } label: {
            ZStack(alignment: configuration.isOn ? .trailing : .leading) {
                Capsule()
                    .fill(configuration.isOn ? M3.primary : M3.surfaceContainerHighest)
                    .overlay(Capsule().stroke(configuration.isOn ? M3.primary : M3.outline, lineWidth: 2))
                    .frame(width: 52, height: 32)
                Circle()
                    .fill(configuration.isOn ? M3.onPrimary : M3.outline)
                    .frame(width: configuration.isOn ? 24 : 16, height: configuration.isOn ? 24 : 16)
                    .overlay(
                        Image(systemName: configuration.isOn ? onIcon : offIcon)
                            .font(.system(size: configuration.isOn ? 13 : 9, weight: .bold))
                            .foregroundColor(configuration.isOn ? M3.primary : M3.surfaceContainerHighest)
                    )
                    .padding(.horizontal, configuration.isOn ? 4 : 8)
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(configuration.isOn ? "Edit mode" : "View mode")
    }
}

/// The sheet shown after tapping something in pencil mode.
struct InspectSheet: View {
    @EnvironmentObject var state: AppState
    @EnvironmentObject var settings: AppSettings
    @Environment(\.dismiss) private var dismiss
    let hit: InspectHit
    @State private var newText = ""
    @State private var note = ""
    @State private var mode: Mode = .menu
    @State private var busyNote: String?
    enum Mode { case menu, editText, newImage, reportBug, fixBug }
    private var fileForBug: String { hit.isRepoImage ? cleanPath(hit.src ?? "") : "" }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 12) {
                Image(systemName: hit.isImage ? "photo" : "textformat").font(.system(size: 22)).foregroundColor(M3.primary)
                VStack(alignment: .leading, spacing: 2) {
                    Text(hit.label).font(.system(size: 17, weight: .semibold)).foregroundColor(M3.onSurface).lineLimit(2)
                    Text(hit.selector + (hit.windowTitle.map { $0.isEmpty ? "" : " · \($0)" } ?? "")).font(.system(size: 11, design: .monospaced)).foregroundColor(M3.onSurfaceVariant).lineLimit(2)
                }
                Spacer()
                Button { dismiss() } label: { Image(systemName: "xmark") }.buttonStyle(M3IconButton())
            }
            if hit.isImage, let src = hit.src, let url = imageURL(src) {
                AsyncImage(url: url) { img in img.resizable().scaledToFit() } placeholder: { ProgressView().tint(M3.primary) }
                    .frame(maxWidth: .infinity, maxHeight: 180)
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            } else if !hit.text.isEmpty {
                Text(hit.text).font(.system(size: 14)).foregroundColor(M3.onSurfaceVariant).lineLimit(5)
                    .padding(10).frame(maxWidth: .infinity, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(M3.surfaceContainerLow))
            }

            switch mode {
            case .menu:
                VStack(spacing: 8) {
                    if hit.isImage {
                        SideAction(icon: "paintbrush.pointed.fill", title: "Change this picture", detail: "Tell Claude what it should be; it draws and swaps it") { mode = .newImage }
                    } else {
                        SideAction(icon: "pencil", title: "Edit this text", detail: "Type the new words; Claude changes the code and saves") { newText = hit.text; mode = .editText }
                    }
                    SideAction(icon: "bubble.left.and.bubble.right.fill", title: "Ask Claude about it", detail: "Where it lives in the code and how it works") { ask() }
                    SideAction(icon: "ladybug.fill", title: "Report a bug here", detail: "Adds it to the bug list") { mode = .reportBug }
                    SideAction(icon: "wand.and.stars", title: "Fix a bug here", detail: "Describe what is wrong; Claude fixes and saves") { mode = .fixBug }
                    if hit.isRepoImage, let src = hit.src {
                        SideAction(icon: "doc.text", title: "Open the image file", detail: cleanPath(src)) { state.openFile(cleanPath(src)); dismiss() }
                    }
                }
            case .editText:
                M3TextField(label: "New text", text: $newText, placeholder: "What should it say?")
                HStack { Button("Back") { mode = .menu }.buttonStyle(M3TextButton()); Spacer(); Button("Change it") { editText() }.buttonStyle(M3FilledButton()).disabled(newText.trimmingCharacters(in: .whitespaces).isEmpty || newText == hit.text) }
            case .newImage:
                M3TextField(label: "What should the picture be?", text: $note, placeholder: "a red race car, a smiling sun…")
                HStack { Button("Back") { mode = .menu }.buttonStyle(M3TextButton()); Spacer(); Button("Make it") { newImage() }.buttonStyle(M3FilledButton()).disabled(note.trimmingCharacters(in: .whitespaces).isEmpty) }
            case .reportBug:
                M3TextField(label: "What is wrong?", text: $note, placeholder: "the button does nothing, wrong spelling…")
                HStack { Button("Back") { mode = .menu }.buttonStyle(M3TextButton()); Spacer(); Button("Add bug") { report() }.buttonStyle(M3FilledButton()).disabled(note.trimmingCharacters(in: .whitespaces).isEmpty) }
            case .fixBug:
                M3TextField(label: "What is wrong?", text: $note, placeholder: "describe the problem")
                HStack { Button("Back") { mode = .menu }.buttonStyle(M3TextButton()); Spacer(); Button("Fix it") { fix() }.buttonStyle(M3FilledButton()).disabled(note.trimmingCharacters(in: .whitespaces).isEmpty) }
            }
            if !settings.hasGitHubToken && (mode == .editText || mode == .newImage || mode == .fixBug) {
                Text("Claude needs a GitHub token (Settings) to save changes.").font(.system(size: 12)).foregroundColor(M3.error)
            }
            if let n = busyNote ?? (state.chatBusy ? "Claude is still working on the last request. Wait for it to finish, then try again." : nil) {
                Text(n).font(.system(size: 12)).foregroundColor(M3.error)
            }
            Spacer(minLength: 0)
        }
        .padding(20)
        .background(M3.surfaceContainer.ignoresSafeArea())
        .preferredColorScheme(.dark)
    }

    private func cleanPath(_ src: String) -> String {
        var s = src
        if let r = s.range(of: "?") { s = String(s[..<r.lowerBound]) }
        if let r = s.range(of: "/app/"), s.hasPrefix("win12://") {
            s = String(s[r.upperBound...])
            if let slash = s.firstIndex(of: "/") { s = String(s[s.index(after: slash)...]) }   // drop the sha
        }
        while s.hasPrefix("./") || s.hasPrefix("/") { s = String(s.dropFirst(s.hasPrefix("./") ? 2 : 1)) }
        return s
    }

    private func imageURL(_ src: String) -> URL? {
        guard hit.isRepoImage, let c = state.current else { return nil }
        let p = cleanPath(src)
        let folder = settings.cleanFolder
        return URL(string: "https://raw.githubusercontent.com/\(settings.owner)/\(settings.repo)/\(c.sha)/\(folder.isEmpty ? p : folder + "/" + p)")
    }

    private func ask() {
        state.draftPrefill = "About this part of Windows 12:\n\(hit.description)\n\nQuestion: "
        state.tab = 1
        dismiss()
    }

    private func editText() {
        let q = "In Windows 12, change this text to \u{201C}\(newText.trimmingCharacters(in: .whitespaces))\u{201D}.\n\(hit.description)\n\nFind where it comes from with search_code (it may be in a JS string or in index.html), change only that, run check_js on changed .js files, then save_to_github. Tell me in one sentence what you changed."
        send(q)
    }

    private func newImage() {
        let q = "Replace this picture in Windows 12 with: \(note.trimmingCharacters(in: .whitespaces)).\n\(hit.description)\n\nDraw it with draw_picture (SVG, same shape as the old one), then write_file the SVG into assets/ with a new name, find where the old image is used with search_code, point it at the new file, check_js changed .js files and save_to_github. Keep it PG and original (no real brands or game characters). Tell me in one sentence what you did."
        send(q)
    }

    /// Sends a question to Claude; stays open with a note when Claude is busy.
    private func send(_ q: String) {
        if state.chatBusy { busyNote = "Claude is still working on the last request. Wait for it to finish, then try again."; return }
        if state.sendChat(q) { state.tab = 1; dismiss() }
        else { busyNote = state.settings.hasKey ? "Could not send: Windows 12 has not loaded yet." : "Add your Claude API key in Settings first." }
    }

    private func report() {
        state.addBug(file: fileForBug, line: 0, what: "\(note.trimmingCharacters(in: .whitespaces)) (\(hit.label), \(hit.selector))")
        state.tab = 1
        dismiss()
    }

    private func fix() {
        if state.chatBusy { busyNote = "Claude is still working on the last request. Wait for it to finish, then try again."; return }
        let what = note.trimmingCharacters(in: .whitespaces)
        state.addBug(file: fileForBug, line: 0, what: "\(what) (\(hit.label))")
        if let b = state.bugs.first { state.fixBugWithContext(b, extra: hit.description) }
        state.tab = 1
        dismiss()
    }
}
