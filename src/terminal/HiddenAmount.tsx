// Render a fixed mask so hidden values cannot be selected or copied.
export default function HiddenAmount({ wide = false }: { wide?: boolean }) {
  return (
    <span
      role="img"
      aria-label="Value hidden"
      className={`inline-block h-[0.72em] max-w-full select-none rounded-sm bg-current align-middle opacity-55 blur-[5px] ${wide ? "w-[5.8em]" : "w-[3.4em]"}`}
    />
  );
}
