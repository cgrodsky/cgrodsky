import Foundation
import Combine

/// Settings shown on the Settings tab. Everything but the API key is in UserDefaults;
/// the key is in the Keychain (see Keychain.swift).
final class AppSettings: ObservableObject {
    static let defaultOwner = "cgrodsky"
    static let defaultRepo = "cgrodsky"
    static let defaultBranch = "claude/windows-12-setup-experience-FsKgd"
    static let defaultFolder = ""           // Windows 12 lives at the root of the repo
    static let defaultModel = "claude-opus-5-6"
    static let memoryPath = "ios-app/MEMORY.md"   // Claude's notes, loaded with every chat
    /// The owner's special agent (a Managed Agent made in the Claude Console) and the environment it runs in.
    static let defaultAgentID = "agent_01Xm6KdhXwf7mN7599Hbmv1C"
    static let defaultAgentEnvironmentID = "env_01FsQL17mEkLPy5RjWnWV2Nz"

    @Published var owner: String { didSet { store("owner", owner) } }
    @Published var repo: String { didSet { store("repo", repo) } }
    @Published var branch: String { didSet { store("branch", branch) } }
    @Published var folder: String { didSet { store("folder", folder) } }
    @Published var model: String { didSet { store("model", model) } }
    @Published var effort: String { didSet { store("effort", effort) } }
    @Published var palette: String { didSet { store("palette", palette); M3.palette = M3Palette.named(palette) } }
    @Published var agentID: String { didSet { store("agentID", agentID) } }
    @Published var agentEnvironmentID: String { didSet { store("agentEnvironmentID", agentEnvironmentID) } }
    @Published var apiKey: String { didSet { Keychain.set(apiKey, account: Keychain.apiKeyAccount) } }
    @Published var githubToken: String { didSet { Keychain.set(githubToken, account: Keychain.githubTokenAccount) } }
    /// Hash of the lock code. The app starts with the owner's chosen code; change it in Settings.
    @Published var passcodeHash: String { didSet { Keychain.set(passcodeHash, account: Keychain.passcodeAccount) } }
    static let starterPasscodeHash = Keychain.hash("1030")

    init() {
        let d = UserDefaults.standard
        owner = d.string(forKey: "owner") ?? Self.defaultOwner
        repo = d.string(forKey: "repo") ?? Self.defaultRepo
        branch = d.string(forKey: "branch") ?? Self.defaultBranch
        folder = d.string(forKey: "folder") ?? Self.defaultFolder
        model = d.string(forKey: "model") ?? Self.defaultModel
        effort = UserDefaults.standard.string(forKey: "effort") ?? "medium"
        palette = d.string(forKey: "palette") ?? "purple"
        agentID = d.string(forKey: "agentID") ?? Self.defaultAgentID
        agentEnvironmentID = d.string(forKey: "agentEnvironmentID") ?? Self.defaultAgentEnvironmentID
        apiKey = Keychain.get(Keychain.apiKeyAccount) ?? ""
        githubToken = Keychain.get(Keychain.githubTokenAccount) ?? ""
        passcodeHash = Keychain.get(Keychain.passcodeAccount) ?? Self.starterPasscodeHash
    }

    var hasGitHubToken: Bool { !githubToken.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    func checkPasscode(_ code: String) -> Bool { Keychain.hash(code) == passcodeHash }
    func setPasscode(_ code: String) { passcodeHash = Keychain.hash(code) }

    private func store(_ key: String, _ value: String) {
        UserDefaults.standard.set(value, forKey: key)
    }

    var hasKey: Bool { !apiKey.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    /// Folder inside the repo that holds Windows 12, without leading or trailing slashes ("" = root).
    var cleanFolder: String {
        folder.trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
    }

    var github: GitHubAPI {
        GitHubAPI(owner: owner.trimmingCharacters(in: .whitespaces), repo: repo.trimmingCharacters(in: .whitespaces),
                  token: githubToken.trimmingCharacters(in: .whitespacesAndNewlines))
    }
}
