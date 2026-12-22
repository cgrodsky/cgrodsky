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
        return r
    }

    private func fetch(_ r: URLRequest) async throws -> Data {
        let (data, resp) = try await Self.session.data(for: r)
        guard let http = resp as? HTTPURLResponse else { throw GitHubError.badData }
        guard (200..<300).contains(http.statusCode) else {
            var msg = "GitHub answered with error \(http.statusCode)."
            if http.statusCode == 403 || http.statusCode == 429 {
                msg = "GitHub's limit of 60 requests an hour is used up. Try again in a few minutes."
            } else if http.statusCode == 404 {
                msg = "Not found on GitHub. Check the owner, repo and branch in Settings."
            } else if http.statusCode == 422 {
                msg = "GitHub could not list that branch. Check the branch name in Settings."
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
