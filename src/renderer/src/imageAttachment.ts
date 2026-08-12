import type { ImageContent } from "./env";

/** A user-selected image held locally until it's sent. `base64` is the raw
 *  wire data (no `data:` prefix); `dataUrl` drives the thumbnail preview. */
export interface ImageAttachment {
	id: string;
	name: string;
	mimeType: string;
	base64: string;
	dataUrl: string;
}

/** Reject images above 10 MB — they'd be slow to base64 and huge on the wire. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Split a `data:<mime>[;...];base64,<payload>` URL into its mime type and the
 *  raw base64 payload (everything after the first comma). Tolerates extra
 *  parameters (e.g. `;charset=utf-8`) and degrades gracefully on odd input. */
export function parseDataUrl(dataUrl: string): {
	mimeType: string;
	base64: string;
} {
	const comma = dataUrl.indexOf(",");
	const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : "";
	const match = dataUrl.match(/^data:([^;,]+)/);
	const mimeType = match ? match[1] : "image/png";
	return { mimeType, base64 };
}

/** Build the pi wire shape from a local attachment. */
export function toImageContent(a: ImageAttachment): ImageContent {
	return { type: "image", data: a.base64, mimeType: a.mimeType };
}

/** True when a File is an image within the size cap (cheap pre-check). */
export function isAcceptableImage(file: File): boolean {
	return file.type.startsWith("image/") && file.size <= MAX_IMAGE_BYTES;
}

/** Read an image File into an attachment (base64 + preview URL), or null if
 *  it isn't an acceptable image or fails to read. Async — uses FileReader. */
export function fileToAttachment(
	file: File,
): Promise<ImageAttachment | null> {
	return new Promise((resolve) => {
		if (!isAcceptableImage(file)) {
			resolve(null);
			return;
		}
		const reader = new FileReader();
		reader.onload = () => {
			const dataUrl = reader.result;
			if (typeof dataUrl !== "string") {
				resolve(null);
				return;
			}
			const { mimeType, base64 } = parseDataUrl(dataUrl);
			resolve({
				id: `${file.name}-${file.size}-${Date.now()}-${Math.random()
					.toString(36)
					.slice(2, 7)}`,
				name: file.name || "image",
				mimeType,
				base64,
				dataUrl,
			});
		};
		reader.onerror = () => resolve(null);
		reader.readAsDataURL(file);
	});
}
