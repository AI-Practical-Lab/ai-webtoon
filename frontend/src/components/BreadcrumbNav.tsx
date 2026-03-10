import React from 'react';

export interface BreadcrumbItem {
  label: string;
  value: string;
  active?: boolean;
}

interface BreadcrumbNavProps {
  items: BreadcrumbItem[];
  onItemClick: (item: BreadcrumbItem) => void;
}

const BreadcrumbNav: React.FC<BreadcrumbNavProps> = ({ items, onItemClick }) => {
  return (
    <nav className="flex items-center space-x-2 text-sm">
      {items.map((item, index) => (
        <React.Fragment key={item.value}>
          {index > 0 && (
            <svg className="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          )}
          <button
            onClick={() => onItemClick(item)}
            className={`px-3 py-1.5 rounded-lg transition-all duration-200 font-medium ${
              item.active
                ? 'bg-gradient-to-r from-blue-500 to-purple-500 text-white shadow-lg shadow-blue-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
            }`}
          >
            {item.label}
          </button>
        </React.Fragment>
      ))}
    </nav>
  );
};

export default BreadcrumbNav;
