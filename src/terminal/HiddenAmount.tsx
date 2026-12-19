import { PrivacyMask } from "@/src/components/dashboard/privacy/privacy-mask";

export default function HiddenAmount({ wide = false }: { wide?: boolean }) {
  return <PrivacyMask label="Value hidden" placeholder={wide ? "0000.00 USD" : "000.00"} />;
}
