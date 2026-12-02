import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let size = 1024
let colorSpace = CGColorSpaceCreateDeviceRGB()
let bitmapInfo = CGImageAlphaInfo.noneSkipLast.rawValue

guard let context = CGContext(
    data: nil,
    width: size,
    height: size,
    bitsPerComponent: 8,
    bytesPerRow: 0,
    space: colorSpace,
    bitmapInfo: bitmapInfo
) else {
    fatalError("Could not create drawing context")
}

let backgroundColors = [
    CGColor(red: 0.36, green: 0.29, blue: 0.86, alpha: 1.0),
    CGColor(red: 0.55, green: 0.36, blue: 0.92, alpha: 1.0),
    CGColor(red: 0.72, green: 0.49, blue: 0.93, alpha: 1.0)
] as CFArray

if let gradient = CGGradient(
    colorsSpace: colorSpace,
    colors: backgroundColors,
    locations: [0.0, 0.55, 1.0]
) {
    context.drawLinearGradient(
        gradient,
        start: CGPoint(x: 0, y: CGFloat(size)),
        end: CGPoint(x: CGFloat(size), y: 0),
        options: []
    )
}

context.setStrokeColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
context.setLineWidth(92)
context.setLineCap(.round)
context.setLineJoin(.round)

let check = CGMutablePath()
check.move(to: CGPoint(x: 268, y: 500))
check.addLine(to: CGPoint(x: 438, y: 330))
check.addLine(to: CGPoint(x: 762, y: 676))
context.addPath(check)
context.strokePath()

context.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 0.92))
let dot = CGRect(x: 716, y: 748, width: 118, height: 118)
context.fillEllipse(in: dot)

guard let image = context.makeImage() else {
    fatalError("Could not render icon")
}

let outputPath = CommandLine.arguments.count > 1
    ? CommandLine.arguments[1]
    : "AppIcon.png"
let url = URL(fileURLWithPath: outputPath) as CFURL

guard let destination = CGImageDestinationCreateWithURL(
    url,
    UTType.png.identifier as CFString,
    1,
    nil
) else {
    fatalError("Could not create image destination")
}

CGImageDestinationAddImage(destination, image, nil)
if !CGImageDestinationFinalize(destination) {
    fatalError("Could not write icon PNG")
}

print("Wrote \(outputPath)")