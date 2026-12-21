import { useState, type FormEvent } from "react";
import { Button } from "@/src/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogFooter } from "@/src/components/ui/dialog";
import { ImageUpload } from "@/src/components/ui/image-upload";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { OptionSelect } from "@/src/components/ui/option-select";
import { Textarea } from "@/src/components/ui/textarea";
import { defaultDrawingColor, isAnnotationTool } from "../constants/chartDrawings";
import type { ChartDrawing } from "../types/chartDrawings";
import { annotationLink, chartTextStyle, isInlineText, localImage, textSizes } from "../utils/annotations";
import LineToolIcon from "./LineToolIcon";

// Keep a small raster copy with the chart. The original file never leaves the browser.
async function chartImage(file: File) {
  const source = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 800 / Math.max(source.width, source.height));
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/webp", .84);
    if (!localImage(data)) throw new Error();
    return data;
  } finally {
    source.close();
  }
}

type Props = { dark: boolean; drawing: ChartDrawing; onSave: (drawing: ChartDrawing) => void; onClose: () => void };

export default function AnnotationDialog({ drawing, dark, onSave, onClose }: Props) {
  const { tool } = drawing;
  const [text, setText] = useState(drawing.text ?? "");
  const [url, setUrl] = useState(drawing.url ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [width, setWidth] = useState(drawing.imageWidth ?? 180);
  const ink = chartTextStyle(drawing, dark);
  const [color, setColor] = useState(isInlineText(tool) ? ink.textColor : drawing.style?.color ?? defaultDrawingColor(tool));
  const [size, setSize] = useState(isInlineText(tool) ? ink.textSize : drawing.style?.textSize ?? 14);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const link = tool === "Post" || tool === "Idea";
  const required = ["Text", "Note", "Callout", "Comment"].includes(tool);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const next = { ...drawing, text: text.trim() || undefined, style: isInlineText(tool) ? { ...drawing.style, textColor: color, textSize: size }
      : { ...drawing.style, color: color === defaultDrawingColor(tool) ? undefined : color, textSize: size } };
    if (required && !next.text) return setError("Enter some text.");
    if (link) {
      next.url = annotationLink(tool, url.trim());
      if (!next.url) return setError(tool === "Post" ? "Paste a link to a public X post." : "Paste a published TradingView idea link.");
    }
    if (tool === "Image") {
      if (!file && !drawing.image) return setError("Choose an image.");
      next.imageWidth = width;
      if (file) {
        setBusy(true);
        try { next.image = await chartImage(file); }
        catch {
          setBusy(false);
          return setError("Could not load this image. Try a smaller PNG, JPEG or WebP.");
        }
      }
    }
    onSave(next);
  }
  if (!isAnnotationTool(tool)) return null;
  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-[420px]" overlayClassName="backdrop-blur-none">
        <DialogTitle className="woxb-panel-title flex items-center gap-2 [&>svg]:size-6">
          <LineToolIcon tool={tool} />{tool}
        </DialogTitle>
        <form className="grid min-w-0 gap-4" onSubmit={save}>
          {tool === "Image" ? <>
            <ImageUpload variant="dropzone" label="Chart image" currentImagePath={drawing.image}
              disabled={busy} onChange={setFile} />
            <Label inline>Width
              <OptionSelect label="Image width" value={width} options={[90, 120, 180, 240, 320, 480]}
                format={n => n + "px"} onChange={setWidth} />
            </Label>
          </> : <>
            {link && <Label className="grid gap-2">{tool === "Post" ? "X post link" : "TradingView idea link"}
              <Input type="url" aria-label="Link" required value={url} maxLength={1024} onChange={e => setUrl(e.target.value)}
                placeholder={tool === "Post" ? "https://x.com/user/status/?" : "https://www.tradingview.com/chart/?"} />
            </Label>}
            <Label className="grid gap-2">{required ? "Text" : "Text (optional)"}
              <Textarea aria-label="Annotation text" value={text} required={required} maxLength={400} rows={3}
                className="max-h-40 normal-case tracking-normal" placeholder="Add text" onChange={e => setText(e.target.value)} />
            </Label>
          </>}
          {tool !== "Image" && <div className="flex items-center gap-5">
            <Label inline className="flex items-center gap-2">Color<Input embedded type="color" aria-label="Color" className="h-7 w-9 cursor-pointer"
              value={color} onChange={e => setColor(e.target.value)} /></Label>
            <Label inline>Size<OptionSelect label="Text size" value={size} options={textSizes}
              format={n => n + "px"} onChange={setSize} /></Label>
          </div>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Saving?" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
