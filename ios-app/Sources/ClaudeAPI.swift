import Foundation

enum ClaudeError: LocalizedError {
    case noKey
    case http(Int, String)
    case refused(String)
    case badOutput
    case network(String)

    var errorDescription: String? {
        switch self {
        case .noKey: return "Add your Claude API key in Settings first."
        case .http(let code, let msg): return "Claude API error \(code): \(msg)"
        case .refused(let why): return "Claude declined this request. \(why)"
        case .badOutput: return "Claude's answer came back in a shape I couldn't read. Try again."
        case .network(let msg): return "Network problem: \(msg)"
        }
    }
}

/// A content block for the system prompt. `cached` adds a prompt-cache breakpoint so follow-up
/// questions that send the same code again are much cheaper.
struct SystemBlock {
    var text: String
    var cached: Bool = false

    var json: [String: Any] {
        var b: [String: Any] = ["type": "text", "text": text]
        if cached { b["cache_control"] = ["type": "ephemeral"] }
        return b
    }
}

/// Raw HTTP client for the Claude Messages API (there is no official Swift SDK).
struct ClaudeAPI {
    let apiKey: String
    let model: String

    static let session: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 600
        c.timeoutIntervalForResource = 900
        c.urlCache = nil
        return URLSession(configuration: c)
    }()

    /// Models that support the server-side refusal fallback (fallbacks: "default").
    private var supportsFallback: Bool {
        ["claude-opus-5", "claude-sonnet-5", "claude-fable-5"].contains { model.hasPrefix($0) }
    }

    /// Sends one Messages request and returns the text of the answer.
    /// - schema: when given, Claude must answer with JSON matching this JSON Schema.
    func send(system: [SystemBlock], messages: [[String: Any]], maxTokens: Int, effort: String,
              schema: [String: Any]? = nil) async throws -> String {
        let key = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !key.isEmpty else { throw ClaudeError.noKey }

        var body: [String: Any] = [
            "model": model,
            "max_tokens": maxTokens,
            "system": system.map { $0.json },
            "messages": messages,
        ]
        var outputConfig: [String: Any] = ["effort": effort]
        if let schema = schema {
            outputConfig["format"] = ["type": "json_schema", "schema": schema]
        }
        body["output_config"] = outputConfig
        if supportsFallback { body["fallbacks"] = "default" }

        guard let url = URL(string: "https://api.anthropic.com/v1/messages") else { throw ClaudeError.badOutput }
        var r = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 600)
        r.httpMethod = "POST"
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.setValue(key, forHTTPHeaderField: "x-api-key")
        r.setValue("2026-10-21", forHTTPHeaderField: "anthropic-version")
        if supportsFallback { r.setValue("server-side-fallback-2026-07-01", forHTTPHeaderField: "anthropic-beta") }
        r.httpBody = try JSONSerialization.data(withJSONObject: body)

        let data: Data
        let resp: URLResponse
        do {
            (data, resp) = try await Self.session.data(for: r)
        } catch {
            throw ClaudeError.network(error.localizedDescription)
        }
        let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
        let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
        guard status == 200 else {
            let err = obj?["error"] as? [String: Any]
            let msg = (err?["message"] as? String) ?? String(decoding: data.prefix(300), as: UTF8.self)
            throw ClaudeError.http(status, msg)
        }
        guard let obj = obj, let content = obj["content"] as? [[String: Any]] else { throw ClaudeError.badOutput }
        let stop = obj["stop_reason"] as? String ?? ""
        if stop == "refusal" {
            let details = obj["stop_details"] as? [String: Any]
            throw ClaudeError.refused((details?["explanation"] as? String) ?? "")
        }
        if stop == "schema_enforcement_failed" { throw ClaudeError.badOutput }
        let text = content.compactMap { block -> String? in
            (block["type"] as? String) == "text" ? block["text"] as? String : nil
        }.joined()
        guard !text.isEmpty else { throw ClaudeError.badOutput }
        if stop == "max_tokens" { return text + "\n\n(The answer was cut off because it got too long.)" }
        return text
    }
}
