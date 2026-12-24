import { Menu } from "@base-ui/react/menu";
import { Bell, Minus, Plus, PanelRightOpen } from "lucide-react";
import { useState, type Ref } from "react";
import { Button } from "@/src/components/ui/button";
import type { ChartTarget } from "./ChartContextMenu";

export default function PriceActions({ trigger, getTarget, onAlert, onLine, onOrder, left }: {
  trigger: Ref<HTMLButtonElement>;
  getTarget: () => ChartTarget | null;
  onAlert?: (price: number) => void;
  onLine: (target: ChartTarget) => void;
  onOrder?: () => void;
  left: boolean;
}) {
  const [target, setTarget] = useState<ChartTarget | null>(null);
  return <Menu.Root modal={false} onOpenChange={open => { if (open) setTarget(getTarget()); }}>
    <Menu.Trigger ref={trigger} render={<Button variant="unstyled" />} className="axis-plus" aria-label="Price actions" title="Price actions">
      <Plus size={15} />
    </Menu.Trigger>
    <Menu.Portal>
      <Menu.Positioner className="z-[76]" side={left ? "right" : "left"} sideOffset={5} collisionPadding={6}>
        <Menu.Popup className="scale-popup" aria-label="Price actions">
          <div className="px-3 py-1 text-xs text-muted-foreground">{target?.price ?? "Price unavailable"}</div>
          <Menu.Separator />
          {onAlert && <Menu.Item disabled={!target || target.point.price <= 0}
            onClick={() => target && onAlert(target.point.price)}><Bell />Add price alert</Menu.Item>}
          <Menu.Item disabled={!target} onClick={() => target && onLine(target)}><Minus />Draw horizontal line</Menu.Item>
          {onOrder && <Menu.Item onClick={onOrder}><PanelRightOpen />Open order panel</Menu.Item>}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  </Menu.Root>;
}
