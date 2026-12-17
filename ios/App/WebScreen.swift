import SwiftUI
import WebKit

/// De web-app zelf, schermvullend. Zo hoeft een scherm maar op één plek gebouwd te worden.
struct WebScreen: View {
    let address: URL
    @Binding var page: String?
    var forget: () -> Void
    @State private var failed = false
    @State private var attempt = 0
    @State private var dark = true

    var body: some View {
        ZStack {
            (dark ? Color(red: 0.043, green: 0.047, blue: 0.059) : Color(red: 0.949, green: 0.957, blue: 0.969)).ignoresSafeArea()
            if failed {
                ContentUnavailableView {
                    Label("Atlas is niet bereikbaar", systemImage: "wifi.exclamationmark")
                } description: {
                    Text("Controleer of Tailscale aanstaat en of je server draait.")
                } actions: {
                    Button("Opnieuw proberen") { failed = false; attempt += 1 }.buttonStyle(.borderedProminent)
                    Button("Ander adres", action: forget)
                }
            } else {
                AtlasWeb(address: address, page: $page, failed: $failed, dark: $dark).id(attempt).ignoresSafeArea()
            }
        }
        // De klok en batterij bovenin volgen het thema dat je in Atlas kiest.
        .preferredColorScheme(dark ? .dark : .light)
    }
}

private struct AtlasWeb: UIViewRepresentable {
    let address: URL
    @Binding var page: String?
    @Binding var failed: Bool
    @Binding var dark: Bool

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let setup = WKWebViewConfiguration()
        setup.userContentController.add(context.coordinator, name: "haptic")
        let view = WKWebView(frame: .zero, configuration: setup)
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.allowsLinkPreview = false
        context.coordinator.watch(view)
        context.coordinator.follow(view)
        view.load(URLRequest(url: target(page)))
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        context.coordinator.parent = self
        guard let page else { return }
        view.load(URLRequest(url: target(page)))
        Task { @MainActor in self.page = nil }
    }

    private func target(_ page: String?) -> URL {
        var parts = URLComponents(url: address, resolvingAgainstBaseURL: false)
        parts?.path = "/"
        parts?.fragment = page
        return parts?.url ?? address
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        var parent: AtlasWeb
        private var theme: NSKeyValueObservation?
        private var size: NSObjectProtocol?

        init(_ parent: AtlasWeb) { self.parent = parent }

        func watch(_ view: WKWebView) {
            theme = view.observe(\.themeColor, options: [.new]) { [weak self] view, _ in
                var white: CGFloat = 0
                guard let color = view.themeColor, color.getWhite(&white, alpha: nil) else { return }
                DispatchQueue.main.async { self?.parent.dark = white < 0.5 }
            }
        }

        /// Grotere tekst in Instellingen maakt ook Atlas groter, net als in een gewone app.
        func follow(_ view: WKWebView) {
            let apply = { [weak view] in
                let steps: [UIContentSizeCategory: CGFloat] = [
                    .extraSmall: 0.88, .small: 0.92, .medium: 0.96, .large: 1, .extraLarge: 1.08, .extraExtraLarge: 1.16, .extraExtraExtraLarge: 1.24,
                    .accessibilityMedium: 1.36, .accessibilityLarge: 1.5, .accessibilityExtraLarge: 1.64,
                    .accessibilityExtraExtraLarge: 1.8, .accessibilityExtraExtraExtraLarge: 2,
                ]
                view?.pageZoom = steps[UIApplication.shared.preferredContentSizeCategory] ?? 1
            }
            apply()
            size = NotificationCenter.default.addObserver(forName: UIContentSizeCategory.didChangeNotification, object: nil, queue: .main) { _ in apply() }
        }

        deinit { if let size { NotificationCenter.default.removeObserver(size) } }

        /// Een voelbare tik bij een vinkje en een stevigere bij een nieuw level.
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.frameInfo.isMainFrame, let kind = message.body as? String else { return }
            if kind == "level" { UINotificationFeedbackGenerator().notificationOccurred(.success) }
            else if kind == "tick" { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
        }

        /// Andere sites openen in Safari. Binnen de app blijft alleen je eigen Atlas.
        func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url else { return decisionHandler(.cancel) }
            if url.scheme == "about" || (url.scheme == parent.address.scheme && url.host() == parent.address.host() && url.port == parent.address.port) {
                return decisionHandler(.allow)
            }
            if action.navigationType == .linkActivated, ["https", "http"].contains(url.scheme ?? "") { UIApplication.shared.open(url) }
            decisionHandler(.cancel)
        }

        func webView(_ view: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url, ["https", "http"].contains(url.scheme ?? "") { UIApplication.shared.open(url) }
            return nil
        }

        func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { parent.failed = true }
        }

        /// iOS ruimt het webproces soms op. Laad dan opnieuw in plaats van een leeg scherm te tonen.
        func webViewWebContentProcessDidTerminate(_ view: WKWebView) { view.reload() }
    }
}
