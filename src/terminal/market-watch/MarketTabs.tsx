import { Select } from "@base-ui/react/select";
import { ChevronDown } from "lucide-react";
import { marketCategories, type MarketCategory } from "./marketCategories";

type MarketTabsProps = {
  value: MarketCategory;
  onChange: (value: MarketCategory) => void;
};

export default function MarketTabs({ value, onChange }: MarketTabsProps) {
  return (
    <Select.Root<MarketCategory> value={value} onValueChange={next => { if (next) onChange(next); }}>
      <Select.Trigger className="category-picker" aria-label="Market categories">
        <Select.Value />
        <ChevronDown size={16} aria-hidden />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner className="market-category-positioner" alignItemWithTrigger={false}
          side="bottom" align="start" sideOffset={4} collisionPadding={8}>
          <Select.Popup className="market-category-popup">
            <Select.List className="market-category-list">
              {marketCategories.map(name => (
                <Select.Item key={name} value={name} className="market-category-item">
                  <Select.ItemText>{name}</Select.ItemText>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
