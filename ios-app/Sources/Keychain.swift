import Foundation
import Security
import CryptoKit

/// Secrets live only here, in the iPad's Keychain: the Claude API key, the GitHub token and the
/// app lock code. None of them is ever written to a file or the repo.
enum Keychain {
    private static let service = "io.github.cgrodsky.win12manager"
    static let apiKeyAccount = "claude-api-key"
    static let githubTokenAccount = "github-token"
    static let passcodeAccount = "passcode-hash"

    private static func baseQuery(_ account: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: service,
         kSecAttrAccount as String: account]
    }

    static func get(_ account: String = apiKeyAccount) -> String? {
        var query = baseQuery(account)
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess, let data = item as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func set(_ value: String, account: String = apiKeyAccount) {
        SecItemDelete(baseQuery(account) as CFDictionary)
        let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, let data = trimmed.data(using: .utf8) else { return }
        var add = baseQuery(account)
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(add as CFDictionary, nil)
    }

    /// SHA-256 hex of a lock code, so the code itself is never stored.
    static func hash(_ code: String) -> String {
        SHA256.hash(data: Data(code.trimmingCharacters(in: .whitespaces).utf8)).map { String(format: "%02x", $0) }.joined()
    }
}
