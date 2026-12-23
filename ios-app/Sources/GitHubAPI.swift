import Foundation

struct TreeEntry: Decodable, Hashable {
    let path: String
    let type: String
    let size: Int?
}

struct ChangedFile: Decodable {
    let filename: String
    let status: String
    let patch: String?
}

struct CommitDetail: Decodable {
    let sha: String
    let files: [ChangedFile]?
}

enum GitHubError: LocalizedError {
    case http(Int, String)
    case badData
    case notFound(String)

    var errorDescription: String? {
        switch self {
        case .http(_, let msg): return msg
        case .badData: return "GitHub sent something I couldn't read."
        case .notFound(let path): return "\(path) is not in this commit."
        }
    }
}

/// Public GitHub REST API (no key: 60 requests an hour) plus raw file downloads.
struct GitHubAPI {
    let owner: String
    let repo: String
    var token: String = ""

    static let session: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 60
        c.timeoutIntervalForResource = 300
        c.urlCache = URLCache.shared
        c.httpAdditionalHeaders = ["User-Agent": "Win12Manager/1.0"]
        return URLSession(configuration: c)
    }()

    private func apiRequest(_ path: String, query: [URLQueryItem] = []) throws -> URLRequest {
        guard var comps = URLComponents(string: "https://api.github.com" + path) else { throw GitHubError.badData }
        if !query.isEmpty { comps.queryItems = query }
        guard let url = comps.url else { throw GitHubError.badData }
        var r = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 60)
        r.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        r.setValue("2022-11-28", forHTTPHeaderField: "X-GitHub-Api-Version")
        if !token.isEmpty { r.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }
        return r
    }

    /// POST / PATCH with a JSON body; returns the JSON object GitHub answers with.
    private func sendJSON(_ method: String, _ path: String, _ body: [String: Any]) async throws -> [String: Any] {
        var r = try apiRequest(path)
        r.httpMethod = method
        if method != "GET" {
            r.setValue("application/json", forHTTPHeaderField: "Content-Type")
            r.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let data = try await fetch(r)
        guard let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw GitHubError.badData }
        return obj
    }

    /// Makes one commit on `branch` that writes `files` (path -> full new content), using the Git data API:
    /// blobs -> tree -> commit -> move the branch. Returns the new commit sha.
    func commit(branch: String, files: [String: String], message: String, expectedHead: String? = nil) async throws -> String {
        guard !token.isEmpty else { throw GitHubError.http(401, "No GitHub token. Add one in Settings to let Claude save changes.") }
        guard !files.isEmpty else { throw GitHubError.badData }
        let refPath = "/repos/\(owner)/\(repo)/git/ref/heads/\(branch)"
        let ref = try await sendJSON("GET", refPath, [:])
        guard let obj = ref["object"] as? [String: Any], let baseSha = obj["sha"] as? String else { throw GitHubError.badData }
        if let e = expectedHead, e != baseSha { throw GitHubError.http(409, "The branch has a newer version than the one shown. Tap Newest and try again.") }
        let base = try await sendJSON("GET", "/repos/\(owner)/\(repo)/git/commits/\(baseSha)", [:])
        guard let baseTree = (base["tree"] as? [String: Any])?["sha"] as? String else { throw GitHubError.badData }
        var entries: [[String: Any]] = []
        for (path, content) in files.sorted(by: { $0.key < $1.key }) {
            let blob = try await sendJSON("POST", "/repos/\(owner)/\(repo)/git/blobs", ["content": Data(content.utf8).base64EncodedString(), "encoding": "base64"])
            guard let sha = blob["sha"] as? String else { throw GitHubError.badData }
            entries.append(["path": path, "mode": "100644", "type": "blob", "sha": sha])
        }
        let tree = try await sendJSON("POST", "/repos/\(owner)/\(repo)/git/trees", ["base_tree": baseTree, "tree": entries])
        guard let treeSha = tree["sha"] as? String else { throw GitHubError.badData }
        let commit = try await sendJSON("POST", "/repos/\(owner)/\(repo)/git/commits", ["message": message, "tree": treeSha, "parents": [baseSha]])
        guard let newSha = commit["sha"] as? String else { throw GitHubError.badData }
        _ = try await sendJSON("PATCH", "/repos/\(owner)/\(repo)/git/refs/heads/\(branch)", ["sha": newSha, "force": false])
        return newSha
    }

    private func fetch(_ r: URLRequest) async throws -> Data {
        let (data, resp) = try await Self.session.data(for: r)
        guard let http = resp as? HTTPURLResponse else { throw GitHubError.badData }
        guard (200..<300).contains(http.statusCode) else {
            var msg = "GitHub answered with error \(http.statusCode)."
            let detail = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String
            if http.statusCode == 401 {
                msg = "GitHub rejected the token. Check the GitHub token in Settings."
            } else if http.statusCode == 403 || http.statusCode == 429 {
                msg = token.isEmpty ? "GitHub's limit of 60 requests an hour is used up. Try again in a few minutes, or add a GitHub token in Settings."
                    : "GitHub refused (\(detail ?? "403")). The token may be missing Contents: read and write for this repo."
            } else if http.statusCode == 409 {
                msg = "The branch moved while saving. Try again."
            } else if http.statusCode == 404 {
                msg = "Not found on GitHub. Check the owner, repo and branch in Settings."
            } else if http.statusCode == 422 {
                if let d = detail, d.lowercased().contains("fast forward") { msg = "The branch moved while saving. Try again." }
                else if r.httpMethod == "GET" || r.httpMethod == nil { msg = "GitHub could not list that branch. Check the branch name in Settings." }
                else { msg = "GitHub refused the change (\(detail ?? "422"))." }
            }
            throw GitHubError.http(http.statusCode, msg)
        }
        return data
    }

    private static let decoder: JSONDecoder = {
        let d = JSONDecoder()
        d.dateDecodingStrategy = .iso8601
        return d
    }()

    /// Commits of a branch, newest first.
    func commits(branch: String, page: Int, perPage: Int = 40) async throws -> [Commit] {
        struct Raw: Decodable {
            struct Inner: Decodable {
                struct Who: Decodable { let name: String?; let date: Date? }
                let message: String
                let author: Who?
            }
            let sha: String
            let commit: Inner
        }
        let data = try await fetch(apiRequest("/repos/\(owner)/\(repo)/commits", query: [
            URLQueryItem(name: "sha", value: branch),
            URLQueryItem(name: "per_page", value: String(perPage)),
            URLQueryItem(name: "page", value: String(page)),
        ]))
        let raws = try Self.decoder.decode([Raw].self, from: data)
        return raws.map {
            Commit(sha: $0.sha, message: $0.commit.message,
                   date: $0.commit.author?.date ?? Date(), author: $0.commit.author?.name ?? "")
        }
    }

    /// One commit with the list of files it changed (and their patches).
    func commitDetail(sha: String) async throws -> CommitDetail {
        let data = try await fetch(apiRequest("/repos/\(owner)/\(repo)/commits/\(sha)"))
        return try Self.decoder.decode(CommitDetail.self, from: data)
    }

    /// Every file in the repo at a commit.
    func tree(sha: String) async throws -> [TreeEntry] {
        struct Raw: Decodable { let tree: [TreeEntry] }
        let data = try await fetch(apiRequest("/repos/\(owner)/\(repo)/git/trees/\(sha)", query: [URLQueryItem(name: "recursive", value: "1")]))
        return try Self.decoder.decode(Raw.self, from: data).tree.filter { $0.type == "blob" }
    }

    /// Raw bytes of one file at a commit, with the HTTP status (404 when the file is not there).
    /// Commit contents never change, so cached copies are used even when stale.
    func raw(sha: String, path: String) async throws -> (Data, Int) {
        let encoded = path.split(separator: "/")
            .map { String($0).addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? String($0) }
            .joined(separator: "/")
        guard let url = URL(string: "https://raw.githubusercontent.com/\(owner)/\(repo)/\(sha)/\(encoded)") else {
            throw GitHubError.badData
        }
        let r = URLRequest(url: url, cachePolicy: .returnCacheDataElseLoad, timeoutInterval: 60)
        let (data, resp) = try await Self.session.data(for: r)
        return (data, (resp as? HTTPURLResponse)?.statusCode ?? 200)
    }

    func rawText(sha: String, path: String) async throws -> String {
        let (data, status) = try await raw(sha: sha, path: path)
        guard status == 200 else { throw GitHubError.notFound(path) }
        return String(decoding: data, as: UTF8.self)
    }
}
