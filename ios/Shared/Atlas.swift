import Foundation

enum AtlasError: LocalizedError {
    case noAddress, notRecognised, server(Int)

    var errorDescription: String? {
        switch self {
        case .noAddress: "Open Atlas en vul je adres in."
        case .notRecognised: "Atlas herkent dit toestel niet. Zet Tailscale aan en controleer je account."
        case .server(let code): "Atlas gaf een fout (\(code))."
        }
    }
}

/// Praat met je eigen Atlas. De app bewaart geen wachtwoord of token van de server:
/// Tailscale bewijst wie je bent en Atlas geeft daarna een sessie van twaalf uur.
enum Atlas {
    static let store: UserDefaults = {
        let group = Bundle.main.object(forInfoDictionaryKey: "AppGroup") as? String
        return group.flatMap(UserDefaults.init(suiteName:)) ?? .standard
    }()

    static var address: URL? {
        get { store.string(forKey: "address").flatMap(URL.init(string:)) }
        set {
            store.set(newValue?.absoluteString, forKey: "address")
            store.removeObject(forKey: "session")
            store.removeObject(forKey: "feed")
        }
    }

    /// Alleen https, zonder pad of inloggegevens.
    static func clean(_ text: String) -> URL? {
        var value = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if !value.contains("://") { value = "https://" + value }
        guard let parts = URLComponents(string: value), parts.scheme == "https",
              let host = parts.host, host.contains("."), parts.user == nil, parts.password == nil else { return nil }
        var result = URLComponents()
        result.scheme = "https"
        result.host = host
        result.port = parts.port
        return result.url
    }

    static var cached: Feed? { store.data(forKey: "feed").flatMap { try? Feed.decode($0) } }

    static func feed() async throws -> Feed {
        let data = try await call("v1/widget")
        let feed = try Feed.decode(data)
        store.set(data, forKey: "feed")
        return feed
    }

    /// Twee keer afvinken is geen probleem: Atlas telt dezelfde keuze één keer.
    static func complete(_ id: String) async throws {
        _ = try await call("v1/checkin", body: ["routine": id, "action": "done"])
        _ = try? await feed()
    }

    private static func call(_ path: String, body: [String: String]? = nil) async throws -> Data {
        guard let address else { throw AtlasError.noAddress }
        for attempt in 0..<2 {
            let session: String
            if attempt == 0, let known = store.string(forKey: "session") { session = known } else { session = try await signIn(address) }
            var request = URLRequest(url: address.appending(path: path), timeoutInterval: 12)
            request.setValue("Bearer " + session, forHTTPHeaderField: "Authorization")
            if let body {
                request.httpMethod = "POST"
                request.setValue("application/json", forHTTPHeaderField: "Content-Type")
                request.httpBody = try JSONEncoder().encode(body)
            }
            let (data, response) = try await URLSession.shared.data(for: request)
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            if code == 200 { return data }
            if code != 401 { throw AtlasError.server(code) }
            store.removeObject(forKey: "session")
        }
        throw AtlasError.notRecognised
    }

    private static func signIn(_ address: URL) async throws -> String {
        var request = URLRequest(url: address.appending(path: "ui/tailscale"), timeoutInterval: 12)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = Data("{}".utf8)
        let (data, response) = try await URLSession.shared.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              let id = try? JSONDecoder().decode([String: String].self, from: data)["id"] else { throw AtlasError.notRecognised }
        store.set(id, forKey: "session")
        return id
    }
}
