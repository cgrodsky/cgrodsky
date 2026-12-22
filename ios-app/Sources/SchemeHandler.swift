import Foundation
import WebKit

/// Serves `win12://app/<commit sha>/<path>` from the repo at that commit, so the web view can run
/// any version of Windows 12. Relative links inside the page (js/..., css/..., assets/...) resolve
/// to the same scheme and commit, and every file gets the right Content-Type. The host is always
/// "app" so every version shares one origin: Windows 12 keeps its localStorage when you switch versions.
final class Win12SchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "win12"

    private let settings: AppSettings
    /// Tasks that are still wanted by WebKit, keyed by the task object. Touched on the main thread only.
    private var active: [ObjectIdentifier: UUID] = [:]

    init(settings: AppSettings) {
        self.settings = settings
    }

    static func url(sha: String, path: String = "index.html") -> URL? {
        URL(string: "\(scheme)://app/\(sha)/\(path)")
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let key = ObjectIdentifier(task)
        let ticket = UUID()
        active[key] = ticket

        guard let url = task.request.url, url.host == "app" else {
            finish(task, key: key, ticket: ticket, status: 400, data: Data("Bad win12 URL".utf8), mime: "text/plain")
            return
        }
        var parts = url.path.split(separator: "/", omittingEmptySubsequences: true).map(String.init)
        guard !parts.isEmpty else {
            finish(task, key: key, ticket: ticket, status: 400, data: Data("Missing commit in win12 URL".utf8), mime: "text/plain")
            return
        }
        let sha = parts.removeFirst()
        var path = parts.joined(separator: "/")
        if path.isEmpty { path = "index.html" } else if url.path.hasSuffix("/") { path += "/index.html" }
        let folder = settings.cleanFolder
        let fullPath = folder.isEmpty ? path : folder + "/" + path
        let api = settings.github
        let mime = Self.mimeType(forPath: path)

        Task {
            var status = 502
            var data = Data()
            do {
                let (d, s) = try await api.raw(sha: sha, path: fullPath)
                data = d
                status = s
            } catch {
                data = Data(("Could not fetch \(fullPath): \(error.localizedDescription)").utf8)
            }
            let payload = data
            let code = status
            await MainActor.run {
                self.finish(task, key: key, ticket: ticket, status: code, data: payload,
                            mime: code == 200 ? mime : "text/plain; charset=utf-8")
            }
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        active[ObjectIdentifier(task)] = nil
    }

    /// Hands the data to WebKit, unless WebKit has stopped this task in the meantime
    /// (calling a stopped task is a crash).
    private func finish(_ task: WKURLSchemeTask, key: ObjectIdentifier, ticket: UUID, status: Int, data: Data, mime: String) {
        guard active[key] == ticket, let url = task.request.url else { return }
        active[key] = nil
        let headers = [
            "Content-Type": mime,
            "Content-Length": String(data.count),
            "Cache-Control": "no-store",
            "Access-Control-Allow-Origin": "*",
        ]
        guard let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers) else {
            task.didFailWithError(URLError(.badServerResponse))
            return
        }
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    static func mimeType(forPath path: String) -> String {
        let ext = (path as NSString).pathExtension.lowercased()
        switch ext {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json", "map": return "application/json; charset=utf-8"
        case "webmanifest": return "application/manifest+json"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "webp": return "image/webp"
        case "avif": return "image/avif"
        case "bmp": return "image/bmp"
        case "ico": return "image/x-icon"
        case "woff": return "font/woff"
        case "woff2": return "font/woff2"
        case "ttf": return "font/ttf"
        case "otf": return "font/otf"
        case "mp3": return "audio/mpeg"
        case "wav": return "audio/wav"
        case "ogg", "oga": return "audio/ogg"
        case "m4a": return "audio/mp4"
        case "mp4", "m4v": return "video/mp4"
        case "webm": return "video/webm"
        case "glb": return "model/gltf-binary"
        case "gltf": return "model/gltf+json"
        case "wasm": return "application/wasm"
        case "txt", "md": return "text/plain; charset=utf-8"
        case "xml": return "application/xml"
        case "pdf": return "application/pdf"
        case "zip": return "application/zip"
        default: return "application/octet-stream"
        }
    }
}
