import { OptionSelect } from "@/src/components/ui/option-select";
import { marketCategories, type MarketCategory } from "./marketCategories";

type MarketTabsProps = {
  value: MarketCategory;
  onChange: (value: MarketCategory) => void;
};

export default function MarketTabs({ value, onChange }: MarketTabsProps) {
  return (
    <OptionSelect label="Market categories" className="category-picker" options={marketCategories}
      value={value} onChange={onChange} />
  );
}
