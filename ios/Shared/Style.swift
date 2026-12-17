import SwiftUI
import UIKit

/// Dezelfde kleuren als de web-app, voor licht en donker.
enum Tone {
    static let ground = pair(0xFFFFFF, 0x121419)
    static let text = pair(0x12151B, 0xF5F7FA)
    static let quiet = pair(0x5A6270, 0xA3A9B4)
    static let accent = pair(0x0A6AA1, 0x83D4FF)
    static let onAccent = pair(0xFFFFFF, 0x0B0C0F)
    static let good = pair(0x0B6B4A, 0x7FE6C0)

    static func skill(_ name: String) -> Color {
        switch name {
        case "Strength": pair(0xBE3030, 0xFF7A7A)
        case "Endurance": pair(0xAD4A12, 0xFF9F6B)
        case "Engineering": pair(0x2A5FC4, 0x6FA8FF)
        case "Knowledge": pair(0x6447CF, 0xA08CFF)
        case "Social": pair(0xB52C6C, 0xFF85B8)
        case "Exploration": pair(0x0A7068, 0x5FD3C6)
        case "Finance": pair(0x0B6E4B, 0x7FE6C0)
        case "Discipline": pair(0x835800, 0xF2C14E)
        case "Creativity": pair(0x9131BE, 0xD88BFF)
        default: accent
        }
    }

    static func symbol(_ name: String) -> String {
        switch name {
        case "Strength": "dumbbell.fill"
        case "Endurance": "figure.run"
        case "Engineering": "chevron.left.forwardslash.chevron.right"
        case "Knowledge": "book.fill"
        case "Social": "person.2.fill"
        case "Exploration": "safari.fill"
        case "Finance": "eurosign.circle.fill"
        case "Discipline": "bolt.fill"
        case "Creativity": "camera.fill"
        default: "heart.fill"
        }
    }

    private static func pair(_ light: UInt32, _ dark: UInt32) -> Color {
        Color(uiColor: UIColor { $0.userInterfaceStyle == .light ? color(light) : color(dark) })
    }

    private static func color(_ hex: UInt32) -> UIColor {
        UIColor(red: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
    }
}

extension Date {
    /// 08.30, net als in de app.
    var clock: String {
        let parts = Calendar.current.dateComponents([.hour, .minute], from: self)
        return String(format: "%02d.%02d", parts.hour ?? 0, parts.minute ?? 0)
    }
}

extension Int {
    /// 2.450
    var grouped: String { formatted(.number.locale(Locale(identifier: "nl_NL"))) }
}
