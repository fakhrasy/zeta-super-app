/**
 * Tabs — tab status ala Shopee (desain §4.2: satu-satunya halaman
 * bertab adalah Pesanan toko). Dibangun di atas Astryx TabList/Tab
 * (aksesibilitas tablist + scroll horizontal di layar sempit).
 */
import React from "react";
import { TabList } from "@astryxdesign/core/TabList";
import { Tab } from "@astryxdesign/core/TabList";

export interface TabItem {
  value: string;
  label: string;
  /** Jumlah di samping label — hanya dari data asli, jangan dummy. */
  count?: number;
}

export interface TabsProps {
  tabs: TabItem[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export const Tabs: React.FC<TabsProps> = ({
  tabs,
  value,
  onChange,
  className = "",
}) => (
  <div className={className}>
    <TabList value={value} onChange={onChange} hasDivider size="md">
      {tabs.map((t) => (
        <Tab
          key={t.value}
          value={t.value}
          label={
            t.count !== undefined ? `${t.label} (${t.count})` : t.label
          }
        />
      ))}
    </TabList>
  </div>
);
