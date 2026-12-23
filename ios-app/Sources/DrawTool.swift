import UIKit
import WebKit

/// Lets Claude draw: it writes SVG, the app renders it to a PNG, shows it in the chat and keeps it in the Files tab.
extension AppState {
    static let drawTool = ClaudeTool(
        name: "draw_picture",
        description: "Draw a picture. Write complete SVG code (with a viewBox, 1024 wide is good; gradients, shapes, text and filters all work). The app renders it to a PNG, shows it in the chat and saves it in the Files tab; you also get the rendered image back so you can check and redraw. This is drawing, not photography: real photos cannot be made here. To use the picture in Windows 12, also write_file the SVG into assets/ and save.",
        input: ["type": "object", "properties": ["title": ["type": "string", "description": "Short name for the file"], "svg": ["type": "string", "description": "The full <svg …>…</svg> markup"]], "required": ["title", "svg"]])

    func runDrawTool(input: [String: Any], replyID: UUID) async -> Any {
        guard let svg = input["svg"] as? String, svg.range(of: "<svg", options: .caseInsensitive) != nil, svg.contains("</svg>") else {
            return "Error: svg must be complete <svg …>…</svg> markup."
        }
        let remote = svg.range(of: #"(href|src)\s*=\s*["']?\s*(https?:|//)"#, options: [.regularExpression, .caseInsensitive]) != nil
            || svg.range(of: #"url\(\s*["']?\s*(https?:|//)"#, options: [.regularExpression, .caseInsensitive]) != nil
            || svg.range(of: "@import", options: .caseInsensitive) != nil
        if svg.range(of: "<script", options: .caseInsensitive) != nil || svg.range(of: "<foreignObject", options: .caseInsensitive) != nil || remote {
            return "Error: scripts, foreignObject and outside links are not allowed in pictures. Draw with shapes, paths, text and gradients."
        }
        let rawTitle = (input["title"] as? String ?? "picture").trimmingCharacters(in: .whitespaces)
        let safe = rawTitle.replacingOccurrences(of: "[^A-Za-z0-9 _-]", with: "", options: .regularExpression).prefix(40).trimmingCharacters(in: .whitespaces)
        let name = safe.isEmpty ? "picture" : String(safe)
        guard let png = await SVGRenderer.shared.render(svg: svg, width: 1024) else {
            return "Error: the picture could not be rendered. Check the SVG for mistakes (unclosed tags, bad numbers)."
        }
        var made: [Attachment] = []
        if let a = UploadStore.save(data: png, name: name + ".png") { made.append(a) }
        if let a = UploadStore.save(data: Data(svg.utf8), name: name + ".svg") { made.append(a) }
        guard !made.isEmpty else { return "Error: the picture could not be saved." }
        update(replyID) { $0.attachments.append(contentsOf: made) }
        persistChat()
        var blocks: [[String: Any]] = [["type": "text", "text": "Drew \(name).png (\(Fmt.bytes(png.count))). It is shown in the chat and saved in the Files tab under uploads. Here is how it came out:"]]
        if let jpg = UIImage(data: png)?.jpegData(compressionQuality: 0.6) {
            blocks.append(["type": "image", "source": ["type": "base64", "media_type": "image/jpeg", "data": jpg.base64EncodedString()]])
        }
        return blocks
    }
}

/// Renders SVG markup to PNG with a hidden web view that sits behind the app's views.
@MainActor
final class SVGRenderer: NSObject, WKNavigationDelegate {
    static let shared = SVGRenderer()
    private var webView: WKWebView?
    private var waiting: CheckedContinuation<Void, Never>?

    private func makeWebView() -> WKWebView? {
        if let w = webView { return w }
        let config = WKWebViewConfiguration()
        let wv = WKWebView(frame: CGRect(x: 0, y: 0, width: 1024, height: 1024), configuration: config)
        wv.navigationDelegate = self
        wv.isOpaque = false
        wv.backgroundColor = .clear
        wv.scrollView.backgroundColor = .clear
        wv.isUserInteractionEnabled = false
        wv.accessibilityElementsHidden = true
        // It must be in a window to draw; the app's root view covers it completely.
        guard let window = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.windows.first(where: { $0.isKeyWindow }) }).first else { return nil }
        window.insertSubview(wv, at: 0)
        webView = wv
        return wv
    }

    func render(svg: String, width: CGFloat) async -> Data? {
        guard let wv = makeWebView() else { return nil }
        let html = """
        <!doctype html><html><head><meta name="viewport" content="width=\(Int(width))"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:"><style>html,body{margin:0;padding:0;background:transparent}svg{display:block;width:\(Int(width))px;height:auto}</style></head><body>\(svg)</body></html>
        """
        wv.frame = CGRect(x: 0, y: 0, width: width, height: width)
        finishWait()
        wv.loadHTMLString(html, baseURL: nil)
        // Wait for the page, but never forever: a killed web process or a bad load resumes after 10 s.
        let timeout = Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 10_000_000_000)
            self?.finishWait()
        }
        await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in waiting = c }
        timeout.cancel()
        try? await Task.sleep(nanoseconds: 300_000_000)
        let h = (try? await wv.evaluateJavaScript("(function(){var s=document.querySelector('svg');return s?Math.ceil(s.getBoundingClientRect().height):0;})()")) as? Double ?? 0
        let height = max(64, min(4096, h > 0 ? CGFloat(h) : width))
        wv.frame = CGRect(x: 0, y: 0, width: width, height: height)
        try? await Task.sleep(nanoseconds: 150_000_000)
        let cfg = WKSnapshotConfiguration()
        cfg.rect = CGRect(x: 0, y: 0, width: width, height: height)
        cfg.afterScreenUpdates = true
        let image: UIImage? = await withCheckedContinuation { cont in
            wv.takeSnapshot(with: cfg) { img, _ in cont.resume(returning: img) }
        }
        return image?.pngData()
    }

    private func finishWait() {
        waiting?.resume()
        waiting = nil
    }

    nonisolated func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        Task { @MainActor in self.finishWait() }
    }
    nonisolated func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        Task { @MainActor in self.finishWait() }
    }
    nonisolated func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        Task { @MainActor in self.finishWait() }
    }
    nonisolated func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        Task { @MainActor in
            self.finishWait()
            self.webView?.removeFromSuperview()
            self.webView = nil
        }
    }
}
