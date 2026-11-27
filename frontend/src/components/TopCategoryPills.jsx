import React from 'react';
import {
  Utensils,
  Hotel,
  Cross,
  Fuel,
  Pill,
  Coffee,
  ShoppingBag,
  TrainFront,
} from 'lucide-react';

const CATEGORIES = [
  { id: 'restaurants', label: 'Restaurants', icon: Utensils },
  { id: 'hotels', label: 'Hotels', icon: Hotel },
  { id: 'hospitals', label: 'Hospitals', icon: Cross },
  { id: 'gas', label: 'Gas Stations', icon: Fuel },
  { id: 'pharmacies', label: 'Pharmacies', icon: Pill },
  { id: 'coffee', label: 'Coffee', icon: Coffee },
  { id: 'shopping', label: 'Shopping', icon: ShoppingBag },
  { id: 'transit', label: 'Transit', icon: TrainFront },
];

export default function TopCategoryPills({
  activeCategory,
  onSelectCategory,
  sidebarOpen,
}) {
  return (
    <div
      className={`fixed top-3.5 z-10 transition-all duration-300 pointer-events-none right-4 ${
        sidebarOpen ? 'left-4 md:left-[420px]' : 'left-16'
      }`}
    >
      <div className="flex items-center justify-center">
        <div className="pointer-events-auto flex items-center gap-2 overflow-x-auto no-scrollbar py-1 px-1 max-w-full">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(isActive ? null : cat.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-medium whitespace-nowrap shadow-md transition-all border ${
                  isActive
                    ? 'bg-[#1a73e8] text-white border-[#1a73e8] shadow-blue-500/25'
                    : 'bg-white text-slate-700 border-slate-200/80 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
