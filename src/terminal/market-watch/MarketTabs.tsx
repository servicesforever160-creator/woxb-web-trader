import { ChevronDown } from "lucide-react";

type MarketTabsProps = {
  categories: string[];
  value: string;
  onChange: (value: string) => void;
};

export default function MarketTabs({ categories, value, onChange }: MarketTabsProps) {
  return (
    <div className="category-picker">
      <select value={value} onChange={(event) => onChange(event.target.value)} aria-label="Market categories">
        <option value="favorite">Favorites</option>
        {categories.map((category) => (
          <option key={category} value={category}>
            {category.toLowerCase().replace(/(^|[_ -])\w/g, (letter) => letter.toUpperCase()).replaceAll("_", " ")}
          </option>
        ))}
      </select>
      <ChevronDown size={16} aria-hidden="true" />
    </div>
  );
}
