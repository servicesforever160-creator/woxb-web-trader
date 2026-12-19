import { InputGroupInput } from "@/src/components/ui/input-group";
type SearchBoxProps = {
  value: string;
  onChange: (value: string) => void;
};

export default function SearchBox({ value, onChange }: SearchBoxProps) {
  return (
    <InputGroupInput
      className="search-box"
      placeholder="Search"
      type="search"
      aria-label="Search symbols"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
