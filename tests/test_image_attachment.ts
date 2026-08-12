/**
 * Runnable check for the pure image-attachment helpers (src/renderer/src/
 * imageAttachment.ts). Run with: npm run test:image-attachment
 * Fails (non-zero exit) if the data-URL parser mishandles mime/base64
 * splitting (including the ;charset/;base64 parameter cases) or if the
 * wire-shape builder produces the wrong ImageContent.
 */
import assert from "node:assert/strict";
import {
	parseDataUrl,
	toImageContent,
	isAcceptableImage,
	MAX_IMAGE_BYTES,
} from "../src/renderer/src/imageAttachment.ts";

function run(): void {
	// --- parseDataUrl: standard base64 form.
	let p = parseDataUrl("data:image/png;base64,QUJD");
	assert.equal(p.mimeType, "image/png", "mime parsed from standard form");
	assert.equal(p.base64, "QUJD", "base64 payload after the comma");

	// --- extra parameters before ;base64 are tolerated.
	p = parseDataUrl("data:image/jpeg;charset=utf-8;base64,AAAB");
	assert.equal(p.mimeType, "image/jpeg", "mime stops at the first ;");
	assert.equal(p.base64, "AAAB", "payload still after the first comma");

	// --- webp / odd mime, empty payload.
	p = parseDataUrl("data:image/webp;base64,");
	assert.equal(p.mimeType, "image/webp", "webp mime parsed");
	assert.equal(p.base64, "", "empty payload yields empty base64");

	// --- malformed: no mime -> fallback default, no comma -> empty payload.
	p = parseDataUrl("garbage");
	assert.equal(p.mimeType, "image/png", "unknown mime falls back to image/png");
	assert.equal(p.base64, "", "no comma -> empty base64");

	// --- toImageContent: wire shape.
	const ic = toImageContent({
		id: "x",
		name: "a.png",
		mimeType: "image/png",
		base64: "QUJD",
		dataUrl: "data:image/png;base64,QUJD",
	});
	assert.equal(ic.type, "image", "wire type is image");
	assert.equal(ic.data, "QUJD", "wire data is raw base64");
	assert.equal(ic.mimeType, "image/png", "wire mimeType carried through");

	// --- isAcceptableImage: type + size gate.
	assert.equal(
		isAcceptableImage({ type: "image/png", size: 1000 } as File),
		true,
		"small image accepted",
	);
	assert.equal(
		isAcceptableImage({ type: "text/plain", size: 1000 } as File),
		false,
		"non-image rejected",
	);
	assert.equal(
		isAcceptableImage({ type: "image/png", size: MAX_IMAGE_BYTES + 1 } as File),
		false,
		"oversize image rejected",
	);
	assert.equal(
		isAcceptableImage({ type: "image/png", size: MAX_IMAGE_BYTES } as File),
		true,
		"image at the cap accepted",
	);

	console.log("✓ image attachment helpers: parseDataUrl / toImageContent / gate");
}

run();
