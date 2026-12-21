import { useEffect, useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import Image from "next/image";

import { Button } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";

export function ImageUpload({ label, currentImagePath, disabled, onChange, variant = "compact" }: {
    label: string;
    currentImagePath?: string | null;
    disabled: boolean;
    onChange: (file: File | null) => void;
    variant?: "compact" | "dropzone";
}) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [preview, setPreview] = useState<{ src: string; name: string } | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [error, setError] = useState("");
    const currentImage = currentImagePath;
    const imageSrc = preview?.src ?? currentImage;
    const dropzone = variant === "dropzone";

    useEffect(() => {
        if (preview) return () => URL.revokeObjectURL(preview.src);
    }, [preview]);

    function selectImage(files: FileList | null) {
        if (disabled || !files?.length) return;

        const file = files[0];

        if (files.length !== 1 || !["image/png", "image/jpeg", "image/webp"].includes(file.type) || !file.size) {
            setError("Choose one PNG, JPEG or WebP image.");
            return;
        }

        setError("");
        setPreview({ src: URL.createObjectURL(file), name: file.name });
        onChange(file);
    }

    function clearSelection() {
        setError("");
        setPreview(null);
        onChange(null);
    }

    const imagePreview = imageSrc ? (
        <figure className={cn("overflow-hidden", dropzone ? "rounded-xl" : "rounded-lg border border-border/60 bg-background-muted/40")}>
            <div className={cn("relative h-40", dropzone && "bg-linear-to-br from-primary/10 to-background-muted/60")}>
                <Image
                    src={imageSrc}
                    alt={`${preview ? "Selected" : "Current"} ${label.toLowerCase()}`}
                    fill
                    unoptimized
                    className={cn("object-contain", dropzone && "p-2.5")}
                />
            </div>
            <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 px-3 py-2">
                <span className={cn("min-w-0 text-xs text-muted-foreground", dropzone ? "flex-1 truncate" : "wrap-anywhere")} title={preview?.name}>
                    {preview?.name ?? "Current image"}
                </span>
                {dropzone && (
                    <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => inputRef.current?.click()}>
                        Replace image
                    </Button>
                )}
                {preview && (
                    <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={clearSelection}>
                        Clear selection
                    </Button>
                )}
            </figcaption>
        </figure>
    ) : null;

    return (
        <div className="min-w-0 space-y-2">
            <p className="text-sm font-medium">{label}</p>

            {!dropzone && imagePreview}

            <div
                className={cn(
                    "border transition-colors",
                    dropzone
                        ? imageSrc
                            ? "rounded-xl border-border/70 bg-card"
                            : "rounded-xl border-dashed border-primary/40 bg-primary/5 hover:border-primary/70 hover:bg-primary/8"
                        : "flex flex-wrap items-center justify-between gap-3 rounded-lg border-dashed border-border bg-background-muted/30 p-3",
                    isDragging && !disabled && "border-primary bg-primary/10",
                    dropzone && isDragging && !disabled && "ring-2 ring-primary/20",
                )}
                onDragOver={(event) => {
                    if (!event.dataTransfer.types.includes("Files")) return;

                    event.preventDefault();
                    event.dataTransfer.dropEffect = disabled ? "none" : "copy";
                    setIsDragging(!disabled);
                }}
                onDragLeave={(event) => {
                    const nextTarget = event.relatedTarget;

                    if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
                        setIsDragging(false);
                    }
                }}
                onDrop={(event) => {
                    event.preventDefault();
                    setIsDragging(false);
                    selectImage(event.dataTransfer.files);
                }}
            >
                {dropzone ? imagePreview ?? (
                    <button type="button" aria-label={`Choose image for ${label.toLowerCase()}`} disabled={disabled}
                        onClick={() => inputRef.current?.click()}
                        className="grid w-full cursor-pointer justify-items-center gap-2.5 rounded-xl px-4 py-4 text-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60">
                        <span className="grid size-10 place-items-center rounded-xl border border-primary/20 bg-card text-primary shadow-xs">
                            <ImagePlus className="size-5" aria-hidden="true" />
                        </span>
                        <span>
                            <span className="block text-sm font-semibold">Choose image</span>
                            <span className="mt-0.5 block text-xs text-muted-foreground">or drag and drop it here</span>
                        </span>
                    </button>
                ) : (
                    <>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <ImagePlus className="size-4 shrink-0 text-primary" aria-hidden="true" />
                            Drag and drop an image here
                        </div>
                        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => inputRef.current?.click()}>
                            {imageSrc ? "Replace image" : "Choose image"}
                        </Button>
                    </>
                )}
            </div>
            <input
                ref={inputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                disabled={disabled}
                onChange={(event) => {
                    selectImage(event.currentTarget.files);
                    event.currentTarget.value = "";
                }}
            />
            {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        </div>
    );
}
