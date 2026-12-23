import UIKit

/// A special agent: a Claude Managed Agent the owner set up in the Claude Console (an agent id plus an
/// environment id). It runs on Anthropic's servers with its own sandbox and tools. The app hands it a task,
/// streams what it does, waits for it to finish and brings back every file it wrote.
struct ManagedAgentAPI {
    let apiKey: String
    static let base = "https://api.anthropic.com/v1"
    static let beta = "managed-agents-2026-04-01"

    struct OutputFile { let id: String; let name: String; let size: Int }

    private func request(_ path: String, method: String = "GET", body: [String: Any]? = nil, beta: Bool = true) throws -> URLRequest {
        guard let url = URL(string: Self.base + path) else { throw ClaudeError.badOutput }
        var r = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 120)
        r.httpMethod = method
        r.setValue(apiKey, forHTTPHeaderField: "x-api-key")
        r.setValue("2026-10-21", forHTTPHeaderField: "anthropic-version")
        if beta { r.setValue(Self.beta, forHTTPHeaderField: "anthropic-beta") }
        if let body = body {
            r.setValue("application/json", forHTTPHeaderField: "Content-Type")
            r.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        return r
    }

    private func data(for r: URLRequest) async throws -> Data {
        let (data, resp): (Data, URLResponse)
        do { (data, resp) = try await ClaudeAPI.session.data(for: r) }
        catch { throw ClaudeError.network(error.localizedDescription) }
        let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
        guard status == 200 else {
            let parsed = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
            let err = parsed?["error"] as? [String: Any]
            throw ClaudeError.http(status, (err?["message"] as? String) ?? String(decoding: data.prefix(300), as: UTF8.self))
        }
        return data
    }

    private func json(_ r: URLRequest) async throws -> [String: Any] {
        let d = try await data(for: r)
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] ?? [:]
    }

    func createSession(agentID: String, environmentID: String, title: String) async throws -> String {
        let body: [String: Any] = ["agent": ["type": "agent", "id": agentID], "environment_id": environmentID, "title": String(title.prefix(80))]
        let j = try await json(try request("/sessions", method: "POST", body: body))
        guard let id = j["id"] as? String, !id.isEmpty else { throw ClaudeError.badOutput }
        return id
    }

    func send(sessionID: String, text: String) async throws {
        let body: [String: Any] = ["events": [["type": "user.message", "content": [["type": "text", "text": text]]]]]
        _ = try await data(for: try request("/sessions/\(sessionID)/events", method: "POST", body: body))
    }

    /// Opens the event stream. Returns the byte stream so the caller can send the message after the stream is open
    /// (otherwise early events can be missed) and then read until the session goes idle.
    func openStream(sessionID: String) async throws -> URLSession.AsyncBytes {
        var r = try request("/sessions/\(sessionID)/events/stream")
        r.timeoutInterval = 900
        r.setValue("text/event-stream", forHTTPHeaderField: "Accept")
        let (bytes, resp): (URLSession.AsyncBytes, URLResponse)
        do { (bytes, resp) = try await ClaudeAPI.session.bytes(for: r) }
        catch { throw ClaudeError.network(error.localizedDescription) }
        let http = resp as? HTTPURLResponse
        let status = http?.statusCode ?? 0
        guard status == 200 else {
            var d = Data()
            for try await b in bytes { d.append(b); if d.count > 20_000 { break } }
            let parsed = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
            let err = parsed?["error"] as? [String: Any]
            throw ClaudeError.http(status, (err?["message"] as? String) ?? String(decoding: d.prefix(300), as: UTF8.self))
        }
        return bytes
    }

    /// Reads server-sent events until the session stops (idle, terminated or an error), calling `onEvent` for each.
    func read(_ bytes: URLSession.AsyncBytes, onEvent: ([String: Any]) async -> Bool) async throws {
        // `lines` skips blank lines; each data line holds one whole JSON event, so handle it right away.
        for try await line in bytes.lines {
            guard line.hasPrefix("data:") else { continue }
            let payload = String(line.dropFirst(5)).trimmingCharacters(in: .whitespaces)
            guard let d = payload.data(using: .utf8), let j = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else { continue }
            if !(await onEvent(j)) { return }
        }
    }

    /// Sends any events (a tool confirmation, a custom tool's result) to the session.
    func send(sessionID: String, events: [[String: Any]]) async throws {
        _ = try await data(for: try request("/sessions/\(sessionID)/events", method: "POST", body: ["events": events]))
    }

    /// The owner's agents: id, name and description.
    func agents() async throws -> [(id: String, name: String, about: String)] {
        let j = try await json(try request("/agents?limit=100"))
        let list = j["data"] as? [[String: Any]] ?? []
        return list.compactMap { a -> (id: String, name: String, about: String)? in
            guard let id = a["id"] as? String, (a["archived_at"] as? String) == nil else { return nil }
            return (id, (a["name"] as? String) ?? id, (a["description"] as? String) ?? "")
        }
    }

    func outputs(sessionID: String) async throws -> [OutputFile] {
        let j = try await json(try request("/files?scope_id=\(sessionID)&limit=100"))
        let list = j["data"] as? [[String: Any]] ?? []
        return list.compactMap { f -> OutputFile? in
            guard (f["downloadable"] as? Bool) ?? true, let id = f["id"] as? String else { return nil }
            return OutputFile(id: id, name: (f["filename"] as? String) ?? id, size: (f["size_bytes"] as? Int) ?? 0)
        }
    }

    func download(fileID: String) async throws -> Data {
        try await data(for: try request("/files/\(fileID)/content", beta: false))
    }
}

/// What one agent run has produced so far (a class so the stream reader can fill it in from another task).
final class AgentRun: @unchecked Sendable {
    var answer = ""
    var problem: String?
    var toolSteps = 0
    var stopped = false
    var timedOut = false
    var answeredTool = false     // a custom tool call was answered, so the pause that follows is expected
}

extension AppState {
    static let agentTool = ClaudeTool(
        name: "run_agent",
        description: "Hand a task to the owner's special agent: a Claude Managed Agent they set up in the Claude Console, with its own sandbox and tools (for example making pictures and sounds). Write the whole task in plain words, including sizes, styles and file names wanted. The app streams what the agent does, waits for it to finish (this can take a few minutes) and brings back its answer plus every file it wrote: pictures are shown to you and everything is saved in the Files tab under uploads. Use it when the user asks for something the agent does, not for code changes.",
        input: ["type": "object", "properties": [
            "task": ["type": "string", "description": "The complete task for the agent"],
            "agent": ["type": "string", "description": "Optional: the name or id of the agent to use, for example 3D. Leave out for the default one from Settings. A wrong name returns the list of names."],
        ], "required": ["task"]])

    func runAgentTool(input: [String: Any], replyID: UUID) async -> Any {
        let task = (input["task"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !task.isEmpty else { return "Error: task is empty." }
        var agentID = settings.agentID.trimmingCharacters(in: .whitespacesAndNewlines)
        let envID = settings.agentEnvironmentID.trimmingCharacters(in: .whitespacesAndNewlines)
        let api = ManagedAgentAPI(apiKey: settings.apiKey)
        // A name (or an id) picks one of the owner's agents; nothing picks the default from Settings.
        let wanted = (input["agent"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if !wanted.isEmpty, !wanted.hasPrefix("agent_") {
            do {
                let all = try await api.agents()
                let low = wanted.lowercased()
                if let hit = all.first(where: { $0.name.lowercased() == low }) ?? all.first(where: { $0.name.lowercased().contains(low) }) {
                    agentID = hit.id
                } else {
                    return "Error: no agent is called \(wanted). The agents are: " + (all.isEmpty ? "(none)" : all.map { "\($0.name) – \($0.about.prefix(80))" }.joined(separator: "; "))
                }
            } catch { return "Error looking up the agents: \(error.localizedDescription)" }
        } else if wanted.hasPrefix("agent_") { agentID = wanted }
        guard !agentID.isEmpty, !envID.isEmpty else {
            return "Error: no special agent is set up. The owner adds the agent id and the environment id under Settings › Special agent."
        }
        func note(_ icon: String, _ title: String) {
            var s = ChatStep(icon: icon, title: String(title.prefix(140))); s.done = true
            update(replyID) { $0.steps.append(s) }
        }
        do {
            let sessionID = try await api.createSession(agentID: agentID, environmentID: envID, title: task)
            let bytes = try await api.openStream(sessionID: sessionID)
            try await api.send(sessionID: sessionID, text: task)
            let col = AgentRun()
            // Never wait forever: the agent gets 15 minutes.
            let reader = Task { [bytes, col] in
                try await api.read(bytes) { ev in
                    let type = ev["type"] as? String ?? ""
                    switch type {
                    case "agent.message":
                        for b in ev["content"] as? [[String: Any]] ?? [] where (b["type"] as? String) == "text" {
                            if let t = b["text"] as? String { col.answer += (col.answer.isEmpty ? "" : "\n") + t }
                        }
                    case "agent.custom_tool_use":
                        // A custom tool has no program behind it here. Answer it so the agent carries on and does the work itself.
                        let name = ev["name"] as? String ?? "tool"
                        if let id = ev["id"] as? String, (ev["evaluated_permission"] as? String) != "deny" {
                            var events: [[String: Any]] = []
                            if (ev["evaluated_permission"] as? String) == "ask" { events.append(["type": "user.tool_confirmation", "tool_use_id": id, "result": "allow"]) }
                            events.append(["type": "user.custom_tool_result", "custom_tool_use_id": id, "content": [["type": "text", "text": "The tool \(name) has nothing behind it in this app. Do this step yourself with code in the sandbox (bash, write) and save the finished files in /mnt/session/outputs/."]]])
                            do {
                                try await api.send(sessionID: sessionID, events: events)
                                col.answeredTool = true
                            } catch {
                                col.problem = "the app could not answer the agent's tool call: \(error.localizedDescription)"
                                return false
                            }
                        }
                        let customTitle = "Special agent asked for \(name); told it to do that itself"
                        Task { @MainActor in note("sparkles", customTitle) }
                    case "agent.tool_use", "agent.mcp_tool_use":
                        col.toolSteps += 1
                        if col.toolSteps <= 30 {
                            let name = ev["name"] as? String ?? "tool"
                            let input = ev["input"] as? [String: Any]
                            let detail = (input?["command"] as? String) ?? (input?["path"] as? String) ?? (input?["prompt"] as? String) ?? ""
                            let title = "Special agent: \(name)" + (detail.isEmpty ? "" : " \(detail.prefix(80))")
                            Task { @MainActor in note("sparkles", title) }
                        }
                    case "session.error":
                        col.problem = ((ev["error"] as? [String: Any])?["message"] as? String) ?? (ev["message"] as? String) ?? "the agent hit an error"
                    case "session.status_idle":
                        let stop = (ev["stop_reason"] as? [String: Any])?["type"] as? String ?? ""
                        if stop == "requires_action", col.answeredTool { col.answeredTool = false; return true }
                        if stop == "requires_action" { col.problem = "the agent stopped to ask for a confirmation the app cannot give" }
                        else if stop == "budget_reached" { col.problem = "the agent's session budget was used up" }
                        col.stopped = true; return false
                    case "session.status_terminated":
                        col.stopped = true; return false
                    default: break
                    }
                    return true
                }
            }
            let timeout = Task { [col] in
                try await Task.sleep(nanoseconds: 15 * 60 * 1_000_000_000)
                col.timedOut = true
                reader.cancel()
            }
            do { try await withTaskCancellationHandler { try await reader.value } onCancel: { reader.cancel() } }
            catch { if col.timedOut { col.problem = col.problem ?? "the agent took more than 15 minutes, so the app stopped waiting" } else if !col.stopped { col.problem = col.problem ?? "the connection to the agent closed early: \(error.localizedDescription)" } }
            timeout.cancel()
            if Task.isCancelled {
                // Stop was tapped: halt the agent on the server too.
                Task.detached { _ = try? await api.send(sessionID: sessionID, events: [["type": "user.interrupt"]]) }
                return "Stopped before the special agent finished."
            }
            if !col.stopped, col.problem == nil { col.problem = "the connection to the agent closed before it finished" }
            let answer = col.answer
            let problem = col.problem

            // The files it wrote show up a moment after it goes idle.
            var files: [ManagedAgentAPI.OutputFile] = []
            for attempt in 0..<4 {
                files = (try? await api.outputs(sessionID: sessionID)) ?? []
                if !files.isEmpty || attempt == 3 { break }
                try? await Task.sleep(nanoseconds: 1_500_000_000)
            }
            var made: [Attachment] = []
            var blocks: [[String: Any]] = []
            for f in files.prefix(12) where f.size <= 30_000_000 {
                guard let d = try? await api.download(fileID: f.id), let a = UploadStore.save(data: d, name: (f.name as NSString).lastPathComponent) else { continue }
                made.append(a)
                if a.kind == .image, let img = UIImage(data: d), let jpg = AppState.jpeg(img, maxPixels: 1600, quality: 0.7) {
                    blocks.append(["type": "image", "source": ["type": "base64", "media_type": "image/jpeg", "data": jpg.base64EncodedString()]])
                }
            }
            if !made.isEmpty {
                update(replyID) { $0.attachments.append(contentsOf: made) }
                persistChat()
            }
            var text = answer.isEmpty ? "The agent finished without writing an answer." : "Agent's answer:\n" + answer
            if let p = problem { text += "\n\nProblem: \(p)" }
            if made.isEmpty { text += "\n\nIt wrote no files the app could fetch." }
            else { text += "\n\nFiles it made (saved in the Files tab under uploads, shown in the chat): " + made.map { "\($0.name) (\(Fmt.bytes($0.bytes)))" }.joined(separator: ", ") }
            blocks.insert(["type": "text", "text": text], at: 0)
            return blocks
        } catch let e as ClaudeError {
            return "Error talking to the special agent: \(e.localizedDescription)"
        } catch {
            return "Error talking to the special agent: \(error.localizedDescription)"
        }
    }
}
