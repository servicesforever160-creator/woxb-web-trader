/*! Twemoji v17.0.2 graphics by Twitter and contributors. https://github.com/jdecked/twemoji
 * CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ • Selected SVGs sized and bundled as JSON. */
// Keep the SVG collection out of the initial chart bundle. Only bundled artwork
// can become an image URL, even when restoring drawings from local storage.
export type MarkerArtwork = ReadonlyMap<string, string>;
let artwork: Promise<MarkerArtwork> | undefined;

export function loadMarkerArtwork(): Promise<MarkerArtwork> {
  return artwork ??= import("../assets/twemoji.json").then(({ default: symbols }) =>
    new Map(Object.entries(symbols).map(([text, svg]) =>
      [text, "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)] as const
    ))
  ).catch(() => {
    // Use the original Unicode characters offline and allow retry on next open.
    artwork = undefined;
    return new Map<string, string>();
  });
}
