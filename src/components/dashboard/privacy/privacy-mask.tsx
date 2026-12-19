import { cn } from "@/src/lib/utils";
import styles from "./privacy-mask.module.css";

export function PrivacyMask({
  label = "Hidden",
  placeholder = "Private",
  className,
}: {
  label?: string;
  placeholder?: string;
  className?: string;
}) {
  return (
    <>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className={cn(styles.mask, className)}>{placeholder}</span>
    </>
  );
}
