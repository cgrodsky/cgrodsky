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
        if let u = json["usage"] as? [String: Any] { Self.onUsage?(Self.usage(from: u, output: u["output_tokens"] as? Int ?? 0), json["model"] as? String ?? model) }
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

// MARK: - Streaming with tools

/// What the stream reports while Claude works.
enum ClaudeEvent {
    case thinking(String)                       // a piece of the thinking summary
    case text(String)                           // a piece of the answer
    case toolUse(id: String, name: String, input: [String: Any])
    case finished(stopReason: String, content: [[String: Any]])
    case usage(Usage, model: String?)           // tokens of this request, and the model that really answered
}

/// A tool Claude may call. `input` is a JSON Schema object.
struct ClaudeTool {
    let name: String
    let description: String
    let input: [String: Any]
    var json: [String: Any] { ["name": name, "description": description, "input_schema": input] }
}

extension ClaudeAPI {
    /// Streams one Messages request. Thinking summaries and answer text arrive as they are produced;
    /// tool calls arrive complete; `.finished` carries the whole assistant content (thinking blocks
    /// included, with their signatures) so it can be sent back when continuing after tool results.
    func stream(system: [SystemBlock], messages: [[String: Any]], tools: [ClaudeTool], maxTokens: Int, effort: String) -> AsyncThrowingStream<ClaudeEvent, Error> {
        AsyncThrowingStream { continuation in
            let task = Task {
                do {
                    try await self.runStream(system: system, messages: messages, tools: tools, maxTokens: maxTokens, effort: effort) { continuation.yield($0) }
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    private func runStream(system: [SystemBlock], messages: [[String: Any]], tools: [ClaudeTool], maxTokens: Int, effort: String,
                           emit: @escaping (ClaudeEvent) -> Void) async throws {
        let key = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !key.isEmpty else { throw ClaudeError.noKey }
        var body: [String: Any] = [
            "model": model,
            "max_tokens": maxTokens,
            "system": system.map { $0.json },
            "messages": messages,
            "stream": true,
            "thinking": ["type": "adaptive", "display": "summarized"],
            "output_config": ["effort": effort],
        ]
        if !tools.isEmpty { body["tools"] = tools.map { $0.json } }
        if supportsFallback { body["fallbacks"] = "default" }
        guard let url = URL(string: "https://api.anthropic.com/v1/messages") else { throw ClaudeError.badOutput }
        var r = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 600)
        r.httpMethod = "POST"
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.setValue("text/event-stream", forHTTPHeaderField: "Accept")
        r.setValue(key, forHTTPHeaderField: "x-api-key")
        r.setValue("2026-10-21", forHTTPHeaderField: "anthropic-version")
        if supportsFallback { r.setValue("server-side-fallback-2026-07-01", forHTTPHeaderField: "anthropic-beta") }
        r.httpBody = try JSONSerialization.data(withJSONObject: body)

        var attempt = 0
        while true {
            let bytes: URLSession.AsyncBytes
            let resp: URLResponse
            do {
                (bytes, resp) = try await Self.session.bytes(for: r)
            } catch {
                throw ClaudeError.network(error.localizedDescription)
            }
            let http = resp as? HTTPURLResponse
            let status = http?.statusCode ?? 0
            if status != 200 {
                var data = Data()
                for try await b in bytes { data.append(b); if data.count > 20_000 { break } }
                if [429, 503, 529].contains(status), attempt < 2 {
                    let wait = Double(http?.value(forHTTPHeaderField: "retry-after") ?? "") ?? Double(2 << attempt)
                    try? await Task.sleep(nanoseconds: UInt64(min(max(wait, 1), 30) * 1_000_000_000))
                    attempt += 1
                    continue
                }
                let parsed = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
                let err = parsed?["error"] as? [String: Any]
                throw ClaudeError.http(status, (err?["message"] as? String) ?? String(decoding: data.prefix(300), as: UTF8.self))
            }
            // A 200 that is not an event stream did not come from Claude (a Wi-Fi filter or sign-in page in the way).
            let ctype = (http?.value(forHTTPHeaderField: "Content-Type") ?? "").lowercased()
            if !ctype.contains("text/event-stream") {
                var data = Data()
                for try await b in bytes { data.append(b); if data.count > 2_000 { break } }
                let snippet = String(decoding: data.prefix(160), as: UTF8.self).replacingOccurrences(of: "\n", with: " ")
                throw ClaudeError.network("something on this network answered instead of Claude (the reply was \(ctype.isEmpty ? "unknown" : ctype), not an event stream). Try another Wi-Fi or a phone hotspot. Start of the reply: \(snippet)")
            }
            try await parseSSE(bytes, emit: emit)
            return
        }
    }

    /// Reads server-sent events and rebuilds the content blocks.
    private func parseSSE(_ bytes: URLSession.AsyncBytes, emit: @escaping (ClaudeEvent) -> Void) async throws {
        var usage = Usage()
        var servedModel: String?
        var blocks: [[String: Any]] = []        // finished and in-progress blocks, by index
        var partialJSON: [Int: String] = [:]    // tool input being streamed
        var stopReason = ""
        var eventName = ""
        var sawStart = false

        func handle(event: String, json: [String: Any]) {
            let type = json["type"] as? String ?? event
            switch type {
            case "content_block_start":
                guard let i = json["index"] as? Int, let cb = json["content_block"] as? [String: Any] else { return }
                while blocks.count <= i { blocks.append([:]) }
                var b = cb
                if (b["type"] as? String) == "thinking" { b["thinking"] = b["thinking"] as? String ?? ""; b["signature"] = b["signature"] as? String ?? "" }
                if (b["type"] as? String) == "text" { b["text"] = b["text"] as? String ?? "" }
                if (b["type"] as? String) == "tool_use" { partialJSON[i] = "" }
                blocks[i] = b
            case "content_block_delta":
                guard let i = json["index"] as? Int, i < blocks.count, let d = json["delta"] as? [String: Any] else { return }
                switch d["type"] as? String ?? "" {
                case "text_delta":
                    let t = d["text"] as? String ?? ""
                    blocks[i]["text"] = (blocks[i]["text"] as? String ?? "") + t
                    emit(.text(t))
                case "thinking_delta":
                    let t = d["thinking"] as? String ?? ""
                    blocks[i]["thinking"] = (blocks[i]["thinking"] as? String ?? "") + t
                    emit(.thinking(t))
                case "signature_delta":
                    blocks[i]["signature"] = (blocks[i]["signature"] as? String ?? "") + (d["signature"] as? String ?? "")
                case "input_json_delta":
                    partialJSON[i, default: ""] += d["partial_json"] as? String ?? ""
                default: break
                }
            case "content_block_stop":
                guard let i = json["index"] as? Int, i < blocks.count else { return }
                if (blocks[i]["type"] as? String) == "tool_use" {
                    let raw = partialJSON[i] ?? ""
                    var input: [String: Any] = [:]
                    if !raw.isEmpty, let parsedInput = (try? JSONSerialization.jsonObject(with: Data(raw.utf8))) as? [String: Any] { input = parsedInput }
                    blocks[i]["input"] = input
                    emit(.toolUse(id: blocks[i]["id"] as? String ?? "", name: blocks[i]["name"] as? String ?? "", input: input))
                }
            case "message_start":
                sawStart = true
                if let m = json["message"] as? [String: Any] {
                    servedModel = m["model"] as? String
                    if let u = m["usage"] as? [String: Any] { usage = Self.usage(from: u, output: 0) }
                }
            case "message_delta":
                if let d = json["delta"] as? [String: Any], let s = d["stop_reason"] as? String { stopReason = s }
                if let u = json["usage"] as? [String: Any] {
                    usage.output = u["output_tokens"] as? Int ?? usage.output
                    if let i = u["input_tokens"] as? Int { usage.input = i }
                    if let c = u["cache_read_input_tokens"] as? Int { usage.cacheRead = c }
                    if let c = u["cache_creation_input_tokens"] as? Int { usage.cacheWrite = c }
                }
            case "error":
                let e = json["error"] as? [String: Any]
                let kind = (e?["type"] as? String).map { "\($0): " } ?? ""
                blocks.append(["type": "_error", "text": "Claude's server said " + kind + ((e?["message"] as? String) ?? "stream error")])
            default: break
            }
        }

        // URLSession's `lines` skips blank lines, so an event cannot wait for the blank line that ends it.
        // The API sends one whole JSON object on each data line: handle it as soon as that line arrives.
        for try await line in bytes.lines {
            if line.hasPrefix("event:") { eventName = line.dropFirst(6).trimmingCharacters(in: .whitespaces); continue }
            guard line.hasPrefix("data:") else { continue }
            let payload = String(line.dropFirst(5)).trimmingCharacters(in: .whitespaces)
            if let d = payload.data(using: .utf8), let json = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] { handle(event: eventName, json: json) }
            eventName = ""
        }
        if let err = blocks.first(where: { ($0["type"] as? String) == "_error" }) { throw ClaudeError.network(err["text"] as? String ?? "stream error") }
        if !sawStart { throw ClaudeError.network("the connection was cut before Claude started answering (nothing came back). Try another Wi-Fi or a phone hotspot.") }
        if stopReason.isEmpty { throw ClaudeError.network("the connection was cut while Claude was answering.") }
        // Only complete, sendable blocks go back to the API.
        var content = blocks.filter { b in
            switch b["type"] as? String ?? "" {
            case "thinking": return !((b["signature"] as? String ?? "").isEmpty)
            case "text": return !((b["text"] as? String ?? "").isEmpty)
            case "tool_use", "redacted_thinking", "fallback": return true
            default: return false
            }
        }
        // After a server-side fallback, the blocks before the fallback marker belong to the first model
        // and must not be echoed (except text); the marker itself must stay.
        if let last = content.lastIndex(where: { ($0["type"] as? String) == "fallback" }) {
            content = content.enumerated().filter { i, b in
                i >= last || ["text", "fallback"].contains(b["type"] as? String ?? "")
            }.map { $0.element }
        }
        emit(.usage(usage, model: servedModel))
        if stopReason == "refusal" { throw ClaudeError.refused("") }
        emit(.finished(stopReason: stopReason, content: content))
    }
}


extension ClaudeAPI {
    /// Called with the usage of every non-streaming request (Find bugs, file picking), so it is counted too.
    static var onUsage: ((Usage, String) -> Void)?

    static func usage(from u: [String: Any], output: Int) -> Usage {
        Usage(input: u["input_tokens"] as? Int ?? 0, output: output,
              cacheRead: u["cache_read_input_tokens"] as? Int ?? 0, cacheWrite: u["cache_creation_input_tokens"] as? Int ?? 0)
    }
}
