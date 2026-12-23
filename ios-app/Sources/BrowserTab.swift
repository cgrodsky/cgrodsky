import SwiftUI
import WebKit

/// One web view that lives as long as the app, so the page stays when you switch tabs.
final class BrowserModel: NSObject, ObservableObject, WKNavigationDelegate {
    @Published var url: URL?
    @Published var title = ""
    @Published var loading = false
    @Published var canGoBack = false
    @Published var canGoForward = false
    @Published var error: String?
    @Published var sending = false
    @Published var sentNote: String?

    lazy var webView: WKWebView = {
        let config = WKWebViewConfiguration()
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.allowsInlineMediaPlayback = true
        // No saved logins or cookies: a fresh, private session every launch, so nothing on a page can act as you.
        config.websiteDataStore = .nonPersistent()
        let wv = WKWebView(frame: .zero, configuration: config)
        wv.navigationDelegate = self
        wv.allowsBackForwardNavigationGestures = true
        wv.customUserAgent = "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
        return wv
    }()

    static let home = URL(string: "https://duckduckgo.com/")!

    /// A typed address or search words.
    func go(_ raw: String) {
        let t = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return }
        error = nil
        if let u = Self.url(from: t) {
            webView.load(URLRequest(url: u))
        } else {
            var c = URLComponents(string: "https://duckduckgo.com/")!
            c.queryItems = [URLQueryItem(name: "q", value: t)]
            webView.load(URLRequest(url: c.url!))
        }
    }

    static func url(from t: String) -> URL? {
        if t.contains(" ") { return nil }
        if t.hasPrefix("http://") || t.hasPrefix("https://") { return URL(string: t) }
        // Something like "github.com/cgrodsky" or "wikipedia.org"
        if t.contains("."), let u = URL(string: "https://" + t), u.host != nil { return u }
        return nil
    }

    func home() { webView.load(URLRequest(url: Self.home)) }
    func back() { webView.goBack() }
    func forward() { webView.goForward() }
    func reload() { webView.reload() }

    private func sync() {
        url = webView.url
        title = webView.title ?? ""
        canGoBack = webView.canGoBack
        canGoForward = webView.canGoForward
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) { loading = true; error = nil; sync() }
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) { sync() }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { loading = false; sync() }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError e: Error) { loading = false; sync(); if (e as NSError).code != NSURLErrorCancelled { error = e.localizedDescription } }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError e: Error) { loading = false; sync(); if (e as NSError).code != NSURLErrorCancelled { error = e.localizedDescription } }

    /// Grabs the page as text (with its title and address) and a screenshot, as chat attachments.
    func capture() async -> [Attachment] {
        var out: [Attachment] = []
        let pageTitle = (webView.title ?? "").isEmpty ? "page" : webView.title!
        let address = webView.url?.absoluteString ?? ""
        let js = "(function(){var t=document.body?document.body.innerText:'';return t.length>400000?t.slice(0,400000)+'\\n…(cut)':t;})()"
        let text = (try? await webView.evaluateJavaScript(js)) as? String ?? ""
        let header = "Web page: \(pageTitle)\nAddress: \(address)\nSaved: \(Fmt.absolute.string(from: Date()))\n\n"
        let safe = pageTitle.replacingOccurrences(of: "[^A-Za-z0-9 _-]", with: "", options: .regularExpression).prefix(50).trimmingCharacters(in: .whitespaces)
        if let a = UploadStore.save(data: Data((header + text).utf8), name: (safe.isEmpty ? "page" : safe) + ".txt") { out.append(a) }
        let cfg = WKSnapshotConfiguration()
        cfg.afterScreenUpdates = true
        if let img = try? await webView.takeSnapshot(configuration: cfg), let jpg = AppState.jpeg(img, maxPixels: 1600, quality: 0.8),
           let a = UploadStore.save(data: jpg, name: (safe.isEmpty ? "page" : safe) + ".jpg") { out.append(a) }
        return out
    }
}

struct BrowserWebView: UIViewRepresentable {
    let model: BrowserModel
    func makeUIView(context: Context) -> WKWebView {
        if model.webView.url == nil { model.home() }
        return model.webView
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

/// Tab 4: a small browser. Search or type an address, then send the page to Claude.
struct BrowserTab: View {
    @EnvironmentObject var state: AppState
    @ObservedObject var model: BrowserModel
    @State private var field = ""
    @FocusState private var focused: Bool

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Button { model.back() } label: { Image(systemName: "chevron.left") }.buttonStyle(M3IconButton()).disabled(!model.canGoBack)
                Button { model.forward() } label: { Image(systemName: "chevron.right") }.buttonStyle(M3IconButton()).disabled(!model.canGoForward)
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass").foregroundColor(M3.onSurfaceVariant)
                    TextField("Search or type an address", text: $field)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .keyboardType(.webSearch)
                        .submitLabel(.go)
                        .focused($focused)
                        .onSubmit { model.go(field); focused = false }
                        .foregroundColor(M3.onSurface)
                    if model.loading { ProgressView().tint(M3.primary).scaleEffect(0.8) }
                    else if !field.isEmpty { Button { field = "" } label: { Image(systemName: "xmark.circle.fill").foregroundColor(M3.outline) }.buttonStyle(.plain) }
                }
                .padding(.horizontal, 14).padding(.vertical, 10)
                .background(Capsule().fill(M3.surfaceContainerHigh))
                .frame(maxWidth: .infinity)
                Button { model.reload() } label: { Image(systemName: "arrow.clockwise") }.buttonStyle(M3IconButton())
                Button { model.home() } label: { Image(systemName: "house") }.buttonStyle(M3IconButton())
                Button { send() } label: {
                    Label(model.sending ? "Sending…" : "Send to Claude", systemImage: "paperplane.fill")
                }
                .buttonStyle(M3FilledButton())
                .disabled(model.sending || model.url == nil)
            }
            .padding(.horizontal, 12).padding(.vertical, 8)
            .background(M3.surfaceContainer)
            if state.chatBusy, let m = state.chat.last(where: { $0.role == .assistant }) {
                // Live view of what Claude is thinking and doing while it uses the browser.
                Button { state.tab = 1 } label: {
                    HStack(alignment: .top, spacing: 10) {
                        ProgressView().tint(M3.primary).scaleEffect(0.8).padding(.top, 2)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(m.steps.last?.title ?? "Claude is working…").font(.system(size: 13, weight: .semibold)).foregroundColor(M3.onSurface).lineLimit(1)
                            let th = m.thinking.trimmingCharacters(in: .whitespacesAndNewlines)
                            if !th.isEmpty {
                                Text(String(th.suffix(260))).font(.system(size: 12)).italic().foregroundColor(M3.onSurfaceVariant).lineLimit(3)
                            } else if !m.text.isEmpty {
                                Text(String(m.text.suffix(200))).font(.system(size: 12)).foregroundColor(M3.onSurfaceVariant).lineLimit(2)
                            }
                        }
                        Spacer()
                        Image(systemName: "bubble.left.and.bubble.right").foregroundColor(M3.primary)
                    }
                    .padding(.horizontal, 14).padding(.vertical, 8)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(M3.surfaceContainerHigh)
                }
                .buttonStyle(.plain)
            }
            if let n = model.sentNote {
                Text(n).font(.system(size: 13, weight: .semibold)).foregroundColor(M3.success)
                    .padding(.horizontal, 14).padding(.vertical, 6)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(M3.surfaceContainerLow)
            }
            if let e = model.error {
                Text(e).font(.system(size: 13)).foregroundColor(M3.onErrorContainer)
                    .padding(.horizontal, 14).padding(.vertical, 6)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(M3.errorContainer)
            }
            BrowserWebView(model: model)
                .background(Color.white)
        }
        .background(M3.background)
        .onReceive(model.$url) { u in
            if !focused, let u = u { field = u.absoluteString }
        }
    }

    private func send() {
        model.sending = true
        model.sentNote = nil
        Task {
            let files = await model.capture()
            for a in files { state.addAttachment(a) }
            model.sending = false
            if files.isEmpty {
                model.error = "Could not read this page."
            } else {
                model.sentNote = "Page attached to the chat. Ask Claude about it."
                state.draftPrefill = "About this web page: "
                state.tab = 1
            }
        }
    }
}
