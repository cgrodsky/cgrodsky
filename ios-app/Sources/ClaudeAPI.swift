import Foundation

enum ClaudeError: LocalizedError {
    case noKey
    case http(Int, String)
    case refused(String)
    case badOutput
    case truncated
    case network(String)

    var errorDescription: String? {
        switch self {
        case .noKey: return "Add your Claude API key in Settings first."
        case .http(let code, let msg): return "Claude API error \(code): \(msg)"
        case .refused(let why): return "Claude declined this request. \(why)"
        case .badOutput: return "Claude's answer came back in a shape I couldn't read. Try again."
        case .truncated: return "Claude ran out of room before finishing. Try again, or ask about a smaller part."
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
        ["claude-fable-5", "claude-fable-5-1", "claude-fable-5-2",
         "claude-opus-5", "claude-opus-5-5", "claude-opus-5-6",
         "claude-sonnet-5-5", "claude-sonnet-5-6"].contains(model)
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

        // Raw HTTP has none of the SDK's retries, so retry rate limits and overloads a couple of times.
        var data = Data()
        var status = 0
        var attempt = 0
        while true {
            let resp: URLResponse
            do {
                (data, resp) = try await Self.session.data(for: r)
            } catch {
                throw ClaudeError.network(error.localizedDescription)
            }
            let http = resp as? HTTPURLResponse
            status = http?.statusCode ?? 0
            if [429, 503, 529].contains(status), attempt < 2 {
                let wait = Double(http?.value(forHTTPHeaderField: "retry-after") ?? "") ?? Double(2 << attempt)
                try? await Task.sleep(nanoseconds: UInt64(min(max(wait, 1), 30) * 1_000_000_000))
                attempt += 1
                continue
            }
            break
        }
        let parsed = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
        guard status == 200 else {
            let err = parsed?["error"] as? [String: Any]
            let msg = (err?["message"] as? String) ?? String(decoding: data.prefix(300), as: UTF8.self)
            throw ClaudeError.http(status, msg)
        }
        guard let json = parsed, let content = json["content"] as? [[String: Any]] else { throw ClaudeError.badOutput }
        let stop = json["stop_reason"] as? String ?? ""
        if stop == "refusal" {
            let details = json["stop_details"] as? [String: Any]
            throw ClaudeError.refused((details?["explanation"] as? String) ?? "")
        }
        if stop == "schema_enforcement_failed" { throw ClaudeError.badOutput }
        let text = content.compactMap { block -> String? in
            (block["type"] as? String) == "text" ? block["text"] as? String : nil
        }.joined()
        if stop == "max_tokens" {
            if schema != nil || text.isEmpty { throw ClaudeError.truncated }
            return text + "\n\n(The answer was cut off because it got too long.)"
        }
        guard !text.isEmpty else { throw ClaudeError.badOutput }
        return text
    }
}
