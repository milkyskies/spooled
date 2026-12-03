import AppKit
import Foundation
import Vision

// Prints every line of text Vision reads in an image as JSON, with boxes in image pixels and a top-left origin to match cua-driver's screenshot space.

struct Line: Encodable {
	let text: String
	let x: Int
	let y: Int
	let width: Int
	let height: Int
}

func fail(_ message: String) -> Never {
	FileHandle.standardError.write(Data((message + "\n").utf8))
	exit(1)
}

guard CommandLine.arguments.count == 2 else { fail("usage: ocr <image>") }

let url = URL(fileURLWithPath: CommandLine.arguments[1])

guard let image = NSImage(contentsOf: url),
	let cgImage = image.cgImage(forProposedRect: nil, context: nil, hints: nil)
else { fail("cannot read image \(url.path)") }

let width = Double(cgImage.width)
let height = Double(cgImage.height)
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.usesLanguageCorrection = false

do {
	try VNImageRequestHandler(cgImage: cgImage).perform([request])
} catch {
	fail("text recognition failed: \(error)")
}

let lines: [Line] = (request.results ?? []).compactMap { observation in
	guard let candidate = observation.topCandidates(1).first else { return nil }

	let box = observation.boundingBox

	return Line(
		text: candidate.string,
		x: Int((box.minX * width).rounded()),
		y: Int(((1 - box.maxY) * height).rounded()),
		width: Int((box.width * width).rounded()),
		height: Int((box.height * height).rounded())
	)
}

let encoder = JSONEncoder()
encoder.outputFormatting = [.sortedKeys]
FileHandle.standardOutput.write(try encoder.encode(lines))
