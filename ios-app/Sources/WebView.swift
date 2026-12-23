import SwiftUI
import WebKit

/// The Windows 12 web view. Loads `win12://<sha>/index.html` for the chosen commit.
struct Win12WebView: UIViewRepresentable {
    let sha: String?
    let reloadToken: Int
    @EnvironmentObject var settings: AppSettings
    @EnvironmentObject var state: AppState

    func makeCoordinator() -> Coordinator { Coordinator(state: state) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(Win12SchemeHandler(settings: settings), forURLScheme: Win12SchemeHandler.scheme)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.javaScriptCanOpenWindowsAutomatically = true
        config.websiteDataStore = .default()

        let content = WKUserContentController()
        content.addUserScript(WKUserScript(source: Self.startupScript, injectionTime: .atDocumentStart, forMainFrameOnly: false))
        content.addUserScript(WKUserScript(source: InspectScript.source, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        content.add(context.coordinator, name: "inspect")
        config.userContentController = content

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.isOpaque = false
        webView.backgroundColor = .black
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        state.win12WebView = webView
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        let co = context.coordinator
        guard let sha = sha else { return }
        if co.loadedSha != sha || co.loadedToken != reloadToken {
            co.loadedSha = sha
            co.loadedToken = reloadToken
            if let url = Win12SchemeHandler.url(sha: sha) {
                webView.load(URLRequest(url: url))
            }
        }
    }

    /// Runs before any page script. Pages served from a custom scheme may be refused localStorage
    /// by WebKit; Windows 12 saves everything there, so give it an in-memory one in that case.
    static let startupScript = """
    (function () {
      function works(s) { try { var k = '__w12mgr'; s.setItem(k, '1'); s.removeItem(k); return true; } catch (e) { return false; } }
      function shim() {
        var m = {};
        return {
          getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
          setItem: function (k, v) { m[k] = String(v); },
          removeItem: function (k) { delete m[k]; },
          clear: function () { m = {}; },
          key: function (i) { return Object.keys(m)[i] || null; },
          get length() { return Object.keys(m).length; }
        };
      }
      ['localStorage', 'sessionStorage'].forEach(function (name) {
        var ok = false;
        try { ok = works(window[name]); } catch (e) { ok = false; }
        if (!ok) { try { Object.defineProperty(window, name, { value: shim(), configurable: true }); } catch (e) {} }
      });
      window.WIN12_NATIVE = { platform: 'ios', manager: true, version: '1.0' };
    })();
    """

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.name == "inspect", let d = message.body as? [String: Any] else { return }
            let src = (d["src"] as? String ?? "").trimmingCharacters(in: .whitespaces)
            state.inspectHit = InspectHit(tag: d["tag"] as? String ?? "div",
                                          text: d["text"] as? String ?? "",
                                          src: src.isEmpty ? nil : src,
                                          alt: d["alt"] as? String,
                                          selector: d["selector"] as? String ?? "",
                                          windowTitle: d["windowTitle"] as? String)
        }

        var loadedSha: String?
        var loadedToken = -1
        let state: AppState

        init(state: AppState) { self.state = state }

        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
            state.webLoading = true
            state.webError = nil
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            state.webLoading = false
            state.applyInspectMode()
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            state.webLoading = false
            state.webError = error.localizedDescription
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            state.webLoading = false
            if (error as NSError).code != NSURLErrorCancelled {
                state.webError = error.localizedDescription
            }
        }

        // The main frame must stay on Windows 12: a page that sets location.href to an outside site
        // (a sign-in, a mailto: link) opens that in Safari / Mail instead of replacing the desktop.
        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url, let scheme = url.scheme?.lowercased() else {
                decisionHandler(.allow)
                return
            }
            let internalSchemes = [Win12SchemeHandler.scheme, "about", "blob", "data", "javascript"]
            let mainFrame = navigationAction.targetFrame?.isMainFrame ?? true
            if mainFrame && !internalSchemes.contains(scheme) {
                UIApplication.shared.open(url)
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
        }

        // Links that want a new window (target=_blank / window.open) go to Safari.
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = navigationAction.request.url, ["http", "https"].contains(url.scheme?.lowercased() ?? "") {
                UIApplication.shared.open(url)
            }
            return nil
        }

        // alert() / confirm() / prompt() from the page. Returns false when nothing could present the
        // alert; the caller must then call the completion handler itself (WebKit crashes otherwise).
        private func present(_ alert: UIAlertController, from webView: WKWebView) -> Bool {
            var top = webView.window?.rootViewController
                ?? UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow?.rootViewController }.first
            while let next = top?.presentedViewController { top = next }
            guard let host = top, !host.isBeingPresented, !host.isBeingDismissed else { return false }
            host.present(alert, animated: true)
            return true
        }

        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
            if !present(a, from: webView) { completionHandler() }
        }

        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
            if !present(a, from: webView) { completionHandler(false) }
        }

        func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
            let a = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
            a.addTextField { $0.text = defaultText }
            a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
            a.addAction(UIAlertAction(title: "OK", style: .default) { [weak a] _ in completionHandler(a?.textFields?.first?.text ?? "") })
            if !present(a, from: webView) { completionHandler(nil) }
        }
    }
}
